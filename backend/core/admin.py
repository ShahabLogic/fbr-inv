from django.contrib import admin
from .models import *
for m in [Company, TenantUser, Customer, Item, Invoice, InvoiceItem, Payment, Warehouse, StockEntry, Account, GLEntry, GatewayIntegration, IntegrationLog, TaxProfile]:
    admin.site.register(m)
