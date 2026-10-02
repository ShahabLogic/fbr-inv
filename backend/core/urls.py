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
router.register("accounts", views.AccountViewSet, basename="account")
router.register("gl-entries", views.GLEntryViewSet, basename="glentry")
router.register("integrations", views.IntegrationViewSet, basename="integration")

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
    ("reports/pnl/", views.report_pl),
    ("public/invoice/<str:token>/", views.public_invoice),
    ("export/<str:what>/", views.export_csv),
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
