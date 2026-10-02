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


def _log(inv, ok, code="", message="", payload=None, response=None):
    """Write one FBRSendLog row per submission attempt (never raises)."""
    try:
        from .models import FBRSendLog
        FBRSendLog.objects.create(
            company=inv.company, invoice=inv, ok=ok, status_code=code or "",
            message=(message or "")[:2000], payload=payload, response=response,
        )
    except Exception:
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
    if inv.kind == "return":
        if not inv.ref_invoice_id:
            errors.append("Credit Note / Return invoice requires a source invoice "
                          "(ref_invoice) — FBR needs it as invoiceRefNo.")
        elif inv.ref_invoice.company_id != inv.company_id:
            errors.append("Source invoice belongs to another company.")
    if not inv.items.exists():
        errors.append("Invoice has no items.")
    from .models import TaxProfile
    profiles = {p.name: p for p in TaxProfile.objects.filter(company=inv.company)}
    allowed = set()
    if inv.scenario_id and inv.scenario.sale_types:
        allowed = {s.strip() for s in inv.scenario.sale_types}
    for row in inv.items.all():
        if not row.hs_code:
            errors.append(f"Row '{row.item.code}' is missing an HS Code.")
        if not row.uom:
            errors.append(f"Row '{row.item.code}' is missing an FBR UoM.")
        if allowed and row.sale_type and row.sale_type.name.strip() not in allowed:
            errors.append(
                f"Row '{row.item.code}': sale type '{row.sale_type.name}' is not valid for scenario "
                f"{inv.scenario.scenario_id} — allowed: {', '.join(sorted(allowed))}.")
        prof = profiles.get(row.tax_profile_name or "")
        if prof:
            if prof.requires_sro_fields and (not row.sro_schedule_no_id or not row.sro_item_sno_id):
                errors.append(f"Row '{row.item.code}': profile '{prof.name}' requires SRO Schedule No and SRO Item Serial No.")
            if prof.requires_retail_price and not row.retail_price:
                errors.append(f"Row '{row.item.code}': profile '{prof.name}' requires a Retail Price / MRP.")
            if prof.requires_fixed_notified and not row.retail_price:
                errors.append(f"Row '{row.item.code}': profile '{prof.name}' requires a Fixed / Notified Value.")
    return errors


def build_payload(inv: Invoice, settings) -> dict:
    company = inv.company
    seller_ntn = _norm_tax_id(inv.seller_ntn_cnic or company.ntn_cnic)
    buyer_ntn = _norm_tax_id(inv.buyer_ntn_cnic or (inv.customer.tax_id if inv.customer else ""))
    items = []
    rows = list(inv.items.all())
    # allocate header discount pro-rata across lines (FBR item.discount), last line absorbs rounding
    nets = [float(r.net_amount) for r in rows]
    net_sum = sum(nets) or 1.0
    header_disc = float(inv.discount_amount or 0)
    allocated = [round(header_disc * n / net_sum, 2) for n in nets]
    if allocated:
        allocated[-1] = round(header_disc - sum(allocated[:-1]), 2)
    exempt_doc = bool(inv.scenario and inv.scenario.scenario_id == "SN006")
    for row, line_discount in zip(rows, allocated):
        net = float(row.net_amount)
        # upstream FBR 0102: line-level value (unit MRP/notified price × qty);
        # explicit sales-value profiles send 0; legacy no-profile rows send unit price.
        if row.tax_basis in ("retail_price", "fixed_notified"):
            fnv = float((row.retail_price or 0) * (row.qty or 0))
        elif row.tax_profile_name:
            fnv = 0.0
        else:
            fnv = float(row.retail_price or row.rate or 0)
        items.append(
            {
                "hsCode": row.hs_code.code if row.hs_code else "",
                "productDescription": row.description or row.item.name,
                "rate": "Exempt" if exempt_doc else f"{row.sales_tax_rate:.2f}%",
                "uoM": row.uom.name if row.uom else "",
                "quantity": float(row.qty),
                "totalValues": float(row.gross_amount),
                "valueSalesExcludingST": net,
                "fixedNotifiedValueOrRetailPrice": fnv,
                "salesTaxApplicable": float(row.sales_tax),
                "salesTaxWithheldAtSource": 0.0,
                "extraTax": float(row.extra_tax),
                "furtherTax": float(row.further_tax),
                "sroScheduleNo": row.sro_schedule_no.name if row.sro_schedule_no else "",
                "fedPayable": float(row.fed or 0),
                "discount": float(line_discount),
                "saleType": row.sale_type.name if row.sale_type else "",
                "sroItemSerialNo": row.sro_item_sno.name if row.sro_item_sno else "",
            }
        )
    default_type = "Credit Note" if inv.kind == "return" else "Sale Invoice"
    return {
        "invoiceType": inv.invoice_type_fbr.name if inv.invoice_type_fbr else default_type,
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
        "invoiceRefNo": (inv.ref_invoice.fbr_invoice_number or inv.ref_invoice.name) if inv.ref_invoice else "",
        "scenarioId": inv.scenario.scenario_id if inv.scenario else "SN001",
        "items": items,
    }


def send_invoice_to_fbr(inv: Invoice, force_sandbox: bool = False):
    """Synchronous send. Returns (ok, data_or_error). Idempotent.
    force_sandbox=True targets the sandbox endpoint/token regardless of integration_type (Sandbox Test send)."""
    if inv.status not in ("submitted", "paid", "partly_paid"):
        raise FBRValidationError("Invoice must be submitted before sending to FBR.")
    if inv.fbr_invoice_number:
        return True, {"alreadySent": True, "invoiceNumber": inv.fbr_invoice_number, "message": "Already submitted to FBR"}

    settings = getattr(inv.company, "fbr_settings", None)
    if not settings or not settings.enabled:
        raise FBRValidationError("FBR integration is disabled for this company (FBR Settings).")

    errors = validate_invoice(inv)
    if errors:
        msg = " ".join(errors)
        _log(inv, False, message=f"Validation failed: {msg}")
        raise FBRValidationError(msg)

    token = settings.sandbox_token if force_sandbox else settings.active_token
    if not token:
        label = "sandbox" if force_sandbox else settings.integration_type
        raise FBRValidationError(f"No {label} security token configured in FBR Settings.")

    payload = build_payload(inv, settings)
    url = settings.sandbox_api_url if force_sandbox else settings.active_url
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    try:
        r = requests.post(url, json=payload, headers=headers, timeout=FBR_TIMEOUT)
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": r.text[:2000]}
        ok_http = 200 <= r.status_code < 300
    except requests.RequestException as exc:
        inv.fbr_status = "error"
        inv.fbr_error = f"Network error reaching FBR gateway: {exc}"
        inv.save(update_fields=["fbr_status", "fbr_error"])
        _log(inv, False, message=f"Network error: {exc}", payload=payload)
        raise FBRValidationError(f"Could not reach FBR gateway: {exc}") from exc

    # PRAL response shape: {invoiceNumber, dated, validationResponse:{statusCode,status,error,invoiceStatuses:[...]}}
    validation = (body or {}).get("validationResponse") or {}
    success = ok_http and ("invoiceNumber" in (body or {})) and str(validation.get("statusCode", "00")).endswith("0")

    inv.fbr_response = {"request": payload, "response": body, "httpStatus": r.status_code, "url": url}
    inv.fbr_sent_at = timezone.now()
    inv.fbr_status_code = str(validation.get("statusCode", "") or "")
    if success:
        inv.fbr_invoice_number = str(body.get("invoiceNumber"))
        inv.fbr_status = validation.get("status", "Valid") or "Valid"
        inv.fbr_error = ""
    else:
        inv.fbr_status = "failed"
        msg = validation.get("error") or body.get("fault", {}).get("message") or f"HTTP {r.status_code}"
        inv.fbr_error = str(msg)[:2000]
    inv.save()
    _log(inv, success, code=str(validation.get("statusCode", "") or ""),
         message=(f"Accepted — FBR invoice no {inv.fbr_invoice_number}" if success else inv.fbr_error),
         payload=payload, response=body)
    return success, body
