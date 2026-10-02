"""FBR (Pakistan IRIS / PRAL Digital Invoicing) submission service.

Mirrors the ERPNEXT-PAKISTAN app: builds the DI payload from an invoice,
POSTs it to sandbox/production, and stores the full response + FBR invoice
number back on the invoice. Duplicate-submission protected.
"""

from __future__ import annotations

import datetime

import requests
from django.utils import timezone

from .models import Invoice

FBR_TIMEOUT = 25


class FBRValidationError(Exception):
    pass


def _d(d: datetime.date | None) -> str:
    return d.strftime("%Y-%m-%d") if d else timezone.now().strftime("%Y-%m-%d")


def _norm_tax_id(v: str) -> str:
    return (v or "").replace("-", "").replace(" ", "").strip()


def validate_invoice(inv: Invoice) -> list[str]:
    errors = []
    seller = _norm_tax_id(inv.seller_ntn_cnic or inv.company.ntn_cnic)
    if not seller or (len(seller) not in (7, 13)) or not seller.isdigit():
        errors.append("Seller NTN/CNIC must be 7 (NTN) or 13 (CNIC) digits (company setting).")
    if not inv.items.exists():
        errors.append("Invoice has no items.")
    for row in inv.items.all():
        if not row.hs_code:
            errors.append(f"Row '{row.item.code}' is missing an HS Code.")
        if not row.uom:
            errors.append(f"Row '{row.item.code}' is missing an FBR UoM.")
    return errors


def build_payload(inv: Invoice, settings) -> dict:
    company = inv.company
    seller_ntn = _norm_tax_id(inv.seller_ntn_cnic or company.ntn_cnic)
    buyer_ntn = _norm_tax_id(inv.buyer_ntn_cnic or (inv.customer.tax_id if inv.customer else ""))
    items = []
    for n, row in enumerate(inv.items.all(), start=1):
        net = float(row.net_amount)
        items.append(
            {
                "hsCode": row.hs_code.code if row.hs_code else "",
                "productDescription": row.description or row.item.name,
                "rate": f"{row.sales_tax_rate:.2f}%",
                "uoM": row.uom.name if row.uom else "",
                "quantity": float(row.qty),
                "totalValues": float(row.gross_amount),
                "valueSalesExcludingST": net,
                "fixedNotifiedValueOrRetailPrice": float(row.retail_price or 0),
                "salesTaxApplicable": float(row.sales_tax),
                "salesTaxWithheldAtSource": 0.0,
                "extraTax": float(row.extra_tax),
                "furtherTax": float(row.further_tax),
                "sroScheduleNo": row.sro_schedule_no.name if row.sro_schedule_no else "",
                "fedPayable": 0.0,
                "discount": 0.0,
                "saleType": row.sale_type.name if row.sale_type else "",
                "sroItemSerialNo": row.sro_item_sno.name if row.sro_item_sno else "",
                "invoiceLineNo": n,
            }
        )
    return {
        "invoiceType": inv.invoice_type_fbr.name if inv.invoice_type_fbr else "Sale Invoice",
        "invoiceDate": _d(inv.posting_date),
        "sellerNTNCNIC": seller_ntn,
        "sellerBusinessName": settings.seller_business_name or company.business_name or company.name,
        "sellerProvince": (company.province or "PUNJAB").upper(),
        "sellerAddress": company.address or "-",
        "buyerNTNCNIC": buyer_ntn or "0000000000000",
        "buyerBusinessName": inv.customer.name if inv.customer else "Walk-in Customer",
        "buyerProvince": (inv.buyer_province.name if inv.buyer_province else "PUNJAB").upper(),
        "buyerAddress": (inv.customer.address if inv.customer and inv.customer.address else "-"),
        "buyerRegistrationType": inv.tax_payer_type.name if inv.tax_payer_type else "Unregistered",
        "invoiceRefNo": inv.ref_invoice.name if inv.ref_invoice else "",
        "scenarioId": inv.scenario.scenario_id if inv.scenario else "SN001",
        "items": items,
    }


def send_invoice_to_fbr(inv: Invoice):
    """Synchronous send. Returns (ok, data_or_error). Idempotent."""
    if inv.status not in ("submitted", "paid", "partly_paid"):
        raise FBRValidationError("Invoice must be submitted before sending to FBR.")
    if inv.fbr_invoice_number:
        return True, {"alreadySent": True, "invoiceNumber": inv.fbr_invoice_number, "message": "Already submitted to FBR"}

    settings = getattr(inv.company, "fbr_settings", None)
    if not settings or not settings.enabled:
        raise FBRValidationError("FBR integration is disabled for this company (FBR Settings).")

    errors = validate_invoice(inv)
    if errors:
        raise FBRValidationError(" ".join(errors))

    if not settings.active_token:
        raise FBRValidationError(f"No {settings.integration_type} security token configured in FBR Settings.")

    payload = build_payload(inv, settings)
    url = settings.active_url
    headers = {"Authorization": f"Bearer {settings.active_token}", "Content-Type": "application/json"}
    try:
        r = requests.post(url, json=payload, headers=headers, timeout=FBR_TIMEOUT)
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": r.text[:2000]}
        ok_http = 200 <= r.status_code < 300
    except requests.RequestException as exc:
        inv.fbr_status = "error"
        inv.fbr_error = f"Network error reaching FBR gateway: {exc}"
        inv.save(update_fields=["fbr_status", "fbr_error"])
        raise FBRValidationError(f"Could not reach FBR gateway: {exc}") from exc

    # PRAL response shape: {invoiceNumber, dated, validationResponse:{statusCode,status,error,invoiceStatuses:[...]}}
    validation = (body or {}).get("validationResponse") or {}
    success = ok_http and ("invoiceNumber" in (body or {})) and str(validation.get("statusCode", "00")).endswith("0")

    inv.fbr_response = {"request": payload, "response": body, "httpStatus": r.status_code, "url": url}
    inv.fbr_sent_at = timezone.now()
    if success:
        inv.fbr_invoice_number = str(body.get("invoiceNumber"))
        inv.fbr_status = validation.get("status", "Valid") or "Valid"
        inv.fbr_error = ""
    else:
        inv.fbr_status = "failed"
        msg = validation.get("error") or body.get("fault", {}).get("message") or f"HTTP {r.status_code}"
        inv.fbr_error = str(msg)[:2000]
    inv.save()
    return success, body
