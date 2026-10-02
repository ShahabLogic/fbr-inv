"""Seed loaders: FBR reference masters (from the ERPNEXT-PAKISTAN CSVs),
per-company defaults (CoA, warehouse, tax profiles), and demo data."""

from __future__ import annotations

import csv
import pathlib

from django.db import transaction

from .models import (
    Account, BuyerProvince, Company, Customer, FBRInvoiceType, FBRUoM,
    HSCode, ItemGroup, SROItemSNo, SROScheduleNo, SaleType, ScenarioID,
    TaxPayerType, Warehouse, TaxProfile,
)

SEEDS_DIR = pathlib.Path(__file__).resolve().parent.parent / "seeds"


def load_fbr_masters():
    """Idempotent global reference data load."""

    def read(fname):
        with open(SEEDS_DIR / fname) as f:
            return list(csv.reader(f))[1:]

    bulk = []
    for row in read("HS Code.csv"):
        if not row:
            continue
        code, *rest = row
        code = code.strip()
        if code:
            bulk.append(HSCode(code=code, detail=(rest[0].strip() if rest else "")))
    HSCode.objects.bulk_create(bulk, ignore_conflicts=True, batch_size=1000)

    single = [
        ("Buyer Province.csv", BuyerProvince, 0),
        ("FBR UoM.csv", FBRUoM, 0),
        ("SRO Schedule No.csv", SROScheduleNo, 0),
        ("SRO Item SNo.csv", SROItemSNo, 0),
        ("Sale Type.csv", SaleType, 0),
        ("Tax Payer Type.csv", TaxPayerType, 0),
        ("Invoice Type.csv", FBRInvoiceType, 0),
    ]
    for fname, model, col in single:
        objs = []
        for row in read(fname):
            if row and row[col].strip():
                objs.append(model(name=row[col].strip()))
        model.objects.bulk_create(objs, ignore_conflicts=True)

    for row in read("Scenario ID.csv"):
        if row and row[0].strip():
            doc = SCENARIO_DOCS.get(row[0].strip(), {})
            ScenarioID.objects.update_or_create(
                scenario_id=row[0].strip(),
                defaults={"detail": (row[1].strip() if len(row) > 1 else ""),
                          "guidance": doc.get("description", ""),
                          "sale_types": doc.get("sale_types", [])},
            )


SCENARIO_DOCS = {
 "SN001": {
  "title": "Goods at Standard Rate (Registered Buyer)",
  "description": "This applies to the sale of goods subject to the standard 18% sales tax rate made to sales tax registered buyers. These buyers can claim input tax credits.",
  "sale_types": [
   "Goods at standard rate (default)"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN002": {
  "title": "Goods at Standard Rate (Unregistered Buyer)",
  "description": "When goods are sold to buyers not registered for sales tax (B2C sales), the seller charges full sales tax. The buyer cannot claim input tax credits.",
  "sale_types": [
   "Goods at standard rate (default)"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN003": {
  "title": "Steel Melting and Re-rolling",
  "description": "The steel sector is governed by strict traceability and sector-specific rules. Tax authorities regulate their tax treatment distinctly, sometimes applying specific tax rates.",
  "sale_types": [
   "Steel melting and re-rolling"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN004": {
  "title": "Ship Breaking",
  "description": "Ship breakers dismantle old ships and recover scrap steel. This scrap is treated separately for tax purposes with special rates or exemptions.",
  "sale_types": [
   "Ship breaking"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN005": {
  "title": "Goods at Reduced Rate (Eighth Schedule)",
  "description": "Certain goods are taxed at a reduced rate (lower than standard) to encourage affordability. The Eighth Schedule lists these goods \u2013 commonly basic food items, medicines, or essential commodities.",
  "sale_types": [
   "Goods at Reduced Rate"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN006": {
  "title": "Exempt Goods (Sixth Schedule)",
  "description": "Goods listed in the Sixth Schedule are exempt from sales tax. This exemption reduces tax burden on essential or socially important items.",
  "sale_types": [
   "Exempt goods"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN007": {
  "title": "Zero-Rated Goods",
  "description": "Zero-rated goods have sales tax charged at 0%. The seller can claim input tax credits on purchases. This is often applied to exported goods.",
  "sale_types": [
   "Goods at zero-rate"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN008": {
  "title": "Third Schedule Goods (Retail Price Based)",
  "description": "Items under the Third Schedule are subject to sales tax based on printed retail price rather than transaction value.",
  "sale_types": [
   "3rd Schedule Goods"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN009": {
  "title": "Cotton Ginners",
  "description": "Purchases from registered cotton ginners are subject to specific rules under cotton trade taxation, possibly involving reverse charge mechanisms.",
  "sale_types": [
   "Cotton ginners"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN010": {
  "title": "Telecommunication Services",
  "description": "Mobile operators providing telecom services are taxed under specific rules, including additional regulatory fees with both FED and GST.",
  "sale_types": [
   "Telecommunication services"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN011": {
  "title": "Toll Manufacturing",
  "description": "Toll manufacturing involves third-party processing of raw materials into finished products. The processor issues an invoice for conversion charges.",
  "sale_types": [
   "Toll Manufacturing"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN012": {
  "title": "Petroleum Products",
  "description": "Petroleum products like petrol, diesel, or lubricants have distinct sales tax rates or federal excise duties due to their economic importance.",
  "sale_types": [
   "Petroleum Products"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN013": {
  "title": "Electricity Supply to Retailers",
  "description": "Selling electricity to retailers has unique tax implications with different rates for wholesale vs retail.",
  "sale_types": [
   "Electricity Supply to Retailers"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN014": {
  "title": "Gas to CNG Stations",
  "description": "Natural gas sold to CNG filling stations may have special tax treatment to promote cleaner fuels.",
  "sale_types": [
   "Gas to CNG stations"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN015": {
  "title": "Mobile Phones",
  "description": "Mobile handsets attract standard sales tax but may be subject to additional duties or regulatory charges.",
  "sale_types": [
   "Mobile Phones"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN016": {
  "title": "Processing/Conversion of Goods",
  "description": "Services where raw materials are converted into finished products through manufacturing or processing.",
  "sale_types": [
   "Processing/Conversion of Goods"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN017": {
  "title": "Goods (FED in ST Mode)",
  "description": "Federal Excise Duty collected through the sales tax system, streamlining collection.",
  "sale_types": [
   "Goods (FED in ST Mode)"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN018": {
  "title": "Services (FED in ST Mode)",
  "description": "Certain services like advertisement, franchise, insurance are liable to FED but invoiced under sales tax framework.",
  "sale_types": [
   "Services (FED in ST Mode)"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN019": {
  "title": "ICT Services",
  "description": "Businesses providing services such as consultancy, software development, and IT solutions are taxed under distinct ordinance.",
  "sale_types": [
   "Services"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN020": {
  "title": "Electric Vehicles",
  "description": "Electric vehicles may be incentivized through reduced sales tax rates to encourage environmentally friendly transportation.",
  "sale_types": [
   "Electric Vehicle"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN021": {
  "title": "Cement/Concrete Block",
  "description": "Cement and concrete blocks are taxed at standard rate and subject to strict regulation due to environmental impact.",
  "sale_types": [
   "Cement /Concrete Block"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN022": {
  "title": "Potassium Chlorate",
  "description": "A sensitive chemical used in matchstick manufacturing, subject to fixed tax per kilogram.",
  "sale_types": [
   "Potassium Chlorate"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN023": {
  "title": "CNG Sales",
  "description": "Sales of Compressed Natural Gas involve regulated pricing and specific tax treatments including both FED and sales tax.",
  "sale_types": [
   "CNG Sales"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN024": {
  "title": "Goods as per SRO.297(I)/2023",
  "description": "Specific goods subject to reduced, conditional, or fixed-rate taxation under this SRO.",
  "sale_types": [
   "Goods as per SRO.297(I)/2023"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN025": {
  "title": "Non-Adjustable Supplies (Pharmaceuticals)",
  "description": "Certain pharmaceutical products taxed at fixed rate under serial 81 of Eighth Schedule to make medicines affordable.",
  "sale_types": [
   "Non-Adjustable Supplies"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN026": {
  "title": "Retailer - Standard Rate Goods",
  "description": "Retailers selling taxable goods directly to end consumers through POS systems integrated with FBR's IRIS platform.",
  "sale_types": [
   "Goods at standard rate (default)"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN027": {
  "title": "Retailer - Third Schedule Goods",
  "description": "Retailers selling goods under 3rd Schedule must charge tax based on maximum retail price (MRP).",
  "sale_types": [
   "3rd Schedule Goods"
  ],
  "invoice_type": "Sale Invoice"
 },
 "SN028": {
  "title": "Retailer - Reduced Rate Goods",
  "description": "Essential goods like baby milk and books subject to reduced tax rate to keep vital products affordable.",
  "sale_types": [
   "Goods at Reduced Rate"
  ],
  "invoice_type": "Sale Invoice"
 }
}

ACCOUNTS_TREE = [
    ("Assets", "asset", [
        ("Cash", "asset", []),
        ("Bank", "asset", []),
        ("Mobile Wallet", "asset", []),
        ("Accounts Receivable", "asset", []),
        ("Stock In Hand", "asset", []),
    ]),
    ("Liabilities", "liability", [
        ("Accounts Payable", "liability", []),
        ("GST / Sales Tax Payable", "liability", []),
    ]),
    ("Equity", "equity", [("Capital", "equity", [])]),
    ("Income", "income", [("Sales", "income", [])]),
    ("Expenses", "expense", [
        ("Cost of Goods Sold", "expense", []),
        ("Operating Expenses", "expense", []),
    ]),
]

DEFAULT_PROFILES = [
    # name, sale_type_name, basis, st_rate, ft_rate, et_rate, requires_retail, desc
    ("Standard Taxable Goods", "Standard", "sales_value", 18, 0, 0, False, "GST on actual sales value (18%)."),
    ("3rd Schedule Goods", "3rd Schedule", "retail_price", 18, 0, 0, True, "GST on printed retail price / MRP x qty."),
    ("Zero-Rated Goods", "Zero Rated", "sales_value", 0, 0, 0, False, "Zero-rated goods."),
    ("Exempt Goods", "Exempt", "sales_value", 0, 0, 0, False, "Exempt goods — no sales tax."),
    ("Reduced Rate Goods", "Reduced Rate", "sales_value", 12, 0, 0, False, "Reduced rate from profile."),
    ("Fixed / Notified Goods", "Fixed / Notified Value", "fixed_notified", 18, 0, 0, False, "Fixed/notified value basis."),
]


@transaction.atomic
def seed_company_defaults(company: Company):
    for name, type_, children in ACCOUNTS_TREE:
        parent, _ = Account.objects.get_or_create(company=company, name=name, defaults={"account_type": type_, "is_group": True})
        for child_name, ctype, _ in children:
            Account.objects.get_or_create(
                company=company, name=child_name,
                defaults={"account_type": ctype, "parent": parent, "is_group": False},
            )
    Warehouse.objects.get_or_create(company=company, name="Main Store", defaults={"abbr": "MS"})
    ItemGroup.objects.get_or_create(company=company, name="General")
    from .models import FBRSettings
    FBRSettings.objects.get_or_create(company=company)
    for name, st_name, basis, st, ft, et, req, desc in DEFAULT_PROFILES:
        sale = SaleType.objects.filter(name__icontains=st_name.split()[0]).first()
        TaxProfile.objects.get_or_create(
            company=company, name=name,
            defaults={"sale_type": sale, "basis": basis, "sales_tax_rate": st,
                      "further_tax_rate": ft, "extra_tax_rate": et,
                      "requires_retail_price": req, "description": desc},
        )


@transaction.atomic
def seed_demo():
    """Full demo dataset across TWO tenants (proves isolation)."""
    from django.contrib.auth.models import User
    from decimal import Decimal

    from .models import Item, TenantUser

    load_fbr_masters()

    admin, _ = User.objects.get_or_create(username="admin")
    if not admin.has_usable_password():
        admin.set_password("admin")
        admin.is_staff = admin.is_superuser = True
        admin.save()

    company, created = Company.objects.get_or_create(
        name="Demo Retail Co (Pvt) Ltd",
        defaults={
            "abbr": "DRC", "business_name": "Demo Retail Co (Pvt) Ltd",
            "ntn_cnic": "1234567", "province": "PUNJAB",
            "address": "MM Alam Road, Gulberg III, Lahore",
            "phone": "+92 42 3571 0000", "invoice_prefix": "SINV",
            "logo_text": "DR",
        },
    )
    if not created:
        company.ntn_cnic = "1234567"
        company.save(update_fields=["ntn_cnic"])
    seed_company_defaults(company)
    TenantUser.objects.get_or_create(user=admin, company=company, defaults={"role": "owner", "is_default": True})

    province = BuyerProvince.objects.filter(name__icontains="PUNJAB").first()
    payer = TaxPayerType.objects.filter(name__icontains="Registered").first() or TaxPayerType.objects.first()
    cust1, _ = Customer.objects.get_or_create(
        company=company, name="XYZ Traders Lahore",
        defaults={"tax_id": "7654321", "tax_payer_type": payer, "buyer_province": province,
                  "address": "Shahrah-e-Quaid-e-Azam, Lahore", "phone": "+92 300 1112233"},
    )
    Customer.objects.get_or_create(company=company, name="Walk-in Customer")

    group = ItemGroup.objects.get(company=company, name="General")
    std = TaxProfile.objects.get(company=company, name="Standard Taxable Goods")
    third = TaxProfile.objects.get(company=company, name="3rd Schedule Goods")
    hs1 = HSCode.objects.filter(code__icontains="9503").first() or HSCode.objects.first()
    hs2 = HSCode.objects.filter(code__icontains="3307").first() or hs1
    nos = FBRUoM.objects.filter(name__icontains="NO").first() or FBRUoM.objects.first()
    kg = FBRUoM.objects.filter(name__icontains="KG").first() or nos

    def make_item(code, name, price, cost, uom, hs, profile, retail=0, emoji=""):
        item, _ = Item.objects.get_or_create(
            company=company, code=code,
            defaults={"name": name, "group": group, "uom": uom, "hs_code": hs,
                      "sale_price": price, "cost_price": cost, "retail_price": retail,
                      "tax_profile": profile, "is_stock": True, "image_emoji": emoji},
        )
        return item

    make_item("SKU-001", "Cotton Fabric Suit", 5500, 3800, nos, hs1, std, emoji="🧵")
    make_item("SKU-002", "Washing Powder 1kg", 890, 610, kg, hs2, std, emoji="🧼")
    make_item("SKU-003", "Fresh Milk Pack 1L", 320, 265, nos, hs2, third, retail=340, emoji="🥛")
    make_item("SKU-004", "Basmati Rice Bag 5kg", 4250, 3650, nos, hs2, std, emoji="🌾")
    make_item("SKU-005", "Cooking Oil 3L", 1850, 1590, nos, hs2, std, emoji="🛢️")
    make_item("SKU-006", "Green Tea 95g", 750, 580, nos, hs2, third, retail=795, emoji="🍵")

    # opening stock
    from decimal import Decimal as D

    from . import gl
    from .models import StockEntry, StockEntryItem
    wh = Warehouse.objects.get(company=company, name="Main Store")
    entry, created = StockEntry.objects.get_or_create(
        company=company, entry_type="receive", posting_date="2026-09-01", remarks="Opening stock",
    )
    if created and not entry.items.exists():
        for item in Item.objects.filter(company=company):
            StockEntryItem.objects.create(entry=entry, item=item, target_warehouse=wh, qty=100, rate=item.cost_price)
        gl.post_stock_entry_gl(entry)

    # FBR settings (sandbox placeholder)
    fbrs = company.fbr_settings
    fbrs.enabled = True
    fbrs.integration_type = "sandbox"
    if not fbrs.sandbox_token:
        fbrs.sandbox_token = "REPLACE-WITH-REAL-SANDBOX-TOKEN"
    fbrs.save()

    # demo invoices (2 submitted + paid, 1 draft)
    from django.contrib.auth.models import User as U
    from .models import Invoice, InvoiceItem, Payment
    from .serializers import _compute_line, _recalc

    user = U.objects.get(username="admin")
    if not Invoice.objects.filter(company=company).exists():
        items = list(Item.objects.filter(company=company)[:3])
        for day in ("2026-09-25", "2026-09-28"):
            inv = Invoice.objects.create(company=company, customer=cust1, posting_date=day, due_date=day,
                                         currency="PKR", created_by=user)
            for it in items[:2]:
                line = InvoiceItem(invoice=inv, item=it, qty=2, rate=it.sale_price, retail_price=it.retail_price or 0)
                _compute_line(line)
                line.save()
            _recalc(inv)
            _submit(inv, company)
            Payment.objects.create(company=company, invoice=inv, posting_date=day, mode="cash", amount=inv.grand_total, created_by=user)
            gl.post_payment_gl(inv.payments.first())
        draft = Invoice.objects.create(company=company, customer=cust1, posting_date="2026-09-30",
                                       currency="PKR", created_by=user, remarks="Draft for UI demo")
        line = InvoiceItem(invoice=draft, item=items[0], qty=1, rate=items[0].sale_price)
        _compute_line(line)
        line.save()
        _recalc(draft)

    # ---- second tenant (isolation fixture) ----
    comp2, _ = Company.objects.get_or_create(
        name="North Distributors KPK",
        defaults={"abbr": "NDK", "ntn_cnic": "7654321", "province": "KHYBER PAKHTUNKHWA",
                  "address": "University Road, Peshawar", "invoice_prefix": "NDK"},
    )
    if not comp2.gl_accounts.exists():
        seed_company_defaults(comp2)
    comp2.logo_text = "ND"
    comp2.save()
    if not TenantUser.objects.filter(user=admin, company=comp2).exists():
        TenantUser.objects.create(user=admin, company=comp2, role="manager")
    u2, _ = U.objects.get_or_create(username="tenant2")
    if not u2.has_usable_password():
        u2.set_password("tenant2")
        u2.save()
    TenantUser.objects.get_or_create(user=u2, company=comp2, defaults={"role": "owner", "is_default": True})
    if not Customer.objects.filter(company=comp2).exists():
        Customer.objects.create(company=comp2, name="Peshawar Mart", tax_id="3333333")

    return {"company": company.name, "second_company": comp2.name}


def _submit(inv, company):
    inv.buyer_ntn_cnic = inv.buyer_ntn_cnic or inv.customer.tax_id
    inv.seller_ntn_cnic = company.ntn_cnic
    inv.allocate_name()
    inv.ensure_public_token()
    from django.utils import timezone
    inv.status = "submitted"
    inv.submitted_at = timezone.now()
    inv.save()
    from . import gl
    gl.post_invoice_gl(inv)
