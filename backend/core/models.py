"""FBR Suite — data model.

Multi-tenant: every business object carries a `company` FK and is only ever
queried through the scoped viewsets in views.py. Global FBR reference masters
(HS codes, UoMs, provinces...) are shared read-only between tenants — they are
public government reference data, not tenant data.
"""

from __future__ import annotations

from django.contrib.auth.models import User
from django.core.signing import dumps
from django.db import models


# ---------------------------------------------------------------- tenants ---


class Company(models.Model):
    """A tenant. Users access it through TenantUser memberships."""

    name = models.CharField(max_length=160)
    abbr = models.CharField(max_length=12)
    business_name = models.CharField(max_length=200, blank=True)
    ntn_cnic = models.CharField("Seller NTN/CNIC", max_length=13, blank=True)
    province = models.CharField(max_length=80, blank=True)
    address = models.TextField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    currency = models.CharField(max_length=6, default="PKR")
    logo_text = models.CharField(max_length=20, blank=True, help_text="Short badge text for UI")
    bank_details = models.TextField(blank=True, help_text="Optional bank-account block shown on invoice print when enabled")
    letterhead_text = models.CharField(max_length=240, blank=True, help_text="Optional one-line letterhead strap (address/tagline) for invoice print")
    plain_invoice_default = models.BooleanField(default=False, help_text="Company uses the app as plain invoicing (no sales tax, no FBR) by default")
    next_invoice_number = models.PositiveIntegerField(default=1)
    invoice_prefix = models.CharField(max_length=20, default="INV")
    next_purchase_number = models.PositiveIntegerField(default=1)
    purchase_prefix = models.CharField(max_length=20, default="PINV")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class TenantUser(models.Model):
    """User membership in a company (tenant). Role gates writes/settings."""

    ROLE_CHOICES = [("owner", "Owner"), ("manager", "Manager"), ("staff", "Staff / POS")]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="members")
    role = models.CharField(max_length=12, choices=ROLE_CHOICES, default="staff")
    is_default = models.BooleanField(default=False)

    class Meta:
        unique_together = ("user", "company")

    def __str__(self):
        return f"{self.user.username}@{self.company.abbr} ({self.role})"


# ------------------------------------------------- FBR global reference ---


class HSCode(models.Model):
    code = models.CharField(max_length=20, unique=True)
    detail = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return self.code


class FBRUoM(models.Model):
    name = models.CharField(max_length=40, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class BuyerProvince(models.Model):
    name = models.CharField(max_length=80, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ScenarioID(models.Model):
    scenario_id = models.CharField(max_length=12, unique=True)
    detail = models.CharField(max_length=300, blank=True)
    guidance = models.TextField(blank=True)
    sale_types = models.JSONField(default=list, blank=True)  # allowed sale types for this scenario

    class Meta:
        ordering = ["scenario_id"]

    def __str__(self):
        return f"{self.scenario_id} - {self.detail}"


class SaleType(models.Model):
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SROScheduleNo(models.Model):
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SROItemSNo(models.Model):
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class TaxPayerType(models.Model):
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class FBRInvoiceType(models.Model):
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class FBRSettings(models.Model):
    """Per-tenant FBR gateway configuration. Token never leaves its tenant."""

    INTEGRATION = [("sandbox", "Sandbox"), ("production", "Production")]
    company = models.OneToOneField(Company, on_delete=models.CASCADE, related_name="fbr_settings")
    enabled = models.BooleanField(default=False)
    integration_type = models.CharField(max_length=12, choices=INTEGRATION, default="sandbox")
    sandbox_api_url = models.CharField(max_length=300, default="https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb")
    production_api_url = models.CharField(max_length=300, default="https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata")
    sandbox_token = models.CharField(max_length=300, blank=True)
    production_token = models.CharField(max_length=300, blank=True)
    auto_send_on_submit = models.BooleanField(default=False)
    seller_business_name = models.CharField(max_length=200, blank=True)
    # upstream FBR Invoice Settings parity
    ssl_applied = models.BooleanField(default=False)
    auto_send_pos_on_submit = models.BooleanField(default=False)
    apply_tax_withholding_on_pos = models.BooleanField(default=False)
    default_tax_profile = models.ForeignKey("TaxProfile", on_delete=models.SET_NULL, null=True, blank=True)
    allow_item_level_tax_profile = models.BooleanField(default=True)
    validate_before_submit = models.BooleanField(default=True)
    RETAIL_SRC = [("retail_price", "Item Retail Price / MRP"), ("sale_price", "Item Sale Price"), ("manual", "Manual Entry")]
    retail_price_source = models.CharField(max_length=16, choices=RETAIL_SRC, default="retail_price")

    @property
    def active_url(self):
        return self.sandbox_api_url if self.integration_type == "sandbox" else self.production_api_url

    @property
    def active_token(self):
        return self.sandbox_token if self.integration_type == "sandbox" else self.production_token


class TaxProfile(models.Model):
    """Company-level FBR tax profile (mirrors ERPNEXT-PAKISTAN seed profiles)."""

    BASIS = [
        ("sales_value", "Sales Value"),
        ("retail_price", "Retail Price / MRP"),
        ("fixed_notified", "Fixed / Notified Value"),
        ("manual", "Manual Taxable Value"),
    ]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="tax_profiles")
    name = models.CharField(max_length=80)
    enabled = models.BooleanField(default=True)
    sale_type = models.ForeignKey(SaleType, on_delete=models.SET_NULL, null=True, blank=True)
    basis = models.CharField(max_length=20, choices=BASIS, default="sales_value")
    sales_tax_rate = models.FloatField(default=18.0)
    further_tax_rate = models.FloatField(default=0.0)
    extra_tax_rate = models.FloatField(default=0.0)
    fed_rate = models.FloatField(default=0.0)
    # per-component bases (upstream FBR Tax Profile parity)
    further_basis = models.CharField(max_length=20, choices=BASIS, default="sales_value")
    extra_basis = models.CharField(max_length=20, choices=BASIS, default="sales_value")
    fed_basis = models.CharField(max_length=20, choices=BASIS, default="sales_value")
    requires_retail_price = models.BooleanField(default=False)
    requires_fixed_notified = models.BooleanField(default=False)
    requires_sro_fields = models.BooleanField(default=False)
    default_sro_schedule = models.ForeignKey(SROScheduleNo, on_delete=models.SET_NULL, null=True, blank=True)
    default_sro_item = models.ForeignKey(SROItemSNo, on_delete=models.SET_NULL, null=True, blank=True)
    description = models.CharField(max_length=300, blank=True)

    class Meta:
        unique_together = ("company", "name")

    def __str__(self):
        return self.name


# ------------------------------------------------------------- masters ---


class Customer(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="customers")
    name = models.CharField(max_length=160)
    tax_id = models.CharField("NTN / CNIC", max_length=15, blank=True)
    tax_payer_type = models.ForeignKey(TaxPayerType, on_delete=models.SET_NULL, null=True, blank=True)
    buyer_province = models.ForeignKey(BuyerProvince, on_delete=models.SET_NULL, null=True, blank=True)
    address = models.TextField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    opening_balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "name")
        ordering = ["name"]

    def __str__(self):
        return self.name


class ItemGroup(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="item_groups")
    name = models.CharField(max_length=80)

    class Meta:
        unique_together = ("company", "name")

    def __str__(self):
        return self.name


class Item(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="items")
    code = models.CharField(max_length=60)
    name = models.CharField(max_length=160)
    group = models.ForeignKey(ItemGroup, on_delete=models.SET_NULL, null=True, blank=True)
    uom = models.ForeignKey(FBRUoM, on_delete=models.SET_NULL, null=True, blank=True)
    hs_code = models.ForeignKey(HSCode, on_delete=models.SET_NULL, null=True, blank=True)
    barcode = models.CharField(max_length=64, blank=True, unique=True)
    is_stock = models.BooleanField(default=True)
    sale_price = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cost_price = models.DecimalField(max_digits=14, decimal_places=4, default=0)  # moving avg
    retail_price = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="MRP for 3rd-schedule")
    tax_profile = models.ForeignKey(TaxProfile, on_delete=models.SET_NULL, null=True, blank=True)
    reorder_level = models.DecimalField(max_digits=14, decimal_places=3, default=0)
    image_emoji = models.CharField(max_length=8, blank=True, help_text="POS tile icon")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "code")
        ordering = ["name"]

    def __str__(self):
        return f"{self.code} — {self.name}"

    def save(self, *args, **kwargs):
        if not self.barcode:
            self.barcode = f"89{str(self.company_id).zfill(3)}{self.code[:10].upper()}"
        super().save(*args, **kwargs)


# ------------------------------------------------------------ inventory ---


class Warehouse(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="warehouses")
    name = models.CharField(max_length=80)
    abbr = models.CharField(max_length=10)

    class Meta:
        unique_together = ("company", "name")

    def __str__(self):
        return self.name


class StockEntry(models.Model):
    TYPE = [("receive", "Receive (Purchase/Opening)"), ("issue", "Issue"), ("transfer", "Transfer")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    entry_type = models.CharField(max_length=10, choices=TYPE)
    posting_date = models.DateField()
    remarks = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


class StockEntryItem(models.Model):
    entry = models.ForeignKey(StockEntry, on_delete=models.CASCADE, related_name="items")
    item = models.ForeignKey(Item, on_delete=models.CASCADE)
    source_warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    target_warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    qty = models.DecimalField(max_digits=14, decimal_places=3)
    rate = models.DecimalField(max_digits=14, decimal_places=4, default=0)


class StockLedgerEntry(models.Model):
    """Accounting-truth for stock. Never edited — only appended."""

    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    posting_date = models.DateField()
    item = models.ForeignKey(Item, on_delete=models.CASCADE, related_name="stock_ledger")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE)
    qty_change = models.DecimalField(max_digits=14, decimal_places=3)
    valuation_rate = models.DecimalField(max_digits=14, decimal_places=4, default=0)
    voucher_type = models.CharField(max_length=20)  # StockEntry / Invoice
    voucher_id = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["company", "item", "warehouse"])]


# ------------------------------------------------------------ invoicing ---


class Invoice(models.Model):
    STATUS = [
        ("draft", "Draft"),
        ("submitted", "Submitted"),
        ("partly_paid", "Partly Paid"),
        ("paid", "Paid"),
        ("cancelled", "Cancelled"),
    ]
    KIND = [("sale", "Sale Invoice"), ("return", "Credit Note / Return")]
    TAX_MODES = [("standard", "Tax invoice (FBR)"), ("plain", "Plain invoice — no sales tax, no FBR")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="invoices")
    name = models.CharField(max_length=30, blank=True)
    kind = models.CharField(max_length=10, choices=KIND, default="sale")
    tax_mode = models.CharField(max_length=10, choices=TAX_MODES, default="standard")
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="invoices")
    posting_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=6, default="PKR")
    status = models.CharField(max_length=12, choices=STATUS, default="draft")
    is_pos = models.BooleanField(default=False)
    session = models.ForeignKey("POSSession", on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices")
    ref_invoice = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True)

    # FBR fields (snapshot from customer/company at submission — overridable)
    invoice_type_fbr = models.ForeignKey(FBRInvoiceType, on_delete=models.SET_NULL, null=True, blank=True)
    scenario = models.ForeignKey(ScenarioID, on_delete=models.SET_NULL, null=True, blank=True)
    tax_payer_type = models.ForeignKey(TaxPayerType, on_delete=models.SET_NULL, null=True, blank=True)
    buyer_province = models.ForeignKey(BuyerProvince, on_delete=models.SET_NULL, null=True, blank=True)
    buyer_ntn_cnic = models.CharField(max_length=15, blank=True)
    seller_ntn_cnic = models.CharField(max_length=15, blank=True)

    fbr_invoice_number = models.CharField(max_length=60, blank=True)
    fbr_status = models.CharField(max_length=20, blank=True)
    fbr_status_code = models.CharField(max_length=10, blank=True)
    fbr_response = models.JSONField(null=True, blank=True)
    fbr_sent_at = models.DateTimeField(null=True, blank=True)
    fbr_error = models.TextField(blank=True)
    return_reason = models.TextField(blank=True)

    # money
    net_total = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_breakdown = models.JSONField(default=list, blank=True)  # [{label, rate, amount}]
    total_tax = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    paid_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)

    public_token = models.CharField(max_length=120, blank=True, db_index=True)
    remarks = models.TextField(blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["company", "name"],
                condition=~models.Q(name=""),
                name="uniq_company_invoice_name",
            )
        ]
        ordering = ["-posting_date", "-id"]

    @property
    def outstanding(self):
        return self.grand_total - self.paid_amount

    def allocate_name(self):
        if self.name:
            return
        pd = self.posting_date
        year = pd.year if hasattr(pd, "year") else int(str(pd)[:4]) if pd else __import__("datetime").date.today().year
        n = Company.objects.select_for_update().get(pk=self.company_id)
        self.name = f"{n.invoice_prefix}-{year}-{str(n.next_invoice_number).zfill(5)}"
        n.next_invoice_number += 1
        n.save(update_fields=["next_invoice_number"])

    def ensure_public_token(self):
        # Regenerate tokens that are blank or were never signed with our salt
        # (e.g. legacy random strings) — unsigned tokens 404 on the public page.
        valid = False
        if self.public_token:
            try:
                from django.core.signing import loads as _loads
                data = _loads(self.public_token, salt="inv-public")
                valid = isinstance(data, dict) and data.get("i") == self.pk and data.get("c") == self.company_id
            except Exception:
                valid = False
        if not valid:
            self.public_token = dumps(
                {"c": self.company_id, "i": self.pk}, salt="inv-public"
            )[:100]
            if self.pk:
                try:
                    type(self).objects.filter(pk=self.pk).update(public_token=self.public_token)
                except Exception:
                    pass
        return self.public_token

    def __str__(self):
        return self.name or f"#{self.pk}"


class InvoiceItem(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="items")
    item = models.ForeignKey(Item, on_delete=models.PROTECT)
    custom_tax_label = models.CharField(max_length=80, blank=True)
    custom_tax_rate = models.FloatField(default=0.0)
    custom_tax = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    description = models.CharField(max_length=200, blank=True)
    qty = models.DecimalField(max_digits=14, decimal_places=3, default=1)
    rate = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    uom = models.ForeignKey(FBRUoM, on_delete=models.SET_NULL, null=True, blank=True)
    hs_code = models.ForeignKey(HSCode, on_delete=models.SET_NULL, null=True, blank=True)
    sale_type = models.ForeignKey(SaleType, on_delete=models.SET_NULL, null=True, blank=True)
    sro_schedule_no = models.ForeignKey(SROScheduleNo, on_delete=models.SET_NULL, null=True, blank=True)
    sro_item_sno = models.ForeignKey(SROItemSNo, on_delete=models.SET_NULL, null=True, blank=True)
    # tax profile snapshot
    tax_profile_name = models.CharField(max_length=80, blank=True)
    tax_basis = models.CharField(max_length=20, default="sales_value")
    retail_price = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    sales_tax_rate = models.FloatField(default=0.0)
    further_tax_rate = models.FloatField(default=0.0)
    extra_tax_rate = models.FloatField(default=0.0)
    fed_rate = models.FloatField(default=0.0)
    batch = models.CharField(max_length=60, blank=True)
    mfg_date = models.DateField(null=True, blank=True)
    exp_date = models.DateField(null=True, blank=True)
    taxable_value = models.DecimalField(max_digits=16, decimal_places=2, default=0,
                                        help_text="Manual taxable value for the whole line (manual basis)")
    # computed
    net_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    sales_tax = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    further_tax = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    extra_tax = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    fed = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    total_tax = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    gross_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)


class Payment(models.Model):
    MODE = [("cash", "Cash"), ("bank", "Bank Transfer"), ("card", "Card"), ("wallet", "Mobile Wallet"),
            ("online", "Online"), ("cheque", "Cheque"), ("other", "Other")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="payments")
    posting_date = models.DateField()
    mode = models.CharField(max_length=10, choices=MODE, default="cash")
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    reference = models.CharField(max_length=80, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


# ----------------------------------------------------------- accounting ---


class Account(models.Model):
    TYPE = [("asset", "Asset"), ("liability", "Liability"), ("equity", "Equity"), ("income", "Income"), ("expense", "Expense")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="gl_accounts")
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=12, blank=True)
    account_type = models.CharField(max_length=10, choices=TYPE)
    parent = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="children")
    is_group = models.BooleanField(default=False)

    class Meta:
        unique_together = ("company", "name")
        ordering = ["code", "name"]

    def __str__(self):
        return f"{self.code} {self.name}".strip()


class GLEntry(models.Model):
    """Append-only double-entry ledger. debit XOR credit."""

    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    posting_date = models.DateField()
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="entries")
    debit = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    credit = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    voucher_type = models.CharField(max_length=20)  # Invoice / Payment / StockEntry
    voucher_id = models.PositiveIntegerField()
    party = models.CharField(max_length=160, blank=True)
    remarks = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["company", "account", "posting_date"])]


# ---------------------------------------------------------- integrations ---


class GatewayIntegration(models.Model):
    """Per-tenant integration desk: payment gateways + outgoing webhooks."""

    KIND = [("payment", "Payment Gateway"), ("webhook", "Outgoing Webhook"), ("sms", "SMS"), ("email", "Email")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="integrations")
    kind = models.CharField(max_length=10, choices=KIND)
    name = models.CharField(max_length=80)
    endpoint_url = models.URLField(blank=True)
    auth_header = models.CharField(max_length=60, blank=True, help_text="Header name e.g. Authorization")
    auth_value = models.CharField(max_length=300, blank=True, help_text="Secret / token (kept private)")
    config = models.JSONField(default=dict, blank=True)
    enabled = models.BooleanField(default=True)
    on_invoice_submit = models.BooleanField(default=False, help_text="Fire on each submitted invoice")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.kind})"


class IntegrationLog(models.Model):
    integration = models.ForeignKey(GatewayIntegration, on_delete=models.CASCADE, related_name="logs")
    event = models.CharField(max_length=40)
    payload = models.JSONField(default=dict)
    response_status = models.PositiveIntegerField(null=True, blank=True)
    ok = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


# ------------------------------------------------------------ purchasing ---


class Supplier(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="suppliers")
    name = models.CharField(max_length=160)
    contact_person = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    ntn = models.CharField("NTN / CNIC", max_length=15, blank=True)
    opening_balance = models.DecimalField(max_digits=14, decimal_places=2, default=0,
                                          help_text="Running AP balance (positive = we owe them)")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "name")
        ordering = ["name"]

    def __str__(self):
        return self.name


class PurchaseInvoice(models.Model):
    STATUS = [
        ("draft", "Draft"),
        ("submitted", "Submitted"),
        ("partly_paid", "Partly Paid"),
        ("paid", "Paid"),
        ("cancelled", "Cancelled"),
    ]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="purchase_invoices")
    name = models.CharField(max_length=30, blank=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name="invoices")
    supplier_invoice_no = models.CharField("Supplier's Bill No", max_length=60, blank=True)
    posting_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=6, default="PKR")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.SET_NULL, null=True, blank=True,
                                  help_text="Receiving warehouse for stock lines")
    status = models.CharField(max_length=12, choices=STATUS, default="draft")
    net_total = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    paid_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    remarks = models.TextField(blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["company", "name"],
                condition=~models.Q(name=""),
                name="uniq_company_purchase_name",
            )
        ]
        ordering = ["-posting_date", "-id"]

    @property
    def outstanding(self):
        return self.grand_total - self.paid_amount

    def allocate_name(self):
        if self.name:
            return
        pd = self.posting_date
        year = pd.year if hasattr(pd, "year") else int(str(pd)[:4]) if pd else __import__("datetime").date.today().year
        n = Company.objects.select_for_update().get(pk=self.company_id)
        self.name = f"{n.purchase_prefix}-{year}-{str(n.next_purchase_number).zfill(5)}"
        n.next_purchase_number += 1
        n.save(update_fields=["next_purchase_number"])

    def __str__(self):
        return self.name or f"PI-{self.pk}"


class PurchaseInvoiceItem(models.Model):
    purchase = models.ForeignKey(PurchaseInvoice, on_delete=models.CASCADE, related_name="items")
    item = models.ForeignKey(Item, on_delete=models.PROTECT)
    description = models.CharField(max_length=200, blank=True)
    qty = models.DecimalField(max_digits=14, decimal_places=3, default=1)
    rate = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_rate = models.FloatField(default=0.0)
    net_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)


class PurchasePayment(models.Model):
    MODE = Payment.MODE
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    purchase = models.ForeignKey(PurchaseInvoice, on_delete=models.PROTECT, related_name="payments")
    posting_date = models.DateField()
    mode = models.CharField(max_length=10, choices=MODE, default="cash")
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    reference = models.CharField(max_length=80, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-posting_date", "-id"]


# ----------------------------------------------------- wave-1 remainder ---


class FBRSendLog(models.Model):
    """Per-attempt FBR submission history (upstream Error Log parity)."""
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="fbr_send_logs")
    at = models.DateTimeField(auto_now_add=True)
    ok = models.BooleanField(default=False)
    status_code = models.CharField(max_length=10, blank=True)
    message = models.TextField(blank=True)
    payload = models.JSONField(null=True, blank=True)
    response = models.JSONField(null=True, blank=True)

    class Meta:
        ordering = ["-at"]


class POSSession(models.Model):
    """POS opening/closing entry — feeds the POS Closing Summary."""
    STATUS = [("open", "Open"), ("closed", "Closed")]
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="pos_sessions")
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    status = models.CharField(max_length=8, choices=STATUS, default="open")
    opened_at = models.DateTimeField(auto_now_add=True)
    opening_cash = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    closed_at = models.DateTimeField(null=True, blank=True)
    counted_cash = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    closing_note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["-opened_at"]

    def __str__(self):
        return f"POS-{self.pk} ({self.status})"


# ---- field extensions added in wave 1 (kept as concrete columns) ----
