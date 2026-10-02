"""Ledger + stock posting rules.

Every invoice/payment/stock-entry writes double-entry GL rows (append-only).
Account structure per company is seeded; lookups use semantic names so the
seeder and this module stay in sync.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import transaction

from .models import Account, GLEntry, StockLedgerEntry


def acc(company, name):
    return Account.objects.get(company=company, name=name)


@transaction.atomic
def post_invoice_gl(inv, user=None):
    company = inv.company
    date = inv.posting_date
    net, tax, total = inv.net_total, inv.total_tax, inv.grand_total
    sign = Decimal(1) if inv.kind == "sale" else Decimal(-1)
    net, tax, total = (x * sign for x in (net, tax, total))

    party = inv.customer.name
    rows = [
        (acc(company, "Accounts Receivable"), abs(total) if sign > 0 else 0, abs(total) if sign < 0 else 0, party, f"{inv.name}"),
        (acc(company, "Sales"), 0 if sign > 0 else abs(net), abs(net) if sign > 0 else 0, party, f"{inv.name}"),
    ]
    if tax:
        rows.append((acc(company, "GST / Sales Tax Payable"), 0 if sign > 0 else abs(tax), abs(tax) if sign > 0 else 0, party, f"{inv.name} taxes"))
    # COGS for stock items
    cogs = _post_invoice_stock(inv, date)
    if cogs and cogs > 0:
        c = Decimal(cogs) * sign
        rows.append((acc(company, "Cost of Goods Sold"), abs(c) if sign > 0 else 0, abs(c) if sign < 0 else 0, party, f"COGS {inv.name}"))
        rows.append((acc(company, "Stock In Hand"), 0 if sign > 0 else abs(c), abs(c) if sign > 0 else 0, party, f"COGS {inv.name}"))
    for account, debit, credit, party_name, remark in rows:
        GLEntry.objects.create(
            company=company, posting_date=date, account=account,
            debit=debit, credit=credit, voucher_type="Invoice",
            voucher_id=inv.pk, party=party_name, remarks=remark,
        )
    # customer AR running field (cheap denormalization via opening_balance)
    inv.customer.opening_balance = (inv.customer.opening_balance or 0) + total
    inv.customer.save(update_fields=["opening_balance"])


def _post_invoice_stock(inv, date) -> Decimal:
    """Issue stock for submitted invoice; returns COGS amount."""
    default_wh = inv.company.warehouses.first()
    total_cogs = Decimal(0)
    for row in inv.items.all():
        item = row.item
        if not item.is_stock:
            continue
        sign = Decimal(-1) if inv.kind == "sale" else Decimal(1)
        qty = Decimal(row.qty) * sign
        cost = Decimal(item.cost_price or 0)
        StockLedgerEntry.objects.create(
            company=inv.company, posting_date=date, item=item, warehouse=default_wh,
            qty_change=qty, valuation_rate=cost, voucher_type="Invoice", voucher_id=inv.pk,
        )
        total_cogs += abs(qty) * cost
    return total_cogs


@transaction.atomic
def post_payment_gl(pay):
    company = pay.company
    inv = pay.invoice
    date = pay.posting_date
    gl_acc = {
        "cash": "Cash",
        "bank": "Bank",
        "card": "Bank",
        "wallet": "Mobile Wallet",
    }.get(pay.mode, "Cash")
    party = inv.customer.name
    amount = pay.amount
    ar = acc(company, "Accounts Receivable")
    GLEntry.objects.create(
        company=company, posting_date=date, account=acc(company, gl_acc),
        debit=amount, credit=0, voucher_type="Payment", voucher_id=pay.pk,
        party=party, remarks=f"Receipt {inv.name} ({pay.reference})",
    )
    GLEntry.objects.create(
        company=company, posting_date=date, account=ar,
        debit=0, credit=amount, voucher_type="Payment", voucher_id=pay.pk,
        party=party, remarks=f"Receipt {inv.name}",
    )
    inv.customer.opening_balance = (inv.customer.opening_balance or 0) - amount
    inv.customer.save(update_fields=["opening_balance"])
    # invoice payment status
    inv.paid_amount = (inv.paid_amount or 0) + amount
    inv.status = "paid" if inv.paid_amount >= inv.grand_total else ("partly_paid" if inv.status != "draft" else "draft")
    inv.save(update_fields=["paid_amount", "status"])


@transaction.atomic
def post_stock_entry_gl(entry):
    """Receive/transfer/update moving-average cost; GL only for receives/issues."""
    from .models import Item

    for row in entry.items.all():
        item = Item.objects.select_for_update().get(pk=row.item_id)
        rate = Decimal(row.rate or 0)
        qty = Decimal(row.qty)

        def sle(wh, dq):
            StockLedgerEntry.objects.create(
                company=entry.company, posting_date=entry.posting_date, item=item,
                warehouse=wh, qty_change=dq, valuation_rate=rate or item.cost_price or 0,
                voucher_type="StockEntry", voucher_id=entry.pk,
            )

        if entry.entry_type == "receive" and row.target_warehouse:
            # moving average update
            old_qty = _qty(item, row.target_warehouse)
            old_cost = Decimal(item.cost_price or 0)
            new_cost = rate if old_qty <= 0 else (old_qty * old_cost + qty * rate) / (old_qty + qty)
            item.cost_price = new_cost
            item.save(update_fields=["cost_price"])
            sle(row.target_warehouse, qty)
            _gl(entry, "Stock In Hand", qty * (rate or new_cost), 0, f"Receive {item.code}")
            _gl(entry, "Accounts Payable", 0, qty * (rate or new_cost), f"Receive {item.code}")
        elif entry.entry_type == "issue" and row.source_warehouse:
            sle(row.source_warehouse, -qty)
            amt = qty * Decimal(item.cost_price or 0)
            _gl(entry, "Cost of Goods Sold", amt, 0, f"Issue {item.code}")
            _gl(entry, "Stock In Hand", 0, amt, f"Issue {item.code}")
        elif entry.entry_type == "transfer" and row.source_warehouse and row.target_warehouse:
            sle(row.source_warehouse, -qty)
            sle(row.target_warehouse, qty)


def _qty(item, warehouse):
    from django.db.models import Sum

    r = item.stock_ledger.filter(warehouse=warehouse).aggregate(q=Sum("qty_change"))
    return Decimal(r["q"] or 0)


def _gl(entry, account_name, debit, credit, remark):
    GLEntry.objects.create(
        company=entry.company, posting_date=entry.posting_date,
        account=acc(entry.company, account_name), debit=debit, credit=credit,
        voucher_type="StockEntry", voucher_id=entry.pk, remarks=remark,
    )
