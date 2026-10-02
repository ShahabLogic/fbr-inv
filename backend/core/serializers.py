from django.contrib.auth.models import User
from rest_framework import serializers

from .models import (
    Account, BuyerProvince, Company, Customer, FBRInvoiceType, FBRSettings,
    FBRUoM, GatewayIntegration, GLEntry, HSCode, Invoice, InvoiceItem, Item,
    ItemGroup, Payment, SROItemSNo, SROScheduleNo, SaleType, ScenarioID,
    StockEntry, StockEntryItem, TaxPayerType, TaxProfile, TenantUser,
    Warehouse,
)


class CompanySerializer(serializers.ModelSerializer):
    role = serializers.CharField(read_only=True)

    class Meta:
        model = Company
        fields = ["id", "name", "abbr", "business_name", "ntn_cnic", "province", "address", "phone", "email",
                  "currency", "logo_text", "invoice_prefix", "role", "created_at"]


class MembershipSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    company_name = serializers.CharField(source="company.name", read_only=True)

    class Meta:
        model = TenantUser
        fields = ["id", "username", "email", "company", "company_name", "role", "is_default"]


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

    class Meta:
        model = TaxProfile
        fields = ["id", "name", "sale_type", "sale_type_name", "basis", "sales_tax_rate",
                  "further_tax_rate", "extra_tax_rate", "requires_retail_price", "description"]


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

    class Meta:
        model = Item
        fields = ["id", "code", "name", "group", "group_name", "uom", "uom_name",
                  "hs_code", "hs_code_name", "barcode", "is_stock", "sale_price",
                  "cost_price", "retail_price", "tax_profile", "tax_profile_name",
                  "image_emoji", "is_active", "stock_qty",
                  "st_rate", "ft_rate", "et_rate", "basis", "sale_type_id_from_profile"]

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

    class Meta:
        model = InvoiceItem
        fields = ["id", "item", "item_code", "item_name", "description", "qty", "rate",
                  "uom", "hs_code", "sale_type", "sro_schedule_no", "sro_item_sno",
                  "tax_profile_name", "tax_basis", "retail_price",
                  "sales_tax_rate", "further_tax_rate", "extra_tax_rate",
                  "net_amount", "sales_tax", "further_tax", "extra_tax", "total_tax", "gross_amount"]
        read_only_fields = ["net_amount", "sales_tax", "further_tax", "extra_tax", "total_tax",
                            "gross_amount", "tax_profile_name", "tax_basis"]


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)

    class Meta:
        model = Invoice
        fields = ["id", "name", "kind", "customer", "customer_name", "posting_date", "due_date",
                  "currency", "status", "status_display", "is_pos", "ref_invoice",
                  "invoice_type_fbr", "scenario", "tax_payer_type", "buyer_province",
                  "buyer_ntn_cnic", "seller_ntn_cnic",
                  "fbr_invoice_number", "fbr_status", "fbr_sent_at", "fbr_error", "fbr_response",
                  "net_total", "discount_amount", "tax_breakdown", "total_tax", "grand_total",
                  "paid_amount", "outstanding", "public_token", "remarks", "items",
                  "created_at", "submitted_at"]
        read_only_fields = ["name", "status", "net_total", "total_tax", "grand_total", "tax_breakdown",
                            "paid_amount", "fbr_invoice_number", "fbr_status", "fbr_sent_at", "fbr_error", "fbr_response",
                            "public_token", "submitted_at"]


    def create(self, validated):
        items = validated.pop("items", [])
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
        for it in items:
            obj = InvoiceItem(invoice=inv, **it)
            _compute_line(obj)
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
        fields = ["id", "username", "email", "first_name", "last_name"]


# ------------------------------------------------------ line computation


def _compute_line(line: InvoiceItem):
    """Mirror of the FBR app tax calc: basis + component taxes."""
    from decimal import Decimal

    qty = Decimal(line.qty or 0)
    rate = Decimal(line.rate or 0)
    profile = None
    if line.item_id:
        profile = line.item.tax_profile
    if profile:
        line.tax_profile_name = profile.name
        line.tax_basis = profile.basis
        line.sales_tax_rate = profile.sales_tax_rate
        line.further_tax_rate = profile.further_tax_rate
        line.extra_tax_rate = profile.extra_tax_rate
        if not line.sale_type_id:
            line.sale_type = profile.sale_type
    if not line.uom_id:
        line.uom = line.item.uom
    if not line.hs_code_id:
        line.hs_code = line.item.hs_code
    if line.tax_basis == "retail_price" and line.retail_price:
        line.net_amount = (Decimal(line.retail_price) * qty).quantize(Decimal("0.01"))
    else:
        line.net_amount = (qty * rate).quantize(Decimal("0.01"))
    net = Decimal(line.net_amount)
    line.sales_tax = (net * Decimal(line.sales_tax_rate) / 100).quantize(Decimal("0.01"))
    line.further_tax = (net * Decimal(line.further_tax_rate) / 100).quantize(Decimal("0.01"))
    line.extra_tax = (net * Decimal(line.extra_tax_rate) / 100).quantize(Decimal("0.01"))
    line.total_tax = (line.sales_tax + line.further_tax + line.extra_tax).quantize(Decimal("0.01"))
    line.gross_amount = (net + line.total_tax).quantize(Decimal("0.01"))


def _recalc(inv: Invoice):
    from decimal import Decimal

    from django.db.models import Sum

    agg = inv.items.aggregate(
        net=Sum("net_amount"), st=Sum("sales_tax"), ft=Sum("further_tax"),
        et=Sum("extra_tax"), tax=Sum("total_tax"),
    )
    inv.net_total = agg["net"] or 0
    inv.total_tax = agg["tax"] or 0
    breakdown = []
    if agg["st"]:
        breakdown.append({"label": "Sales Tax", "amount": float(agg["st"])})
    if agg["ft"]:
        breakdown.append({"label": "Further Tax", "amount": float(agg["ft"])})
    if agg["et"]:
        breakdown.append({"label": "Extra Tax", "amount": float(agg["et"])})
    inv.tax_breakdown = breakdown
    inv.grand_total = (Decimal(inv.net_total) + Decimal(inv.total_tax) - Decimal(inv.discount_amount or 0)).quantize(Decimal("0.01"))
    inv.save(update_fields=["net_total", "total_tax", "tax_breakdown", "grand_total"])
