from django.urls import include, path, re_path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import views

router = DefaultRouter()
router.register("companies", views.CompanyViewSet, basename="company")
router.register("customers", views.CustomerViewSet, basename="customer")
router.register("item-groups", views.ItemGroupViewSet, basename="itemgroup")
router.register("items", views.ItemViewSet, basename="item")
router.register("warehouses", views.WarehouseViewSet, basename="warehouse")
router.register("tax-profiles", views.TaxProfileViewSet, basename="taxprofile")
router.register("stock-entries", views.StockEntryViewSet, basename="stockentry")
router.register("invoices", views.InvoiceViewSet, basename="invoice")
router.register("payments", views.PaymentViewSet, basename="payment")
router.register("suppliers", views.SupplierViewSet, basename="supplier")
router.register("purchases", views.PurchaseInvoiceViewSet, basename="purchase")
router.register("purchase-payments", views.PurchasePaymentViewSet, basename="purchasepayment")
router.register("pos-sessions", views.POSSessionViewSet, basename="possession")
router.register("accounts", views.AccountViewSet, basename="account")
router.register("gl-entries", views.GLEntryViewSet, basename="glentry")
router.register("integrations", views.IntegrationViewSet, basename="integration")

# FBR reference-masters full CRUD (parity with upstream 9 doctypes)
router.register("masters/hs-codes", views.HSCodeMasterVS, basename="m-hs")
router.register("masters/uoms", views.UoMMasterVS, basename="m-uom")
router.register("masters/buyer-provinces", views.BuyerProvinceMasterVS, basename="m-bp")
router.register("masters/scenarios", views.ScenarioMasterVS, basename="m-sc")
router.register("masters/sale-types", views.SaleTypeMasterVS, basename="m-st")
router.register("masters/sro-schedules", views.SROScheduleMasterVS, basename="m-sched")
router.register("masters/sro-items", views.SROItemMasterVS, basename="m-item")
router.register("masters/tax-payer-types", views.TaxPayerMasterVS, basename="m-tpt")
router.register("masters/invoice-types", views.InvoiceTypeMasterVS, basename="m-it")

_routes = [
    ("auth/token/", TokenObtainPairView.as_view()),
    ("auth/token/refresh/", TokenRefreshView.as_view()),
    ("auth/me/", views.MeView.as_view()),
    ("auth/signup/", views.signup),
    ("pos/checkout/", views.POSCheckout.as_view()),
    ("fbr/settings/", views.FBRSettingsView.as_view()),
    ("fbr/masters/", views.fbr_masters),
    ("dashboard/", views.dashboard),
    ("stock-levels/", views.stock_levels),
    ("stock-ledger/", views.stock_ledger),
    ("integration-logs/", views.integration_logs),
    ("reports/sales/", views.report_sales),
    ("reports/items/", views.report_items),
    ("reports/trial-balance/", views.report_trial_balance),
    ("reports/party-trial-balance/", views.report_party_tb),
    ("reports/pnl/", views.report_pl),
    ("public/invoice/<str:token>/", views.public_invoice),
    ("public/fbr-status/<str:number>/", views.public_invoice_fbr_status),
    ("export/<str:what>/", views.export_csv),
    ("party-ledger/", views.party_ledger),
    ("admin-panel/users/", views.admin_users),
    ("admin-panel/users/<int:uid>/", views.admin_user_detail),
    ("admin-panel/companies/", views.admin_companies),
    ("admin-panel/companies/<int:cid>/patch/", views.admin_company_patch),
    ("admin-panel/companies/<int:cid>/members/", views.admin_company_members),
]

# Every route is served WITH and WITHOUT a trailing slash: the Next.js rewrite
# proxy strips trailing slashes when forwarding to Django, so both forms must
# resolve directly to avoid POST-losing redirects.
urlpatterns = [path(p, v) for p, v in _routes] + [path(p.rstrip("/"), v) for p, v in _routes] + [
    path("", include(router.urls)),
]

# no-slash mirrors of all router routes (^invoices/$ -> ^invoices/?$)
for _p in router.urls:
    _rx = getattr(_p.pattern, "_regex", "")
    if _rx.endswith("/$"):
        urlpatterns.append(re_path(_rx[:-2] + "/?$", _p.callback, name=None))
