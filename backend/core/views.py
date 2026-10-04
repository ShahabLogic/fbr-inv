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
from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers, status, viewsets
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
    Supplier,
    PurchaseInvoice,
    PurchasePayment,
    POSSession,
    )
from .serializers import (
    AccountSerializer, CompanySerializer, CustomerSerializer,
    FBRSettingsSerializer, GLEntrySerializer, HSCodeSerializer,
    IntegrationSerializer, InvoiceSerializer, ItemGroupSerializer,
    ItemSerializer, MembershipSerializer, PaymentSerializer,
    StockEntrySerializer, TaxProfileSerializer, UserSerializer,
    WarehouseSerializer, _compute_line,
    SupplierSerializer,
    PurchaseInvoiceSerializer,
    PurchasePaymentSerializer,
    POSSessionSerializer,
    FBRSendLogSerializer,
    )
from .tenancy import TenantViewSet, require_role, require_role_simple


# --------------------------------------------------------------- auth ---


# ------------------------------------------------------- FBR master CRUD ---

def _master_viewset(model, fields, ordering):
    """Full CRUD over a global FBR reference doctype (mirrors the upstream
    app's 9 masters). Reads: any authenticated user. Writes: owner/manager."""

    _Meta = type("Meta", (), {"model": model, "fields": fields, "read_only_fields": ["id"]})

    class _S(serializers.ModelSerializer):
        Meta = _Meta

    class _V(viewsets.ModelViewSet):
        queryset = model.objects.all().order_by(*ordering)  # type: ignore[valid-type]
        serializer_class = _S

        def _check_write(self):
            co = _active_company(self.request)
            require_role_simple(self.request, co, "owner", "manager")

        def perform_create(self, serializer):
            self._check_write()
            serializer.save()

        perform_update = perform_create

        def destroy(self, request, *args, **kwargs):
            self._check_write()
            from django.db.models import ProtectedError
            try:
                return super().destroy(request, *args, **kwargs)
            except ProtectedError:
                from rest_framework.exceptions import ValidationError
                raise ValidationError(
                    "This master row is in use (items/invoices reference it) and cannot be deleted."
                )

    _V.__name__ = f"{model.__name__}MasterVS"  # type: ignore[valid-type]
    return _V


HSCodeMasterVS = _master_viewset(HSCode, ["id", "code", "detail"], ["code"])
UoMMasterVS = _master_viewset(FBRUoM, ["id", "name"], ["name"])
BuyerProvinceMasterVS = _master_viewset(BuyerProvince, ["id", "name"], ["name"])
ScenarioMasterVS = _master_viewset(ScenarioID, ["id", "scenario_id", "detail", "guidance", "sale_types"], ["scenario_id"])
SaleTypeMasterVS = _master_viewset(SaleType, ["id", "name"], ["name"])
SROScheduleMasterVS = _master_viewset(SROScheduleNo, ["id", "name"], ["name"])
SROItemMasterVS = _master_viewset(SROItemSNo, ["id", "name"], ["name"])
TaxPayerMasterVS = _master_viewset(TaxPayerType, ["id", "name"], ["name"])
InvoiceTypeMasterVS = _master_viewset(FBRInvoiceType, ["id", "name"], ["name"])


class MeView(APIView):
    def get(self, request):
        u = request.user
        memberships = TenantUser.objects.filter(user=u).select_related("company")
        return Response(
            {
                "user": UserSerializer(u).data,
                "companies": (
                    [
                        {
                            "id": co.id, "name": co.name, "abbr": co.abbr, "currency": co.currency,
                            "logo_text": co.logo_text, "business_name": co.business_name,
                            "ntn_cnic": co.ntn_cnic, "address": co.address, "phone": co.phone,
                            "bank_details": co.bank_details, "letterhead_text": co.letterhead_text,
                            "plain_invoice_default": co.plain_invoice_default,
                            "role": ("owner" if memberships.filter(company=co).exists() or u.is_superuser else "staff"),
                            "is_default": any(m.company_id == co.id and m.is_default for m in memberships),
                        }
                        for co in Company.objects.order_by("id")
                    ]
                    if u.is_superuser else
                    [
                        {
                            "id": m.company.id, "name": m.company.name, "abbr": m.company.abbr,
                            "currency": m.company.currency, "logo_text": m.company.logo_text,
                            "business_name": m.company.business_name, "ntn_cnic": m.company.ntn_cnic,
                            "address": m.company.address, "phone": m.company.phone,
                            "bank_details": m.company.bank_details, "letterhead_text": m.company.letterhead_text,
                            "plain_invoice_default": m.company.plain_invoice_default,
                            "role": m.role, "is_default": m.is_default,
                        }
                        for m in memberships
                    ]
                ),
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
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    return Response({
        "ok": True, "user": username, "company": company.name,
        "access": str(refresh.access_token), "refresh": str(refresh),
    }, status=201)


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

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("entry_type"):
            qs = qs.filter(entry_type=p["entry_type"])
        if p.get("search"):
            qs = qs.filter(remarks__icontains=p["search"]) | qs.filter(items__item__name__icontains=p["search"])
        return _apply_doc_filters(qs, p).distinct()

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
        if p.get("customer"):
            qs = qs.filter(customer_id=p["customer"])
        qs = _apply_doc_filters(qs, p)
        return _apply_due_filter(qs, p)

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
        # upstream enforce_return_invoice_type: returns must reference a source
        if inv.kind == "return" and not inv.ref_invoice_id:
            return Response(
                {"detail": "Credit Note / Return invoice requires a source invoice "
                           "(ref_invoice) — FBR needs it as invoiceRefNo."}, status=400)
        # upstream validate_fbr_tax_profile_before_submission gate
        try:
            fbr_settings = inv.company.fbr_settings
        except Exception:
            fbr_settings = None
        if fbr_settings and fbr_settings.validate_before_submit:
            unresolved = []
            for row in inv.items.select_related("item", "item__tax_profile"):
                if not (row.item.tax_profile_id or fbr_settings.default_tax_profile_id):
                    unresolved.append(row.item.code)
            if unresolved:
                return Response(
                    {"detail": "FBR validation before submit: no tax profile resolved for line(s): "
                               + ", ".join(unresolved)
                               + ". Set a profile on the item(s) or a Default FBR Tax Profile in FBR Settings."},
                    status=400)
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
        if inv.tax_mode == "plain":
            return Response({"ok": False, "error": "Plain invoice (no sales tax) is not an FBR document — send is disabled."}, status=400)
        try:
            ok, data = fbr_service.send_invoice_to_fbr(inv)
        except fbr_service.FBRValidationError as e:
            return Response({"ok": False, "error": str(e)}, status=400)
        body = InvoiceSerializer(inv, context=self.get_serializer_context()).data
        return Response({"ok": ok, "fbr": data, "invoice": body})

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def update_fbr_fields(self, request, pk=None):
        """Correct-FBR-fields dialog: update buyer/tax-classification fields on a sent-able invoice, then optional resend."""
        inv = self.get_object()
        if inv.fbr_invoice_number:
            return Response({"detail": "Already accepted by FBR — issue a Credit Note instead."}, status=400)
        if inv.status == "cancelled":
            return Response({"detail": "Cancelled invoice cannot be corrected."}, status=400)
        allowed = ["buyer_ntn_cnic", "tax_payer_type_id", "buyer_province_id", "scenario_id", "invoice_type_fbr_id"]
        changed = []
        for f in allowed:
            if f in request.data:
                setattr(inv, f, request.data[f])
                changed.append(f)
        if changed:
            inv.save(update_fields=[f.replace("_id", "_id") for f in changed] + ["fbr_error"])
        if request.data.get("send"):
            try:
                ok, data = fbr_service.send_invoice_to_fbr(inv)
            except fbr_service.FBRValidationError as e:
                return Response({"ok": False, "error": str(e)}, status=400)
            return Response({"ok": ok, "fbr": data, "invoice": InvoiceSerializer(inv, context=self.get_serializer_context()).data})
        return Response({"ok": True, "changed": changed})

    @action(detail=True, methods=["post"])
    def clear_fbr_error(self, request, pk=None):
        inv = self.get_object()
        inv.fbr_error = ""
        inv.save(update_fields=["fbr_error"])
        return Response({"ok": True, "detail": "FBR error cleared"})

    @action(detail=True, methods=["post"])
    def sandbox_test_send(self, request, pk=None):
        """Force a sandbox-gateway test send (regardless of integration_type), logged with a SANDBOX marker."""
        inv = self.get_object()
        try:
            ok, data = fbr_service.send_invoice_to_fbr(inv, force_sandbox=True)
        except fbr_service.FBRValidationError as e:
            return Response({"ok": False, "error": str(e)}, status=400)
        from .models import FBRSendLog
        last = FBRSendLog.objects.filter(invoice=inv).order_by("-at").first()
        if last and not last.message.startswith("SANDBOX TEST — "):
            last.message = "SANDBOX TEST — " + (last.message or "")
            last.save(update_fields=["message"])
        body = InvoiceSerializer(inv, context=self.get_serializer_context()).data
        return Response({"ok": ok, "fbr": data, "invoice": body})

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def clone(self, request, pk=None):
        src = self.get_object()
        dup = Invoice(
            company=src.company, customer=src.customer, kind=src.kind,
            posting_date=src.posting_date, due_date=src.due_date, currency=src.currency,
            buyer_ntn_cnic=src.buyer_ntn_cnic, buyer_province=src.buyer_province,
            seller_ntn_cnic=src.seller_ntn_cnic, invoice_type_fbr=src.invoice_type_fbr,
            tax_payer_type=src.tax_payer_type, scenario=src.scenario,
            is_pos=False, session=None, discount_amount=src.discount_amount,
            remarks=(src.remarks or "") + f" (cloned from {src.name or ('draft #' + str(src.id))})",
            created_by=request.user, status="draft", name="",
        )
        dup.save()
        for l in src.items.all():
            l.pk = None
            l.id = None
            l.invoice = dup
            l.save()
        from .serializers import _recalc
        _recalc(dup)
        dup.refresh_from_db()
        body = InvoiceSerializer(dup, context=self.get_serializer_context()).data
        return Response({"ok": True, "id": dup.id, "invoice": body})

    @action(detail=True, methods=["get"])
    def barcode(self, request, pk=None):
        """CODE-128 of the invoice number (upstream FBR print parity)."""
        inv = self.get_object()
        import barcode as _b
        from barcode.writer import ImageWriter
        value = inv.name or str(inv.id)
        code = _b.get("code128", value, writer=ImageWriter())
        buf = io.BytesIO()
        code.write(buf, {"module_height": 12.0, "font_size": 6, "quiet_zone": 3.0})
        return Response({
            "value": value,
            "data_uri": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(),
        })

    @action(detail=True, methods=["get"])
    def fbr_logs(self, request, pk=None):
        inv = self.get_object()
        return Response(FBRSendLogSerializer(inv.fbr_send_logs.all(), many=True).data)

    @action(detail=True, methods=["get"])
    def qr(self, request, pk=None):
        inv = self.get_object()
        origin = request.headers.get("X-Frontend-Origin") or request.build_absolute_uri("/").rstrip("/")
        return Response(_qr_payload(inv, origin))


class PaymentViewSet(TenantViewSet):
    serializer_class = PaymentSerializer
    queryset = Payment.objects.select_related("invoice__customer")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("invoice"):
            qs = qs.filter(invoice_id=p["invoice"])
        if p.get("mode"):
            qs = qs.filter(mode=p["mode"])
        if p.get("customer"):
            qs = qs.filter(invoice__customer_id=p["customer"])
        return _apply_doc_filters(qs, p)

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
        session = POSSession.objects.filter(company=company, status="open").order_by("-opened_at").first()
        if not session:
            return Response({"detail": "No open POS session. Open a session (count your drawer) before making sales."}, status=400)
        customer = Customer.objects.filter(company=company, id=data.get("customer")).first()
        if not customer and data.get("customer_name"):
            customer = Customer.objects.create(company=company, name=data["customer_name"])
        if not customer:
            customer, _ = Customer.objects.get_or_create(company=company, name="Walk-in Customer")
        inv = Invoice(
            company=company, customer=customer, is_pos=True, session=session,
            posting_date=timezone.localdate(), due_date=timezone.localdate(),
            created_by=request.user,
            tax_mode=data.get("tax_mode") or ("plain" if company.plain_invoice_default else "standard"),
        )
        inv.save()
        from .serializers import InvoiceItemSerializer
        from .models import InvoiceItem, Item
        ov_keys = ("sales_tax_rate", "further_tax_rate", "extra_tax_rate", "fed_rate",
                   "custom_tax_label", "custom_tax_rate")
        for row in data.get("items", []):
            item = Item.objects.get(company=company, pk=row["item"])
            line = InvoiceItem(
                invoice=inv, item=item, qty=row.get("qty", 1),
                rate=row.get("rate", item.sale_price), retail_price=item.retail_price or 0,
            )
            ov = {k: row[k] for k in ov_keys if row.get(k) not in (None, "")}
            if ov.get("custom_tax_rate") and not ov.get("custom_tax_label"):
                ov["custom_tax_label"] = "Custom Tax"
            _compute_line(line, overrides=ov)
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
        return list(ScenarioID.objects.values("id", "scenario_id", "detail", "guidance", "sale_types"))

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
        if p.get("party"):
            qs = qs.filter(party__icontains=p["party"])
        qs = _apply_doc_filters(qs, p)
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
    p = request.query_params
    warehouse = p.get("warehouse")
    item_id = p.get("item")
    q = StockLedgerEntry.objects.filter(company=co).select_related("item", "warehouse")
    if warehouse:
        q = q.filter(warehouse_id=warehouse)
    if item_id:
        q = q.filter(item_id=item_id)
    if p.get("voucher_type"):
        q = q.filter(voucher_type__icontains=p["voucher_type"])
    q = _apply_doc_filters(q, p)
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
    qs = _apply_due_filter(qs, p)
    rows = qs.values("posting_date", "name", "customer__name", "kind", "fbr_invoice_number").annotate(
        net=Sum("net_total"), tax=Sum("total_tax"), total=Sum("grand_total"))
    return Response({"rows": list(rows), "totals": qs.aggregate(net=Sum("net_total"), tax=Sum("total_tax"), total=Sum("grand_total"))})


@api_view(["GET"])
def report_items(request):
    comp = _active_company(request)
    p = request.query_params
    qs = Invoice.objects.filter(company=comp, status__in=["submitted", "paid", "partly_paid"])
    if p.get("pos") in ("0", "1"):
        qs = qs.filter(is_pos=p["pos"] == "1")
    rows = (
        qs.values("items__item__code", "items__item__name", "items__hs_code__code")
        .annotate(qty=Sum("items__qty"), net=Sum("items__net_amount"), tax=Sum("items__total_tax"), gross=Sum("items__gross_amount"))
        .order_by("-gross")
    )
    return Response({"rows": list(rows)})


@api_view(["GET"])
def report_trial_balance(request):
    """Account-wise Trial Balance (Account Details TB). Optional from/to date filters."""
    comp = _active_company(request)
    p = request.query_params
    rows = []
    total_d = total_c = 0.0
    for acc in Account.objects.filter(company=comp, is_group=False):
        entries = acc.entries.all()
        if p.get("from"):
            entries = entries.filter(posting_date__gte=p["from"])
        if p.get("to"):
            entries = entries.filter(posting_date__lte=p["to"])
        agg = entries.aggregate(d=Sum("debit"), c=Sum("credit"))
        d, c = agg["d"] or 0, agg["c"] or 0
        bal = float(d - c)
        dr = bal if bal > 0 else 0.0
        cr = -bal if bal < 0 else 0.0
        if not dr and not cr:
            continue
        rows.append({
            "account": acc.name, "code": acc.code, "type": acc.account_type,
            "debit": round(dr, 2), "credit": round(cr, 2),
        })
        total_d += dr
        total_c += cr
    return Response({
        "rows": rows,
        "totals": {"debit": round(total_d, 2), "credit": round(total_c, 2)},
        "balanced": abs(total_d - total_c) < 0.01,
    })


@api_view(["GET"])
def report_party_tb(request):
    """Customer & Supplier Trial Balance — party-wise receivable/payable from GL."""
    comp = _active_company(request)
    p = request.query_params
    qs = GLEntry.objects.filter(
        company=comp,
        account__name__in=["Accounts Receivable", "Accounts Payable"],
    ).exclude(party="")
    if p.get("from"):
        qs = qs.filter(posting_date__gte=p["from"])
    if p.get("to"):
        qs = qs.filter(posting_date__lte=p["to"])
    agg = {}
    for r in qs.values("party", "account__name").annotate(d=Sum("debit"), c=Sum("credit")):
        slot = agg.setdefault(r["party"], {"receivable": 0.0, "payable": 0.0, "dr": 0.0, "cr": 0.0})
        d, c = float(r["d"] or 0), float(r["c"] or 0)
        slot["dr"] += d
        slot["cr"] += c
        if r["account__name"] == "Accounts Receivable":
            slot["receivable"] += d - c
        else:
            slot["payable"] += c - d
    cust = set(Customer.objects.filter(company=comp).values_list("name", flat=True))
    sup = set(Supplier.objects.filter(company=comp).values_list("name", flat=True))
    rows = []
    for party, v in sorted(agg.items()):
        receivable = round(v["receivable"], 2)
        payable = round(v["payable"], 2)
        if abs(receivable) < 0.005 and abs(payable) < 0.005:
            continue
        ptype = "customer" if party in cust else ("supplier" if party in sup else
                  ("customer" if receivable >= payable else "supplier"))
        rows.append({
            "party": party, "party_type": ptype,
            "receivable": max(receivable, 0.0), "payable": max(payable, 0.0),
            "net": round(receivable - payable, 2),
        })
    return Response({
        "rows": rows,
        "totals": {
            "receivable": round(sum(r["receivable"] for r in rows), 2),
            "payable": round(sum(r["payable"] for r in rows), 2),
        },
    })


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
def public_invoice_fbr_status(request, number):
    """Bare status-only lookup by FBR invoice number (upstream parity: public verify with just the FBR #).
    Intentionally leaks nothing but validity + date — no amounts, no buyer data."""
    inv = Invoice.objects.filter(fbr_invoice_number=number).select_related("company").first()
    if not inv:
        return Response({"found": False, "status": "Not registered on FBR through this installation", "invoice_number": number})
    return Response({
        "found": True,
        "status": "Valid — registered on FBR Digital Invoicing",
        "invoice_number": inv.fbr_invoice_number,
        "dated": (inv.fbr_sent_at or inv.created_at).date().isoformat(),
        "seller": inv.company.name,
        "our_ref": inv.name,
    })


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
        w.writerow(["Invoice", "Date", "Due", "Customer", "Kind", "Tax Mode", "Status", "Net", "Tax", "Grand Total", "Paid", "Outstanding", "FBR No"])
        qs = Invoice.objects.filter(company=comp).exclude(status="cancelled")
        p = request.query_params
        if p.get("ids"):
            qs = qs.filter(pk__in=[int(x) for x in str(p["ids"]).split(",") if x.strip().isdigit()])
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("customer"):
            qs = qs.filter(customer_id=p["customer"])
        qs = _apply_due_filter(_apply_doc_filters(qs, p), p)
        for i in qs.order_by("-posting_date", "-id"):
            w.writerow([i.name, i.posting_date, i.due_date, i.customer.name if i.customer else "", i.kind,
                        i.tax_mode, i.status, i.net_total, i.total_tax, i.grand_total, i.paid_amount,
                        i.grand_total - (i.paid_amount or 0), i.fbr_invoice_number])
    elif what == "suppliers":
        w.writerow(["Supplier", "Contact", "Phone", "Email", "NTN", "AP Balance", "Active"])
        for s in Supplier.objects.filter(company=comp):
            w.writerow([s.name, s.contact_person, s.phone, s.email, s.ntn, s.opening_balance, "Yes" if s.is_active else "No"])
    elif what == "purchases":
        w.writerow(["Purchase", "Date", "Supplier", "Bill No", "Status", "Net", "Tax", "Grand Total", "Paid"])
        for i in PurchaseInvoice.objects.filter(company=comp).exclude(status="cancelled"):
            w.writerow([i.name, i.posting_date, i.supplier.name, i.supplier_invoice_no, i.status, i.net_total, i.tax_amount, i.grand_total, i.paid_amount])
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


def _apply_doc_filters(qs, p, date_field="posting_date"):
    """Comprehensive date filters shared by list endpoints:
    period=today|week|month|quarter|year · date=YYYY-MM-DD · month=YYYY-MM ·
    year=YYYY · from=&to= (legacy date_from/date_to also honoured)."""
    from datetime import timedelta
    today = timezone.localdate()
    start = end = None
    period = (p.get("period") or "").lower()
    if period == "today":
        start = end = today
    elif period == "week":
        start, end = today - timedelta(days=6), today
    elif period == "month":
        start, end = today.replace(day=1), today
    elif period == "quarter":
        qm = ((today.month - 1) // 3) * 3 + 1
        start, end = today.replace(month=qm, day=1), today
    elif period == "year":
        start, end = today.replace(month=1, day=1), today
    if p.get("date"):
        qs = qs.filter(**{date_field: p["date"]})
    if p.get("month") and "-" in p["month"]:
        y, m = p["month"].split("-")[:2]
        qs = qs.filter(**{f"{date_field}__year": int(y), f"{date_field}__month": int(m)})
    if p.get("year"):
        qs = qs.filter(**{f"{date_field}__year": int(p["year"])})
    if start:
        qs = qs.filter(**{f"{date_field}__gte": start, f"{date_field}__lte": end})
    if p.get("from"):
        qs = qs.filter(**{f"{date_field}__gte": p["from"]})
    if p.get("to"):
        qs = qs.filter(**{f"{date_field}__lte": p["to"]})
    return qs


def _apply_due_filter(qs, p):
    """due=pending|paid|overdue — outstanding = grand_total - paid_amount."""
    due = (p.get("due") or "").lower()
    if due not in ("pending", "paid", "overdue"):
        return qs
    qs = qs.annotate(_out=F("grand_total") - F("paid_amount"))
    if due == "paid":
        return qs.filter(_out__lte=0, status__in=["submitted", "partly_paid", "paid"])
    if due == "overdue":
        return qs.filter(_out__gt=0, due_date__lt=timezone.localdate(), status__in=["submitted", "partly_paid", "paid"])
    return qs.filter(_out__gt=0, status__in=["submitted", "partly_paid"])


@api_view(["GET"])
def party_ledger(request):
    """Receivable/payable running ledger for one customer or supplier.
    ?party=customer:<id>|supplier:<id> & period/date/month/year/from/to & due=pending|paid|overdue."""
    comp = _active_company(request)
    p = request.query_params
    kind, _, pid = (p.get("party") or "").partition(":")
    rows = []
    opening = Decimal("0")
    if kind == "customer":
        party = get_object_or_404(Customer, pk=pid, company=comp)
        opening += Decimal(party.opening_balance or 0)
        if opening:
            rows.append({"date": party.created_at.date().isoformat(), "type": "Opening", "ref": "OB",
                         "debit": float(opening), "credit": 0.0, "doc_id": None, "doc_url": None,
                         "due": None, "status": None, "outstanding": None})
        invs = Invoice.objects.filter(company=comp, customer=party).exclude(status__in=["draft", "cancelled"])
        invs = _apply_due_filter(_apply_doc_filters(invs, p), p)
        for inv in invs:
            amt = float(inv.grand_total or 0)
            if inv.kind == "return":
                rows.append({"date": inv.posting_date.isoformat(), "type": "Credit Note", "ref": inv.name, "debit": 0.0,
                             "credit": amt, "doc_id": inv.id, "doc_url": f"/invoices/{inv.id}",
                             "due": inv.due_date.isoformat() if inv.due_date else None, "status": inv.status,
                             "outstanding": float(inv.grand_total or 0) - float(inv.paid_amount or 0)})
            else:
                rows.append({"date": inv.posting_date.isoformat(), "type": "Invoice", "ref": inv.name, "debit": amt,
                             "credit": 0.0, "doc_id": inv.id, "doc_url": f"/invoices/{inv.id}",
                             "due": inv.due_date.isoformat() if inv.due_date else None, "status": inv.status,
                             "outstanding": float(inv.grand_total or 0) - float(inv.paid_amount or 0)})
        pays = Payment.objects.filter(company=comp, invoice__customer=party)
        pays = _apply_doc_filters(pays, p)
        for pay in pays:
            rows.append({"date": pay.posting_date.isoformat(), "type": "Payment", "ref": f"{pay.mode} — {pay.invoice.name}",
                         "debit": 0.0, "credit": float(pay.amount or 0), "doc_id": pay.invoice_id,
                         "doc_url": f"/invoices/{pay.invoice_id}", "due": None, "status": None, "outstanding": None})
        title = party.name
    elif kind == "supplier":
        party = get_object_or_404(Supplier, pk=pid, company=comp)
        opening += Decimal(party.opening_balance or 0)
        if opening:
            rows.append({"date": party.created_at.date().isoformat(), "type": "Opening", "ref": "OB",
                         "debit": 0.0, "credit": float(opening), "doc_id": None, "doc_url": None,
                         "due": None, "status": None, "outstanding": None})
        purs = PurchaseInvoice.objects.filter(company=comp, supplier=party).exclude(status__in=["draft", "cancelled"])
        purs = _apply_due_filter(_apply_doc_filters(purs, p), p)
        for pur in purs:
            rows.append({"date": pur.posting_date.isoformat(), "type": "Purchase", "ref": f"{pur.name} ({pur.supplier_invoice_no or '-'})",
                         "debit": 0.0, "credit": float(pur.grand_total or 0), "doc_id": pur.id,
                         "doc_url": f"/purchases/{pur.id}", "due": pur.due_date.isoformat() if pur.due_date else None,
                         "status": pur.status, "outstanding": float(pur.grand_total or 0) - float(pur.paid_amount or 0)})
        pays = PurchasePayment.objects.filter(company=comp, purchase__supplier=party)
        pays = _apply_doc_filters(pays, p)
        for pay in pays:
            rows.append({"date": pay.posting_date.isoformat(), "type": "Payment", "ref": f"{pay.mode} — {pay.purchase.name}",
                         "debit": float(pay.amount or 0), "credit": 0.0, "doc_id": pay.purchase_id,
                         "doc_url": f"/purchases/{pay.purchase_id}", "due": None, "status": None, "outstanding": None})
        title = party.name
    else:
        return Response({"detail": "party must be customer:<id> or supplier:<id>"}, status=400)
    rows.sort(key=lambda r: (r["date"], r["ref"]))
    bal = 0.0
    for r in rows:
        bal += r["debit"] - r["credit"]
        r["balance"] = round(bal, 2)
    opening_row = next((r for r in rows if r["type"] == "Opening"), None)
    txrows = [r for r in rows if r["type"] != "Opening"]
    outstanding = [r for r in txrows if r.get("outstanding")]
    return Response({
        "party": {"kind": kind, "id": party.id, "name": title},
        "opening": {
            "date": opening_row["date"] if opening_row else (p.get("from") or p.get("date") or "—"),
            "ref": "Opening Balance / OB",
            "balance": float(opening),
        },
        "period": {
            "from": p.get("from") or p.get("date") or p.get("period") or "beginning",
            "to": p.get("to") or "today",
        },
        "rows": txrows,
        "total_debit": round(sum(r["debit"] for r in txrows), 2),
        "total_credit": round(sum(r["credit"] for r in txrows), 2),
        "closing_balance": round(bal, 2),
        "receivables": round(sum(r["outstanding"] for r in outstanding), 2),
    })


class IsSuperUser(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


@api_view(["GET", "POST"])
@permission_classes([IsSuperUser])
def admin_users(request):
    """Superuser hosting admin: list every user across tenants (aggregate only),
    or create a user (optionally assign to a workspace)."""
    if request.method == "GET":
        out = []
        for u in User.objects.order_by("id").prefetch_related("memberships__company"):
            out.append({
                "id": u.id, "username": u.username, "email": u.email,
                "is_active": u.is_active, "is_superuser": u.is_superuser,
                "last_login": u.last_login.isoformat() if u.last_login else None,
                "companies": [{"id": m.company_id, "name": m.company.name, "role": m.role,
                               "is_default": m.is_default} for m in u.memberships.all()],
            })
        return Response({"users": out})
    data = request.data
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    if not username or not password:
        return Response({"detail": "username and password are required"}, status=400)
    if User.objects.filter(username=username).exists():
        return Response({"detail": "Username already exists"}, status=400)
    with transaction.atomic():
        u = User.objects.create_user(username=username, password=password, email=data.get("email") or "")
        u.is_superuser = bool(data.get("is_superuser", False)) and request.user.is_superuser
        u.is_active = data.get("is_active", True)
        u.save()
        if data.get("company_id"):
            comp = get_object_or_404(Company, pk=data["company_id"])
            TenantUser.objects.update_or_create(user=u, company=comp,
                                                defaults={"role": data.get("role", "staff")})
    return Response({"ok": True, "id": u.id, "username": u.username}, status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsSuperUser])
def admin_user_detail(request, uid):
    u = get_object_or_404(User, pk=uid)
    if request.method == "DELETE":
        if u.pk == request.user.pk:
            return Response({"detail": "Cannot delete yourself"}, status=400)
        u.delete()
        return Response({"ok": True})
    data = request.data
    if "password" in data and data["password"]:
        u.set_password(data["password"])
    if "email" in data:
        u.email = data["email"]
    if "is_active" in data:
        u.is_active = bool(data["is_active"])
    if "is_superuser" in data:
        u.is_superuser = bool(data["is_superuser"])
    u.save()
    return Response({"ok": True, "id": u.id, "username": u.username,
                     "is_active": u.is_active, "is_superuser": u.is_superuser})


@api_view(["GET"])
@permission_classes([IsSuperUser])
def admin_companies(request):
    """Every workspace with aggregate stats only — no tenant row data (no leaks)."""
    out = []
    for c in Company.objects.order_by("id"):
        members = TenantUser.objects.filter(company=c).select_related("user")
        out.append({
            "id": c.id, "name": c.name, "abbr": c.abbr, "created_at": c.created_at.isoformat(),
            "plain_invoice_default": c.plain_invoice_default,
            "users": [{"username": m.user.username, "role": m.role, "is_default": m.is_default} for m in members],
            "counts": {
                "invoices": Invoice.objects.filter(company=c).count(),
                "customers": Customer.objects.filter(company=c).count(),
                "suppliers": Supplier.objects.filter(company=c).count(),
                "items": Item.objects.filter(company=c).count(),
                "purchases": PurchaseInvoice.objects.filter(company=c).count(),
                "revenue": float(Invoice.objects.filter(company=c, status__in=["submitted", "paid", "partly_paid"]).aggregate(t=Sum("grand_total"))["t"] or 0),
            },
        })
    return Response({"companies": out})


@api_view(["POST", "DELETE"])
@permission_classes([IsSuperUser])
def admin_company_members(request, cid):
    c = get_object_or_404(Company, pk=cid)
    username = ((request.data.get("username") or "") or (request.query_params.get("username") or "")).strip()
    user = get_object_or_404(User, username=username)
    if request.method == "DELETE":
        TenantUser.objects.filter(user=user, company=c).delete()
        return Response({"ok": True})
    m, _ = TenantUser.objects.update_or_create(user=user, company=c,
                                               defaults={"role": request.data.get("role", "staff"),
                                                         "is_default": bool(request.data.get("is_default", False))})
    return Response({"ok": True, "role": m.role}, status=201)


@api_view(["PATCH"])
@permission_classes([IsSuperUser])
def admin_company_patch(request, cid):
    c = get_object_or_404(Company, pk=cid)
    for k in ("plain_invoice_default", "invoice_prefix", "logo_text"):
        if k in request.data:
            setattr(c, k, request.data[k])
    c.save()
    return Response({"ok": True, "plain_invoice_default": c.plain_invoice_default})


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


# ---------------------------------------------------------- purchasing ---


class SupplierViewSet(TenantViewSet):
    serializer_class = SupplierSerializer
    queryset = Supplier.objects.all()

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("search"):
            qs = qs.filter(name__icontains=p["search"]) | qs.filter(phone__icontains=p["search"])
        if p.get("active") in ("0", "1"):
            qs = qs.filter(is_active=p["active"] == "1")
        return qs


class PurchaseInvoiceViewSet(TenantViewSet):
    serializer_class = PurchaseInvoiceSerializer
    queryset = PurchaseInvoice.objects.select_related("supplier", "warehouse").prefetch_related("items__item")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("supplier"):
            qs = qs.filter(supplier_id=p["supplier"])
        if p.get("search"):
            qs = qs.filter(name__icontains=p["search"]) | qs.filter(supplier__name__icontains=p["search"]) | qs.filter(supplier_invoice_no__icontains=p["search"])
        if p.get("date_from"):
            qs = qs.filter(posting_date__gte=p["date_from"])
        if p.get("date_to"):
            qs = qs.filter(posting_date__lte=p["date_to"])
        qs = _apply_doc_filters(qs, p)
        return _apply_due_filter(qs, p)

    def perform_create(self, serializer):
        company = self.get_active_company()
        kwargs = {"company": company, "created_by": self.request.user}
        if not self.request.data.get("warehouse"):
            kwargs["warehouse"] = company.warehouses.first()
        serializer.save(**kwargs)

    def destroy(self, request, *args, **kwargs):
        pur = self.get_object()
        if pur.status != "draft":
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Only draft purchase invoices can be deleted.")
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def submit(self, request, pk=None):
        pur = PurchaseInvoice.objects.select_for_update().get(pk=self.get_object().pk)
        if pur.status != "draft":
            return Response({"detail": "Purchase invoice is not in draft state"}, status=400)
        if not pur.items.exists():
            return Response({"detail": "Purchase invoice has no items"}, status=400)
        pur.allocate_name()
        pur.status = "submitted"
        pur.submitted_at = timezone.now()
        pur.save()
        gl.post_purchase_gl(pur)
        return Response(self.get_serializer(pur).data)

    @action(detail=True, methods=["get"])
    def print_data(self, request, pk=None):
        pur = self.get_object()
        return Response(self.get_serializer(pur).data)


class PurchasePaymentViewSet(TenantViewSet):
    serializer_class = PurchasePaymentSerializer
    queryset = PurchasePayment.objects.select_related("purchase__supplier")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("purchase"):
            qs = qs.filter(purchase_id=p["purchase"])
        if p.get("supplier"):
            qs = qs.filter(purchase__supplier_id=p["supplier"])
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        company = self.get_active_company()
        pay = serializer.save(company=company, created_by=self.request.user)
        if pay.purchase.company_id != company.id:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Purchase invoice does not belong to active company")
        if pay.purchase.status in ("draft", "cancelled"):
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Cannot pay for draft/cancelled purchase invoice")
        gl.post_purchase_payment_gl(pay)


# ---------------------------------------------------- wave-1 remainder ---


class POSSessionViewSet(TenantViewSet):
    """POS opening/closing entries (upstream POS Closing Entry parity)."""
    serializer_class = POSSessionSerializer
    queryset = POSSession.objects.select_related("user").prefetch_related("invoices")

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        return qs

    def perform_create(self, serializer):
        company = self.get_active_company()
        if POSSession.objects.filter(company=company, status="open").exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError("A POS session is already open for this company. Close it before opening a new one.")
        serializer.save(company=company, user=self.request.user)

    @action(detail=False, methods=["get"])
    def current(self, request):
        company = self.get_active_company()
        s = POSSession.objects.filter(company=company, status="open").order_by("-opened_at").first()
        if not s:
            return Response(None)
        return Response(self.get_serializer(s).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def close(self, request, pk=None):
        s = POSSession.objects.select_for_update().get(pk=self.get_object().pk)
        if s.status != "open":
            return Response({"detail": "Session is already closed"}, status=400)
        s.counted_cash = request.data.get("counted_cash") or 0
        s.closing_note = request.data.get("closing_note", "")
        s.status = "closed"
        s.closed_at = timezone.now()
        s.save()
        return Response(self.get_serializer(s).data)
