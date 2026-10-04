"""Tenant scoping helpers.

Every business viewset derives from TenantViewSet. The active company comes
from the `X-Company-Id` header (falling back to the user's default/first
membership). Querysets are ALWAYS filtered, so cross-tenant reads are
impossible by construction; writes force `company=<active>`.
"""

from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied

from .models import Company, TenantUser


class TenantViewSet(viewsets.ModelViewSet):
    # viewsets set this to the model's company FK field name ("company")
    company_field = "company"

    def get_queryset(self):
        qs = super().get_queryset()
        active = self.get_active_company(required=False)
        field = self.company_field
        if active:
            return qs.filter(**{field: active})
        return qs.filter(**{f"{field}__members__user": self.request.user}).distinct()

    def get_active_company(self, required=True):
        if not self.request.user.is_authenticated:
            if required:
                raise PermissionDenied("Authentication required")
            return None
        if getattr(self, "_active_company", None):
            return self._active_company
        cid = self.request.headers.get("X-Company-Id") or self.request.query_params.get("company")
        qs = TenantUser.objects.filter(user=self.request.user).select_related("company")
        membership = None
        if cid:
            membership = qs.filter(company_id=cid).first()
            if membership is None and self.request.user.is_superuser:
                # hosting-admin "switch workspace": superuser may scope into any company
                comp = Company.objects.filter(pk=cid).first()
                if comp:
                    m = TenantUser(company=comp, user=self.request.user, role="owner", is_default=False)
                    m.pk = None  # in-memory only — no membership row written
                    self._active_company, self._active_membership = comp, m
                    return self._active_company
            if membership is None and required:
                raise PermissionDenied("You are not a member of this company")
        if membership is None:
            membership = qs.filter(is_default=True).first() or qs.first()
        if membership is None:
            if required:
                raise PermissionDenied("No company membership")
            return None
        self._active_company = membership.company
        self._active_membership = membership
        return self._active_company

    @property
    def active_membership(self):
        self.get_active_company()
        return self._active_membership

    def perform_create(self, serializer):
        company = self.get_active_company()
        kwargs = {self.company_field: company}
        if hasattr(serializer.Meta.model, "created_by"):
            kwargs["created_by"] = self.request.user
        serializer.save(**kwargs)

    def perform_update(self, serializer):
        # company field is immutable after create
        serializer.save()


def require_role(tenant_viewset, *roles):
    m = tenant_viewset.active_membership
    if not m or m.role not in roles:
        raise PermissionDenied(f"Requires role: {'/'.join(roles)}")


def require_role_simple(request, company, *roles):
    """Role check given a request + company directly (not a viewset)."""
    m = TenantUser.objects.filter(user=request.user, company=company).first()
    if not m:
        raise PermissionDenied("Not a member of this workspace")
    if m.role not in roles:
        raise PermissionDenied(f"Requires role: {'/'.join(roles)}")
    return m


def sign_public_token(company_id: int, invoice_id: int) -> str:
    from django.core.signing import dumps

    return dumps({"c": company_id, "i": invoice_id}, salt="inv-public")[:100]
