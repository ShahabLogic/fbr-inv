import base64
import csv
import io
from decimal import Decimal

import qrcode
import requests
from django.contrib.auth.models import User
from django.core.signing import BadSignature, loads
from django.db import transaction
from django.db.models import Count, F, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import fbr_service, gl
from .models import (
    Account, BuyerProvince, Company, Customer, FBRInvoiceType, FBRSettings,
    FBRUoM, GatewayIntegration, GLEntry, HSCode, Invoice, Item, ItemGroup,
    Payment, SROItemSNo, SROScheduleNo, SaleType, ScenarioID, StockEntry,
    StockLedgerEntry, TaxPayerType, TaxProfile, TenantUser, Warehouse,
)
from .serializers import (
    AccountSerializer, CompanySerializer, CustomerSerializer,
    FBRSettingsSerializer, GLEntrySerializer, HSCodeSerializer,
    IntegrationSerializer, InvoiceSerializer, ItemGroupSerializer,
    ItemSerializer, MembershipSerializer, PaymentSerializer,
    StockEntrySerializer, TaxProfileSerializer, UserSerializer,
    WarehouseSerializer, _compute_line,
)
from .tenancy import TenantViewSet, require_role


# --------------------------------------------------------------- auth ---


class MeView(APIView):
    def get(self, request):
        u = request.user
        memberships = TenantUser.objects.filter(user=u).select_related("company")
        return Response(
            {
                "user": UserSerializer(u).data,
                "companies": [
                    {
                        "id": m.company.id, "name": m.company.name, "abbr": m.company.abbr,
                        "currency": m.company.currency, "logo_text": m.company.logo_text,
                        "role": m.role, "is_default": m.is_default,
                    }
                    for m in memberships
                ],
            }
        )


@api_view(["POST"])
@permission_classes([AllowAny])
def signup(request):
    """Create user + first company (owner) in one step."""
    data = request.data
    username, password = data.get("username", "").strip(), data.get("password", "")
    company_name = data.get("company_name", "").strip()
    if not username or not password or not company_name:
        return Response({"detail": "username, password and company_name are required"}, status=400)
    if User.objects.filter(username=username).exists():
        return Response({"detail": "Username already taken"}, status=400)
    with transaction.atomic():
        user = User.objects.create_user(username=username, password=password, email=data.get("email", ""))
        company = Company.objects.create(name=company_name, abbr=data.get("abbr", company_name[:4].upper()))
        TenantUser.objects.create(user=user, company=company, role="owner", is_default=True)
        from .seeding import seed_company_defaults
        seed_company_defaults(company)
    return Response({"ok": True, "user": username, "company": company.name})


# ------------------------------------------------------------ tenants ---


class CompanyViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySerializer

    def get_queryset(self):
        return Company.objects.filter(members__user=self.request.user).distinct()

    def perform_create(self, serializer):
        company = serializer.save()
        TenantUser.objects.create(user=self.request.user, company=company, role="owner", is_default=False)
        from .seeding import seed_company_defaults
        seed_company_defaults(company)

    def perform_update(self, serializer):
        company = self.get_object()
        require_role_simple(self.request, company, "owner", "manager")
        serializer.save()

    @action(detail=True, methods=["get"])
    def members(self, request, pk=None):
        company = self.get_object()
        return Response(MembershipSerializer(company.members.select_related("user"), many=True).data)

    @action(detail=True, methods=["post"])
    def add_member(self, request, pk=None):
        company = self.get_object()
        require_role_simple(request, company, "owner", "manager")
        username = request.data.get("username")
        role = request.data.get("role", "staff")
        user, created = User.objects.get_or_create(username=username, defaults={"email": request.data.get("email", "")})
        if created:
            user.set_password(request.data.get("password", "changeme123"))
            user.save()
        m, _ = TenantUser.objects.update_or_create(user=user, company=company, defaults={"role": role})
        return Response(MembershipSerializer(m).data, status=201)


def require_role_simple(request, company, *roles):
    m = TenantUser.objects.filter(user=request.user, company=company).first()
    if not m or m.role not in roles:
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied("Insufficient role")


# ------------------------------------------------------ tenant viewsets ---


class CustomerViewSet(TenantViewSet):
    serializer_class = CustomerSerializer
    queryset = Customer.objects.select_related("tax_payer_type", "buyer_province")

    def get_queryset(self):
        qs = super().get_queryset()
        q = self.request.query_params.get("search")
        if q:
            qs = qs.filter(name__icontains=q)
        return qs


class ItemGroupViewSet(TenantViewSet):
    serializer_class = ItemGroupSerializer
    queryset = ItemGroup.objects.all()


class ItemViewSet(TenantViewSet):
    serializer_class = ItemSerializer
    queryset = Item.objects.select_related("group", "uom", "hs_code", "tax_profile")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("search"):
            qs = qs.filter(name__icontains=p["search"]) | qs.filter(code__icontains=p["search"]) | qs.filter(barcode__icontains=p["search"])
        if p.get("group"):
            qs = qs.filter(group_id=p["group"])
        if p.get("pos") == "1":
            qs = qs.filter(is_active=True)
        return qs.distinct()

    @action(detail=True, methods=["get"])
    def barcode(self, request, pk=None):
        item = self.get_object()
        import barcode as bc
        from barcode.writer import ImageWriter
        code = item.barcode or item.code
        buf = io.BytesIO()
        bc.get("code128", code, writer=ImageWriter()).write(buf, options={"module_height": 12, "font_size": 6, "write_text": True})
        uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        return Response({"barcode": code, "image": uri})


class WarehouseViewSet(TenantViewSet):
    serializer_class = WarehouseSerializer
    queryset = Warehouse.objects.all()


class TaxProfileViewSet(TenantViewSet):
    serializer_class = TaxProfileSerializer
    queryset = TaxProfile.objects.select_related("sale_type")


class StockEntryViewSet(TenantViewSet):
    serializer_class = StockEntrySerializer
    queryset = StockEntry.objects.prefetch_related("items__item")

    @action(detail=True, methods=["post"])
    def post_stock(self, request, pk=None):
        entry = self.get_object()
        gl.post_stock_entry_gl(entry)
        return Response({"ok": True})


@api_view(["GET"])
def integration_logs(request):
    co = _active_company(request)
    from .models import IntegrationLog
    rows = (IntegrationLog.objects.filter(integration__company=co)
            .select_related("integration").order_by("-created_at")[:200])
    return Response([{
        "id": l.id, "integration": l.integration.name, "kind": l.integration.kind,
        "event": l.event, "ok": l.ok, "status": l.response_status,
        "payload": l.payload, "created_at": l.created_at,
    } for l in rows])


@api_view(["GET"])
def stock_levels(request):
    comp = _active_company(request)
    warehouse = request.query_params.get("warehouse")
    qs = StockLedgerEntry.objects.filter(company=comp).values(
        "item_id", "item__code", "item__name", "warehouse__name"
    ).annotate(qty=Sum("qty_change"), value=Sum(F("qty_change") * F("valuation_rate")))
    if warehouse:
        qs = qs.filter(warehouse_id=warehouse)
    return Response(list(qs))


# ------------------------------------------------------------ invoicing ---


class InvoiceViewSet(TenantViewSet):
    serializer_class = InvoiceSerializer
    queryset = Invoice.objects.select_related("customer", "scenario", "invoice_type_fbr").prefetch_related("items")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("kind"):
            qs = qs.filter(kind=p["kind"])
        if p.get("search"):
            qs = qs.filter(name__icontains=p["search"]) | qs.filter(customer__name__icontains=p["search"])
        if p.get("is_pos") in ("0", "1"):
            qs = qs.filter(is_pos=p["is_pos"] == "1")
        return qs

    def destroy(self, request, *args, **kwargs):
        inv = self.get_object()
        if inv.status != "draft":
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Only draft invoices can be deleted.")
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def submit(self, request, pk=None):
        inv = Invoice.objects.select_for_update().get(pk=self.get_object().pk)
        if inv.status != "draft":
            return Response({"detail": "Invoice is not in draft state"}, status=400)
        # snapshot FBR header fields
        cust = inv.customer
        if not inv.buyer_province_id:
            inv.buyer_province = cust.buyer_province
        if not inv.tax_payer_type_id:
            inv.tax_payer_type = cust.tax_payer_type
        if not inv.buyer_ntn_cnic:
            inv.buyer_ntn_cnic = cust.tax_id
        if not inv.seller_ntn_cnic:
            inv.seller_ntn_cnic = inv.company.ntn_cnic
        inv.allocate_name()
        inv.ensure_public_token()
        inv.status = "submitted"
        inv.submitted_at = timezone.now()
        inv.save()
        gl.post_invoice_gl(inv)
        _fire_webhooks(inv, "invoice.submitted")
        return Response(self.get_serializer(inv).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def cancel(self, request, pk=None):
        inv = Invoice.objects.select_for_update().get(pk=self.get_object().pk)
        if inv.status == "paid":
            return Response({"detail": "Cannot cancel a fully paid invoice"}, status=400)
        if inv.fbr_invoice_number:
            return Response({"detail": "Invoice was sent to FBR; issue a Credit Note instead"}, status=400)
        inv.status = "cancelled"
        inv.save(update_fields=["status"])
        return Response({"ok": True})

    @action(detail=True, methods=["post"])
    def send_to_fbr(self, request, pk=None):
        inv = self.get_object()
        try:
            ok, data = fbr_service.send_invoice_to_fbr(inv)
        except fbr_service.FBRValidationError as e:
            return Response({"ok": False, "error": str(e)}, status=400)
        body = InvoiceSerializer(inv, context=self.get_serializer_context()).data
        return Response({"ok": ok, "fbr": data, "invoice": body})

    @action(detail=True, methods=["get"])
    def qr(self, request, pk=None):
        inv = self.get_object()
        origin = request.headers.get("X-Frontend-Origin") or request.build_absolute_uri("/").rstrip("/")
        return Response(_qr_payload(inv, origin))


class PaymentViewSet(TenantViewSet):
    serializer_class = PaymentSerializer
    queryset = Payment.objects.select_related("invoice__customer")

    @transaction.atomic
    def perform_create(self, serializer):
        company = self.get_active_company()
        pay = serializer.save(company=company, created_by=self.request.user)
        if pay.invoice.company_id != company.id:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Invoice does not belong to active company")
        if pay.invoice.status in ("draft", "cancelled"):
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Cannot receive payment for draft/cancelled invoice")
        gl.post_payment_gl(pay)


class POSCheckout(APIView):
    """One-call POS: create invoice + submit + optional payment. Returns print data."""

    @transaction.atomic
    def post(self, request):
        company = _active_company(request)
        data = request.data
        customer = Customer.objects.filter(company=company, id=data.get("customer")).first()
        if not customer and data.get("customer_name"):
            customer = Customer.objects.create(company=company, name=data["customer_name"])
        if not customer:
            customer, _ = Customer.objects.get_or_create(company=company, name="Walk-in Customer")
        inv = Invoice(
            company=company, customer=customer, is_pos=True,
            posting_date=timezone.localdate(), due_date=timezone.localdate(),
            created_by=request.user,
        )
        inv.save()
        from .serializers import InvoiceItemSerializer
        from .models import InvoiceItem, Item
        for row in data.get("items", []):
            item = Item.objects.get(company=company, pk=row["item"])
            line = InvoiceItem(
                invoice=inv, item=item, qty=row.get("qty", 1),
                rate=row.get("rate", item.sale_price), retail_price=item.retail_price or 0,
            )
            _compute_line(line)
            line.save()
        from .serializers import _recalc
        _recalc(inv)
        # submit
        inv.refresh_from_db()
        if not inv.buyer_ntn_cnic:
            inv.buyer_ntn_cnic = customer.tax_id or ""
        if not inv.seller_ntn_cnic:
            inv.seller_ntn_cnic = company.ntn_cnic or ""
        with transaction.atomic():
            inv = Invoice.objects.select_for_update().get(pk=inv.pk)
            inv.allocate_name()
            inv.ensure_public_token()
            inv.status = "submitted"
            inv.submitted_at = timezone.now()
            inv.save()
            gl.post_invoice_gl(inv)
        # payment
        pay_amount = Decimal(str(data.get("pay_amount", inv.grand_total)))
        mode = data.get("mode", "cash")
        pay = Payment.objects.create(
            company=company, invoice=inv, posting_date=timezone.localdate(),
            mode=mode, amount=pay_amount, reference=data.get("reference", ""), created_by=request.user,
        )
        gl.post_payment_gl(pay)
        _fire_webhooks(inv, "invoice.submitted")
        origin = request.headers.get("X-Frontend-Origin") or request.build_absolute_uri("/").rstrip("/")
        return Response({"invoice": InvoiceSerializer(inv).data, "qr": _qr_payload(inv, origin)}, status=201)


# ------------------------------------------------------------- FBR hub ---


class FBRSettingsView(APIView):
    def get(self, request):
        company = _active_company(request)
        obj, _ = FBRSettings.objects.get_or_create(company=company)
        return Response(FBRSettingsSerializer(obj).data)

    def patch(self, request):
        company = _active_company(request)
        require_role_simple(request, company, "owner", "manager")
        obj, _ = FBRSettings.objects.get_or_create(company=company)
        ser = FBRSettingsSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    @api_view(["POST"])
    def test_connection(cls):
        return cls()(cls.__request__)


@api_view(["GET"])
def fbr_masters(request):
    """All shared FBR reference masters in one payload (they're public data)."""
    def names(m):
        return list(m.objects.values("id", "name"))

    def scenario():
        return list(ScenarioID.objects.values("id", "scenario_id", "detail"))

    limit = int(request.query_params.get("limit", 500))
    hs_qs = HSCode.objects.all()
    q = request.query_params.get("hs_search")
    if q:
        hs_qs = hs_qs.filter(code__icontains=q) | hs_qs.filter(detail__icontains=q)
    return Response(
        {
            "hs_codes": list(hs_qs.values("id", "code", "detail")[:limit]),
            "hs_total": HSCode.objects.count(),
            "uoms": names(FBRUoM),
            "buyer_provinces": names(BuyerProvince),
            "scenarios": scenario(),
            "sale_types": names(SaleType),
            "sro_schedule_nos": names(SROScheduleNo),
            "sro_item_snos": names(SROItemSNo),
            "tax_payer_types": names(TaxPayerType),
            "invoice_types": names(FBRInvoiceType),
        }
    )


# -------------------------------------------------------------- ledger ---


class AccountViewSet(TenantViewSet):
    serializer_class = AccountSerializer
    queryset = Account.objects.all()


class GLEntryViewSet(TenantViewSet):
    serializer_class = GLEntrySerializer
    http_method_names = ["get"]

    def get_queryset(self):
        qs = GLEntry.objects.select_related("account").order_by("-posting_date", "-id")
        comp = self.get_active_company(required=False)
        if comp:
            qs = qs.filter(company=comp)
        p = self.request.query_params
        if p.get("account"):
            qs = qs.filter(account_id=p["account"])
        if p.get("from"):
            qs = qs.filter(posting_date__gte=p["from"])
        if p.get("to"):
            qs = qs.filter(posting_date__lte=p["to"])
        if p.get("voucher"):
            qs = qs.filter(voucher_type=p["voucher"])
        return qs


class IntegrationViewSet(TenantViewSet):
    serializer_class = IntegrationSerializer
    queryset = GatewayIntegration.objects.all()

    @action(detail=True, methods=["post"])
    def test_call(self, request, pk=None):
        integ = self.get_object()
        payload = {"event": "integration.test", "sample": True,
                   "message": f"Test call from FBR Suite workspace {integ.company.name}"}
        from .models import IntegrationLog
        try:
            headers = {integ.auth_header: integ.auth_value} if integ.auth_header else {}
            r = requests.post(integ.endpoint_url, json=payload, headers=headers, timeout=10)
            ok = 200 <= r.status_code < 300
            IntegrationLog.objects.create(integration=integ, event="integration.test",
                                          payload=payload, response_status=r.status_code, ok=ok)
            return Response({"ok": ok, "status": r.status_code, "body": r.text[:300]})
        except Exception as e:
            IntegrationLog.objects.create(integration=integ, event="integration.test",
                                          payload=payload, response_status=0, ok=False)
            return Response({"ok": False, "status": 0, "error": str(e)[:200]})


# ------------------------------------------------------------ dashboard ---


@api_view(["GET"])
def stock_ledger(request):
    co = _active_company(request)
    warehouse = request.query_params.get("warehouse")
    item_id = request.query_params.get("item")
    q = StockLedgerEntry.objects.filter(company=co).select_related("item", "warehouse")
    if warehouse:
        q = q.filter(warehouse_id=warehouse)
    if item_id:
        q = q.filter(item_id=item_id)
    from django.db.models import Window
    q = q.annotate(balance=Window(
        expression=Sum("qty_change"),
        partition_by=[F("item_id"), F("warehouse_id")],
        order_by="id",
    ))
    return Response([
        {"id": s.id, "date": s.posting_date, "item_code": s.item.code, "item_name": s.item.name,
         "warehouse": s.warehouse.name, "qty_change": float(s.qty_change),
         "qty_after": float(s.balance if s.balance is not None else s.qty_change),
         "valuation_rate": float(s.valuation_rate),
         "voucher_type": s.voucher_type, "voucher_id": s.voucher_id}
        for s in q.order_by("-id")[:300]
    ])


@api_view(["GET"])
def dashboard(request):
    comp = _active_company(request)
    today = timezone.localdate()
    month_start = today.replace(day=1)
    inv_qs = Invoice.objects.filter(company=comp).exclude(status="cancelled")
    sales_today = inv_qs.filter(posting_date=today, status__in=["submitted", "paid", "partly_paid"])
    sales_month = inv_qs.filter(posting_date__gte=month_start, status__in=["submitted", "paid", "partly_paid"])
    receivables = GLEntry.objects.filter(company=comp, account__name="Accounts Receivable").aggregate(
        d=Sum("debit"), c=Sum("credit"))
    # last 14 days sales series
    from datetime import timedelta
    start = today - timedelta(days=13)
    by_day = inv_qs.filter(posting_date__gte=start, status__in=["submitted", "paid", "partly_paid"]).values(
        "posting_date").annotate(total=Sum("grand_total"), count=Count("id"))
    series_map = {r["posting_date"].isoformat(): r for r in by_day}
    series = []
    for i in range(14):
        d = (start + timedelta(days=i)).isoformat()
        r = series_map.get(d)
        series.append({"date": d, "total": float(r["total"]) if r else 0, "count": r["count"] if r else 0})
    top_items = (
        inv_qs.filter(status__in=["submitted", "paid", "partly_paid"], posting_date__gte=month_start)
        .values("items__item__name")
        .annotate(qty=Sum("items__qty"), amount=Sum("items__gross_amount"))
        .order_by("-amount")[:6]
    )
    low_stock = []
    for row in StockLedgerEntry.objects.filter(company=comp).values("item__id", "item__code", "item__name").annotate(qty=Sum("qty_change")):
        if row["qty"] is not None and row["qty"] < 10:
            low_stock.append(row)
    recent = InvoiceSerializer(inv_qs.order_by("-id")[:8], many=True).data
    return Response(
        {
            "company": {"id": comp.id, "name": comp.name, "abbr": comp.abbr, "currency": comp.currency},
            "kpis": {
                "sales_today": float(sales_today.aggregate(t=Sum("grand_total"))["t"] or 0),
                "invoices_today": sales_today.count(),
                "sales_month": float(sales_month.aggregate(t=Sum("grand_total"))["t"] or 0),
                "invoices_month": sales_month.count(),
                "receivables": float((receivables["d"] or 0) - (receivables["c"] or 0)),
                "customers": comp.customers.filter(is_active=True).count(),
                "items": comp.items.filter(is_active=True).count(),
                "fbr_sent": inv_qs.exclude(fbr_invoice_number="").count(),
            },
            "sales_series": series,
            "top_items": list(top_items),
            "low_stock": low_stock[:10],
            "recent_invoices": recent,
        }
    )


# -------------------------------------------------------------- reports ---


@api_view(["GET"])
def report_sales(request):
    comp = _active_company(request)
    p = request.query_params
    qs = Invoice.objects.filter(company=comp, status__in=["submitted", "paid", "partly_paid"])
    if p.get("from"):
        qs = qs.filter(posting_date__gte=p["from"])
    if p.get("to"):
        qs = qs.filter(posting_date__lte=p["to"])
    rows = qs.values("posting_date", "name", "customer__name", "kind", "fbr_invoice_number").annotate(
        net=Sum("net_total"), tax=Sum("total_tax"), total=Sum("grand_total"))
    return Response({"rows": list(rows), "totals": qs.aggregate(net=Sum("net_total"), tax=Sum("total_tax"), total=Sum("grand_total"))})


@api_view(["GET"])
def report_items(request):
    comp = _active_company(request)
    qs = Invoice.objects.filter(company=comp, status__in=["submitted", "paid", "partly_paid"])
    rows = (
        qs.values("items__item__code", "items__item__name", "items__hs_code__code")
        .annotate(qty=Sum("items__qty"), net=Sum("items__net_amount"), tax=Sum("items__total_tax"), gross=Sum("items__gross_amount"))
        .order_by("-gross")
    )
    return Response({"rows": list(rows)})


@api_view(["GET"])
def report_trial_balance(request):
    comp = _active_company(request)
    rows = []
    for acc in Account.objects.filter(company=comp, is_group=False):
        agg = acc.entries.aggregate(d=Sum("debit"), c=Sum("credit"))
        d, c = agg["d"] or 0, agg["c"] or 0
        bal = d - c
        rows.append({
            "account": str(acc), "type": acc.account_type,
            "debit": float(bal) if bal > 0 else 0.0,
            "credit": float(-bal) if bal < 0 else 0.0,
        })
    return Response({"rows": rows, "balanced": abs(sum(r["debit"] - r["credit"] for r in rows)) < 0.01})


@api_view(["GET"])
def report_pl(request):
    comp = _active_company(request)
    def total(t, sign):
        r = GLEntry.objects.filter(company=comp, account__account_type=t).aggregate(d=Sum("debit"), c=Sum("credit"))
        return float((r["c"] or 0) - (r["d"] or 0)) * sign
    income = total("income", 1)
    expenses = total("expense", -1)
    return Response({"income": income, "expenses": expenses, "net_profit": income - expenses})


# --------------------------------------------------------------- public ---


@api_view(["GET"])
@permission_classes([AllowAny])
def public_invoice(request, token):
    """Public, no-login invoice view (QR-scannable)."""
    try:
        data = loads(token, salt="inv-public")
    except BadSignature:
        return Response({"detail": "Invalid link"}, status=404)
    try:
        inv = Invoice.objects.select_related("customer", "company").get(pk=data["i"], company_id=data["c"])
    except Invoice.DoesNotExist:
        return Response({"detail": "Not found"}, status=404)
    settings = getattr(inv.company, "fbr_settings", None)
    return Response(
        {
            "invoice": {
                "name": inv.name or f"DRAFT-{inv.pk}",
                "kind": inv.get_kind_display(),
                "posting_date": inv.posting_date,
                "status": inv.status,
                "currency": inv.currency,
                "net_total": float(inv.net_total),
                "total_tax": float(inv.total_tax),
                "tax_breakdown": inv.tax_breakdown,
                "grand_total": float(inv.grand_total),
                "paid_amount": float(inv.paid_amount),
                "fbr_invoice_number": inv.fbr_invoice_number,
                "fbr_status": inv.fbr_status,
                "buyer": {"name": inv.customer.name if inv.customer else "-"},
                "seller": {
                    "name": (settings.seller_business_name if settings else None) or inv.company.business_name or inv.company.name,
                    "ntn_cnic": inv.company.ntn_cnic,
                    "province": inv.company.province,
                },
                "items": [
                    {
                        "name": r.description or r.item.name,
                        "qty": float(r.qty), "rate": float(r.rate),
                        "net": float(r.net_amount), "tax": float(r.total_tax),
                        "gross": float(r.gross_amount),
                    }
                    for r in inv.items.all()
                ],
            }
        }
    )


# -------------------------------------------------------------- export ----


@api_view(["GET"])
def export_csv(request, what):
    comp = _active_company(request)
    resp = HttpResponse(content_type="text/csv")
    resp["Content-Disposition"] = f'attachment; filename="{what}-{timezone.localdate()}.csv"'
    w = csv.writer(resp)
    if what == "invoices":
        w.writerow(["Invoice", "Date", "Customer", "Status", "Net", "Tax", "Grand Total", "Paid", "FBR No"])
        for i in Invoice.objects.filter(company=comp).exclude(status="cancelled"):
            w.writerow([i.name, i.posting_date, i.customer.name if i.customer else "", i.status, i.net_total, i.total_tax, i.grand_total, i.paid_amount, i.fbr_invoice_number])
    elif what == "items":
        w.writerow(["Code", "Name", "HS Code", "UoM", "Sale Price", "Cost", "Barcode"])
        for i in Item.objects.filter(company=comp):
            w.writerow([i.code, i.name, i.hs_code.code if i.hs_code else "", i.uom.name if i.uom else "", i.sale_price, i.cost_price, i.barcode])
    elif what == "ledger":
        w.writerow(["Date", "Account", "Debit", "Credit", "Voucher", "Party", "Remarks"])
        for e in GLEntry.objects.filter(company=comp).select_related("account").order_by("-posting_date"):
            w.writerow([e.posting_date, str(e.account), e.debit, e.credit, f"{e.voucher_type} #{e.voucher_id}", e.party, e.remarks])
    elif what == "customers":
        w.writerow(["Name", "NTN/CNIC", "Province", "Phone", "Email", "Balance"])
        for c in Customer.objects.filter(company=comp):
            w.writerow([c.name, c.tax_id, c.buyer_province.name if c.buyer_province else "", c.phone, c.email, c.opening_balance])
    elif what == "payments":
        w.writerow(["Date", "Invoice", "Customer", "Mode", "Amount", "Reference"])
        for p in Payment.objects.filter(company=comp).select_related("invoice", "invoice__customer").order_by("-posting_date"):
            w.writerow([p.posting_date, p.invoice.name if p.invoice else "", p.invoice.customer.name if p.invoice and p.invoice.customer else "", p.mode, p.amount, p.reference])
    elif what == "stock":
        w.writerow(["Item Code", "Item", "Warehouse", "Qty On Hand", "Stock Value"])
        from django.db.models import Sum as _Sum
        levels = StockLedgerEntry.objects.filter(company=comp).values("item__code", "item__name", "warehouse__name").annotate(qty=_Sum("qty_change"))
        for lv in levels:
            w.writerow([lv["item__code"], lv["item__name"], lv["warehouse__name"], lv["qty"], ""])
    else:
        return Response({"detail": "unknown export"}, status=404)
    return resp


# ------------------------------------------------------------- helpers ----


def _qr_payload(inv, origin):
    inv.ensure_public_token()
    url = f"{origin}/p/invoice/{inv.public_token}"
    img = qrcode.make(url, box_size=6, border=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return {
        "public_url": url,
        "qr_data_uri": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(),
        "fbr_invoice_number": inv.fbr_invoice_number,
    }


def _active_company(request):
    vs = TenantViewSet()
    vs.request = request
    return vs.get_active_company()


def _fire_webhooks(inv, event):
    for integ in GatewayIntegration.objects.filter(company=inv.company, enabled=True, on_invoice_submit=True, kind="webhook"):
        payload = {
            "event": event,
            "invoice": {
                "name": inv.name, "customer": inv.customer.name if inv.customer else None,
                "grand_total": float(inv.grand_total), "total_tax": float(inv.total_tax),
                "currency": inv.currency, "fbr_invoice_number": inv.fbr_invoice_number,
            },
        }
        try:
            headers = {integ.auth_header: integ.auth_value} if integ.auth_header else {}
            r = requests.post(integ.endpoint_url, json=payload, headers=headers, timeout=10)
            ok = 200 <= r.status_code < 300
            from .models import IntegrationLog
            IntegrationLog.objects.create(integration=integ, event=event, payload=payload, response_status=r.status_code, ok=ok)
        except Exception:
            from .models import IntegrationLog
            IntegrationLog.objects.create(integration=integ, event=event, payload=payload, response_status=0, ok=False)
