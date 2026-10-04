from django.contrib.auth.models import User
from rest_framework import serializers

from .models import (
    Account, BuyerProvince, Company, Customer, FBRInvoiceType, FBRSettings,
    FBRUoM, GatewayIntegration, GLEntry, HSCode, Invoice, InvoiceItem, Item,
    ItemGroup, Payment, SROItemSNo, SROScheduleNo, SaleType, ScenarioID,
    StockEntry, StockEntryItem, TaxPayerType, TaxProfile, TenantUser,
    Warehouse,
    Supplier, PurchaseInvoice, PurchaseInvoiceItem, PurchasePayment,
    FBRSendLog,
    POSSession,
    )


class MembershipSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    company_name = serializers.CharField(source="company.name", read_only=True)

    class Meta:
        model = TenantUser
        fields = ["id", "username", "email", "company", "company_name", "role", "is_default"]


class CompanySerializer(serializers.ModelSerializer):
    role = serializers.CharField(read_only=True)
    members = MembershipSerializer(many=True, read_only=True)

    class Meta:
        model = Company
        fields = ["id", "name", "abbr", "business_name", "ntn_cnic", "province", "address", "phone", "email",
                  "currency", "logo_text", "bank_details", "letterhead_text", "invoice_prefix", "role", "members",
                  "plain_invoice_default", "created_at"]


# ------------------------------------------------------- FBR global masters


class RefSerializer(serializers.ModelSerializer):
    class Meta:
        fields = ["id", "name"]


class HSCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = HSCode
        fields = ["id", "code", "detail"]


class SimpleRef(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class CustomerSerializer(serializers.ModelSerializer):
    tax_payer_type_name = serializers.CharField(source="tax_payer_type.name", read_only=True)
    buyer_province_name = serializers.CharField(source="buyer_province.name", read_only=True)

    class Meta:
        model = Customer
        fields = ["id", "name", "tax_id", "tax_payer_type", "tax_payer_type_name",
                  "buyer_province", "buyer_province_name", "address", "phone", "email",
                  "opening_balance", "is_active"]
        read_only_fields = ["opening_balance"]


class ItemGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = ItemGroup
        fields = ["id", "name"]


class TaxProfileSerializer(serializers.ModelSerializer):
    sale_type_name = serializers.CharField(source="sale_type.name", read_only=True)
    default_sro_schedule_name = serializers.CharField(source="default_sro_schedule.name", read_only=True)
    default_sro_item_name = serializers.CharField(source="default_sro_item.name", read_only=True)

    class Meta:
        model = TaxProfile
        fields = ["id", "name", "enabled", "sale_type", "sale_type_name", "basis", "sales_tax_rate",
                  "further_tax_rate", "extra_tax_rate", "fed_rate",
                  "further_basis", "extra_basis", "fed_basis",
                  "requires_retail_price", "requires_fixed_notified", "requires_sro_fields",
                  "default_sro_schedule", "default_sro_schedule_name",
                  "default_sro_item", "default_sro_item_name", "description"]


class ItemSerializer(serializers.ModelSerializer):
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    hs_code_name = serializers.CharField(source="hs_code.code", read_only=True)
    group_name = serializers.CharField(source="group.name", read_only=True)
    tax_profile_name = serializers.CharField(source="tax_profile.name", read_only=True)
    stock_qty = serializers.SerializerMethodField()
    st_rate = serializers.FloatField(source="tax_profile.sales_tax_rate", read_only=True)
    ft_rate = serializers.FloatField(source="tax_profile.further_tax_rate", read_only=True)
    et_rate = serializers.FloatField(source="tax_profile.extra_tax_rate", read_only=True)
    basis = serializers.CharField(source="tax_profile.basis", read_only=True)
    sale_type_id_from_profile = serializers.IntegerField(source="tax_profile.sale_type_id", read_only=True)
    sale_type_name = serializers.CharField(source="tax_profile.sale_type.name", read_only=True)
    fed_rate = serializers.FloatField(source="tax_profile.fed_rate", read_only=True)
    default_sro_schedule = serializers.IntegerField(source="tax_profile.default_sro_schedule_id", read_only=True)
    default_sro_schedule_name = serializers.CharField(source="tax_profile.default_sro_schedule.name", read_only=True)
    default_sro_item = serializers.IntegerField(source="tax_profile.default_sro_item_id", read_only=True)
    default_sro_item_name = serializers.CharField(source="tax_profile.default_sro_item.name", read_only=True)
    profile_desc = serializers.CharField(source="tax_profile.description", read_only=True)

    class Meta:
        model = Item
        fields = ["id", "code", "name", "group", "group_name", "uom", "uom_name",
                  "hs_code", "hs_code_name", "barcode", "is_stock", "sale_price",
                  "cost_price", "retail_price", "tax_profile", "tax_profile_name", "reorder_level",
                  "image_emoji", "is_active", "stock_qty",
                  "st_rate", "ft_rate", "et_rate", "basis", "sale_type_id_from_profile",
                  "sale_type_name", "fed_rate", "default_sro_schedule", "default_sro_schedule_name",
                  "default_sro_item", "default_sro_item_name", "profile_desc"]

    def get_stock_qty(self, obj):
        from django.db.models import Sum
        r = obj.stock_ledger.aggregate(q=Sum("qty_change"))
        return float(r["q"] or 0)


class WarehouseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Warehouse
        fields = ["id", "name", "abbr"]


class StockEntryItemSerializer(serializers.ModelSerializer):
    item_code = serializers.CharField(source="item.code", read_only=True)
    item_name = serializers.CharField(source="item.name", read_only=True)

    class Meta:
        model = StockEntryItem
        fields = ["id", "item", "item_code", "item_name", "source_warehouse", "target_warehouse", "qty", "rate"]


class StockEntrySerializer(serializers.ModelSerializer):
    items = StockEntryItemSerializer(many=True)
    created_by_name = serializers.CharField(source="created_by.username", read_only=True, default="")

    class Meta:
        model = StockEntry
        fields = ["id", "entry_type", "posting_date", "remarks", "items", "created_by_name", "created_at"]
        read_only_fields = ["created_at"]

    def create(self, validated):
        items = validated.pop("items", [])
        entry = StockEntry.objects.create(**validated)
        for it in items:
            StockEntryItem.objects.create(entry=entry, **it)
        return entry


class InvoiceItemSerializer(serializers.ModelSerializer):
    item_code = serializers.CharField(source="item.code", read_only=True)
    item_name = serializers.CharField(source="item.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    sale_type_name = serializers.CharField(source="sale_type.name", read_only=True)
    hs_code_name = serializers.CharField(source="hs_code.code", read_only=True)

    class Meta:
        model = InvoiceItem
        fields = ["id", "item", "item_code", "item_name", "uom_name", "description", "qty", "rate",
                  "uom", "hs_code", "hs_code_name", "sale_type", "sale_type_name", "sro_schedule_no", "sro_item_sno",
                  "tax_profile_name", "tax_basis", "retail_price",
                  "sales_tax_rate", "further_tax_rate", "extra_tax_rate", "fed_rate", "taxable_value",
                  "custom_tax_label", "custom_tax_rate", "custom_tax",
                  "batch", "mfg_date", "exp_date",
                  "net_amount", "sales_tax", "further_tax", "extra_tax", "fed", "total_tax", "gross_amount"]
        read_only_fields = ["net_amount", "sales_tax", "further_tax", "extra_tax", "fed", "custom_tax", "total_tax",
                            "gross_amount", "tax_profile_name", "tax_basis"]


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)

    class Meta:
        model = Invoice
        fields = ["id", "name", "kind", "tax_mode", "customer", "customer_name", "posting_date", "due_date",
                  "currency", "status", "status_display", "is_pos", "session", "ref_invoice",
                  "invoice_type_fbr", "scenario", "tax_payer_type", "buyer_province",
                  "buyer_ntn_cnic", "seller_ntn_cnic",
                  "fbr_invoice_number", "fbr_status", "fbr_status_code", "fbr_sent_at", "fbr_error", "fbr_response",
                  "return_reason",
                  "net_total", "discount_amount", "tax_breakdown", "total_tax", "grand_total",
                  "paid_amount", "outstanding", "public_token", "remarks", "items",
                  "created_at", "submitted_at"]
        read_only_fields = ["name", "status", "net_total", "total_tax", "grand_total", "tax_breakdown",
                            "paid_amount", "fbr_invoice_number", "fbr_status", "fbr_status_code", "fbr_sent_at", "fbr_error", "fbr_response",
                            "public_token", "submitted_at"]

    def validate(self, attrs):
        kind = attrs.get("kind", getattr(self.instance, "kind", "sale"))
        ref = attrs.get("ref_invoice", getattr(self.instance, "ref_invoice_id", None))
        if kind == "return" and not ref:
            raise serializers.ValidationError(
                {"ref_invoice": "Credit Note / Return invoices require a source invoice "
                                "(used as FBR invoiceRefNo). Select the original invoice."})
        return attrs


    def create(self, validated):
        items = validated.pop("items", [])
        co = validated.get("company")
        if not validated.get("tax_mode"):
            validated["tax_mode"] = "plain" if getattr(co, "plain_invoice_default", False) else "standard"
        inv = Invoice.objects.create(**validated)
        self._save_items(inv, items)
        _recalc(inv)
        return inv

    def update(self, instance, validated):
        if instance.status != "draft":
            raise serializers.ValidationError("Only draft invoices can be edited.")
        items = validated.pop("items", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if items is not None:
            instance.items.all().delete()
            self._save_items(instance, items)
        _recalc(instance)
        return instance

    def _save_items(self, inv, items):
        override_keys = ("sales_tax_rate", "further_tax_rate", "extra_tax_rate", "fed_rate",
                         "custom_tax_label", "custom_tax_rate")
        for it in items:
            obj = InvoiceItem(invoice=inv, **it)
            # UI sends component rates directly; profile resolution happens first,
            # any explicitly-sent rate then wins (per-line tax adjustment).
            ov = {k: it[k] for k in override_keys if k in it and it[k] not in (None, "")}
            _compute_line(obj, overrides=ov)
            obj.save()


class PaymentSerializer(serializers.ModelSerializer):
    invoice_name = serializers.CharField(source="invoice.name", read_only=True)
    customer_name = serializers.CharField(source="invoice.customer.name", read_only=True)

    class Meta:
        model = Payment
        fields = ["id", "invoice", "invoice_name", "customer_name", "posting_date", "mode",
                  "amount", "reference", "created_at"]
        read_only_fields = ["created_at"]


class AccountSerializer(serializers.ModelSerializer):
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = ["id", "name", "code", "account_type", "parent", "is_group", "balance"]

    def get_balance(self, obj):
        from django.db.models import Sum
        r = obj.entries.aggregate(d=Sum("debit"), c=Sum("credit"))
        d, c = r["d"] or 0, r["c"] or 0
        return float(d - c) if obj.account_type in ("asset", "expense") else float(c - d)


class GLEntrySerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(source="account.name", read_only=True)
    account_type = serializers.CharField(source="account.account_type", read_only=True)

    class Meta:
        model = GLEntry
        fields = ["id", "posting_date", "account", "account_name", "account_type", "debit",
                  "credit", "voucher_type", "voucher_id", "party", "remarks"]


class FBRSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = FBRSettings
        exclude = ["company"]
        extra_kwargs = {
            "sandbox_token": {"write_only": True},
            "production_token": {"write_only": True},
        }

    def to_representation(self, obj):
        data = super().to_representation(obj)
        data["sandbox_token_set"] = bool(obj.sandbox_token)
        data["production_token_set"] = bool(obj.production_token)
        data["default_tax_profile_name"] = obj.default_tax_profile.name if obj.default_tax_profile_id else ""
        return data


class IntegrationSerializer(serializers.ModelSerializer):
    class Meta:
        model = GatewayIntegration
        fields = ["id", "kind", "name", "endpoint_url", "auth_header", "enabled",
                  "on_invoice_submit", "config", "created_at"]
        extra_kwargs = {"auth_value": {"write_only": True}}

    def to_representation(self, obj):
        data = super().to_representation(obj)
        data["auth_value_set"] = bool(obj.auth_value)
        return data

    def create(self, validated):
        auth_value = self.initial_data.get("auth_value", "")
        obj = super().create(validated)
        if auth_value:
            obj.auth_value = auth_value
            obj.save(update_fields=["auth_value"])
        return obj

    def update(self, obj, validated):
        auth_value = self.initial_data.get("auth_value", "")
        obj = super().update(obj, validated)
        if auth_value:
            obj.auth_value = auth_value
            obj.save(update_fields=["auth_value"])
        return obj


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "is_staff", "is_superuser"]


# ------------------------------------------------------ line computation


def _settings_for(company):
    """Return company's FBRSettings or None (OneToOne reverse may not exist)."""
    try:
        return company.fbr_settings
    except Exception:
        return None


def _base_for(basis, sv, rp, mv):
    """Component taxable base per upstream basis semantics.

    sales_value → qty×rate · retail_price / fixed_notified → retail(MRP)×qty
    (falls back to sales value) · manual → manual taxable value (falls back to sv).
    """
    if basis in ("retail_price", "fixed_notified"):
        return rp if rp > 0 else sv
    if basis == "manual":
        return mv if mv > 0 else sv
    return sv


def _compute_line(line: InvoiceItem, overrides: dict | None = None):
    """Mirror of the upstream FBR app tax engine: main basis + per-component
    bases, FED, manual taxable value, and profile-driven SRO/sale-type defaults.

    `overrides` (POS/UI line editor) adjusts per-line component rates after
    profile resolution: sales_tax_rate / further_tax_rate / extra_tax_rate /
    fed_rate / custom_tax_label / custom_tax_rate.
    Plain-mode invoices (tax_mode='plain') keep item/master defaults but
    charge zero tax of any kind.
    """
    from decimal import Decimal

    qty = Decimal(line.qty or 0)
    rate = Decimal(line.rate or 0)
    sv = (qty * rate).quantize(Decimal("0.01"))
    rp = (Decimal(line.retail_price or 0) * qty).quantize(Decimal("0.01"))
    mv = Decimal(line.taxable_value or 0).quantize(Decimal("0.01"))

    plain = bool(getattr(line.invoice, "tax_mode", "standard") == "plain")

    company = line.invoice.company if line.invoice else None
    settings = _settings_for(company) if company else None
    profile = None
    allow_item_level = getattr(settings, "allow_item_level_tax_profile", True)
    if line.item_id and allow_item_level:
        profile = line.item.tax_profile
    if profile is None and settings is not None and settings.default_tax_profile_id:
        profile = settings.default_tax_profile

    if profile:
        line.tax_profile_name = profile.name
        line.tax_basis = profile.basis
        line.sales_tax_rate = profile.sales_tax_rate
        line.further_tax_rate = profile.further_tax_rate
        line.extra_tax_rate = profile.extra_tax_rate
        line.fed_rate = getattr(profile, "fed_rate", 0.0) or 0.0
        further_basis = getattr(profile, "further_basis", "sales_value")
        extra_basis = getattr(profile, "extra_basis", "sales_value")
        fed_basis = getattr(profile, "fed_basis", "sales_value")
        if not line.sale_type_id:
            line.sale_type = profile.sale_type
        if not line.sro_schedule_no_id and getattr(profile, "default_sro_schedule_id", None):
            line.sro_schedule_no = profile.default_sro_schedule
        if not line.sro_item_sno_id and getattr(profile, "default_sro_item_id", None):
            line.sro_item_sno = profile.default_sro_item
    else:
        line.tax_profile_name = ""
        further_basis = extra_basis = fed_basis = "sales_value"

    if not line.uom_id:
        line.uom = line.item.uom
    if not line.hs_code_id:
        line.hs_code = line.item.hs_code
    if not line.retail_price and line.item_id and line.item.retail_price:
        line.retail_price = line.item.retail_price
        rp = (Decimal(line.retail_price or 0) * qty).quantize(Decimal("0.01"))

    # per-line overrides (POS adjust-taxes / invoice-new line editor)
    ov = overrides or {}
    for k in ("sales_tax_rate", "further_tax_rate", "extra_tax_rate", "fed_rate",
              "custom_tax_label", "custom_tax_rate"):
        if ov.get(k) not in (None, ""):
            setattr(line, k, ov[k])

    if plain:
        line.tax_profile_name = ""
        line.sales_tax_rate = line.further_tax_rate = line.extra_tax_rate = line.fed_rate = 0.0
        line.custom_tax_rate = 0.0

    if not line.tax_basis:
        line.tax_basis = "sales_value"
    net = _base_for(line.tax_basis, sv, rp, mv)
    line.net_amount = net.quantize(Decimal("0.01"))
    line.sales_tax = (net * Decimal(line.sales_tax_rate) / 100).quantize(Decimal("0.01"))
    line.further_tax = (_base_for(further_basis, sv, rp, mv) * Decimal(line.further_tax_rate) / 100).quantize(Decimal("0.01"))
    line.extra_tax = (_base_for(extra_basis, sv, rp, mv) * Decimal(line.extra_tax_rate) / 100).quantize(Decimal("0.01"))
    line.fed = (_base_for(fed_basis, sv, rp, mv) * Decimal(getattr(line, "fed_rate", 0.0) or 0.0) / 100).quantize(Decimal("0.01"))
    line.custom_tax = (net * Decimal(getattr(line, "custom_tax_rate", 0.0) or 0.0) / 100).quantize(Decimal("0.01"))
    line.total_tax = (line.sales_tax + line.further_tax + line.extra_tax + line.fed + line.custom_tax).quantize(Decimal("0.01"))
    line.gross_amount = (net + line.total_tax).quantize(Decimal("0.01"))


def _recalc(inv: Invoice):
    from decimal import Decimal

    from django.db.models import Sum

    agg = inv.items.aggregate(
        net=Sum("net_amount"), st=Sum("sales_tax"), ft=Sum("further_tax"),
        et=Sum("extra_tax"), fed=Sum("fed"), tax=Sum("total_tax"),
    )
    inv.net_total = agg["net"] or 0
    inv.total_tax = agg["tax"] or 0
    if inv.tax_mode == "plain":
        inv.total_tax = 0
    breakdown = []
    if inv.tax_mode != "plain":
        if agg["st"]:
            breakdown.append({"label": "Sales Tax", "amount": float(agg["st"])})
        if agg["ft"]:
            breakdown.append({"label": "Further Tax", "amount": float(agg["ft"])})
        if agg["et"]:
            breakdown.append({"label": "Extra Tax", "amount": float(agg["et"])})
        if agg["fed"]:
            breakdown.append({"label": "FED", "amount": float(agg["fed"])})
        # custom POS/UI taxes, grouped per label
        custom = inv.items.exclude(custom_tax=0).values_list("custom_tax_label", "custom_tax")
        grouped: dict = {}
        for label, amt in custom:
            grouped[label or "Custom Tax"] = grouped.get(label or "Custom Tax", 0) + float(amt or 0)
        for label, amt in grouped.items():
            if amt:
                breakdown.append({"label": label, "amount": round(amt, 2)})
    inv.tax_breakdown = breakdown
    inv.grand_total = (Decimal(inv.net_total) + Decimal(inv.total_tax) - Decimal(inv.discount_amount or 0)).quantize(Decimal("0.01"))
    inv.save(update_fields=["net_total", "total_tax", "tax_breakdown", "grand_total"])


# ---------------------------------------------------------- purchasing ---


class SupplierSerializer(serializers.ModelSerializer):
    outstanding = serializers.SerializerMethodField()

    class Meta:
        model = Supplier
        fields = ["id", "name", "contact_person", "phone", "email", "address", "ntn",
                  "opening_balance", "is_active", "created_at", "outstanding"]
        read_only_fields = ["opening_balance", "created_at", "outstanding"]

    def get_outstanding(self, obj):
        return float(obj.opening_balance or 0)


class PurchaseInvoiceItemSerializer(serializers.ModelSerializer):
    item_code = serializers.CharField(source="item.code", read_only=True)
    item_name = serializers.CharField(source="item.name", read_only=True)
    is_stock = serializers.BooleanField(source="item.is_stock", read_only=True)

    class Meta:
        model = PurchaseInvoiceItem
        fields = ["id", "item", "item_code", "item_name", "is_stock", "description", "qty", "rate",
                  "tax_rate", "net_amount", "tax_amount", "total_amount"]
        read_only_fields = ["net_amount", "tax_amount", "total_amount"]


class PurchaseInvoiceSerializer(serializers.ModelSerializer):
    items = PurchaseInvoiceItemSerializer(many=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True, default="")
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)

    class Meta:
        model = PurchaseInvoice
        fields = ["id", "name", "supplier", "supplier_name", "supplier_invoice_no",
                  "posting_date", "due_date", "currency", "warehouse", "warehouse_name",
                  "status", "status_display", "net_total", "tax_amount", "grand_total",
                  "paid_amount", "outstanding", "remarks", "items", "created_at", "submitted_at"]
        read_only_fields = ["name", "status", "net_total", "tax_amount", "grand_total",
                            "paid_amount", "submitted_at", "created_at"]

    def create(self, validated):
        items = validated.pop("items", [])
        pur = PurchaseInvoice.objects.create(**validated)
        self._save_items(pur, items)
        _recalc_purchase(pur)
        return pur

    def update(self, instance, validated):
        if instance.status != "draft":
            raise serializers.ValidationError("Only draft purchase invoices can be edited.")
        items = validated.pop("items", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if items is not None:
            instance.items.all().delete()
            self._save_items(instance, items)
        _recalc_purchase(instance)
        return instance

    def _save_items(self, pur, items):
        for it in items:
            obj = PurchaseInvoiceItem(purchase=pur, **it)
            obj.net_amount = (obj.qty * obj.rate).quantize(__import__("decimal").Decimal("0.01"))
            obj.tax_amount = (obj.net_amount * __import__("decimal").Decimal(str(obj.tax_rate or 0)) / 100).quantize(__import__("decimal").Decimal("0.01"))
            obj.total_amount = obj.net_amount + obj.tax_amount
            obj.save()


def _recalc_purchase(pur: PurchaseInvoice):
    from django.db.models import Sum

    agg = pur.items.aggregate(net=Sum("net_amount"), tax=Sum("tax_amount"), tot=Sum("total_amount"))
    pur.net_total = agg["net"] or 0
    pur.tax_amount = agg["tax"] or 0
    pur.grand_total = agg["tot"] or 0
    pur.save(update_fields=["net_total", "tax_amount", "grand_total"])


class PurchasePaymentSerializer(serializers.ModelSerializer):
    purchase_name = serializers.CharField(source="purchase.name", read_only=True)
    supplier_name = serializers.CharField(source="purchase.supplier.name", read_only=True)

    class Meta:
        model = PurchasePayment
        fields = ["id", "purchase", "purchase_name", "supplier_name", "posting_date",
                  "mode", "amount", "reference", "created_at"]
        read_only_fields = ["created_at"]


# ---------------------------------------------------- wave-1 remainder ---


class FBRSendLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = FBRSendLog
        fields = ["id", "at", "ok", "status_code", "message", "payload", "response"]


class POSSessionSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)
    invoice_count = serializers.SerializerMethodField()
    sales_total = serializers.SerializerMethodField()
    fbr_sent = serializers.SerializerMethodField()
    fbr_not_sent = serializers.SerializerMethodField()
    payments_by_mode = serializers.SerializerMethodField()
    expected_cash = serializers.SerializerMethodField()
    variance = serializers.SerializerMethodField()

    class Meta:
        model = POSSession
        fields = ["id", "user", "user_name", "status", "opened_at", "opening_cash",
                  "closed_at", "counted_cash", "closing_note",
                  "invoice_count", "sales_total", "fbr_sent", "fbr_not_sent",
                  "payments_by_mode", "expected_cash", "variance"]
        read_only_fields = ["opened_at", "closed_at", "status"]

    def _invs(self, obj):
        return obj.invoices.exclude(status="cancelled")

    def get_invoice_count(self, obj):
        return self._invs(obj).count()

    def get_sales_total(self, obj):
        from django.db.models import Sum
        return float(self._invs(obj).aggregate(t=Sum("grand_total"))["t"] or 0)

    def get_fbr_sent(self, obj):
        return self._invs(obj).exclude(fbr_invoice_number="").count()

    def get_fbr_not_sent(self, obj):
        return self.get_invoice_count(obj) - self.get_fbr_sent(obj)

    def get_payments_by_mode(self, obj):
        from django.db.models import Sum
        from .models import Payment
        rows = (Payment.objects.filter(invoice__session=obj)
                .values("mode").annotate(t=Sum("amount")))
        return {r["mode"]: float(r["t"] or 0) for r in rows}

    def get_expected_cash(self, obj):
        return float(obj.opening_cash or 0) + self.get_payments_by_mode(obj).get("cash", 0.0)

    def get_variance(self, obj):
        if obj.counted_cash is None:
            return None
        return float(obj.counted_cash) - self.get_expected_cash(obj)
