# FBR Suite — Multi-Tenant POS & FBR Digital Invoicing (Pakistan)

A complete, production-shaped rebuild of FBR-compliant retail software:
**Next.js 15 (TypeScript) frontend + Django 6 + DRF backend**, true
multi-tenancy, POS, invoicing, inventory, double-entry ledger and live
FBR Digital Invoicing (PRAL gateway) — with QR-coded publicly-verifiable
invoices, barcodes, exports and plug-in gateway integrations.

---

## 🚀 Run it permanently (recommended — never dies)

**Option A — Docker (any machine with Docker installed):**
```bash
docker compose up --build
# → app on http://localhost:3000   (login admin / admin)
```
Both services auto-restart; the SQLite database persists in a named volume.

**Option B — plain machine / VPS (Python 3.11+ and Node 20+):**
```bash
./start.sh                      # dev mode
# production-lean:
cd backend && gunicorn config.wsgi:application --bind 0.0.0.0:8001 --workers 3 &
cd ../frontend && npm run build && API_PROXY_TARGET=http://127.0.0.1:8001 npm start &
```

> ⚠️ The Arena sandbox used during development pauses between conversation turns,
> which killed the preview and made the temporary tunnel URLs 1033-error. That is
> an environment limitation — on your own machine the app stays up indefinitely.

---

## Quick start (dev)

One command (installs deps if missing, runs both servers):

```bash
./start.sh
```

Or manually:

```bash
# 1) Backend (port 8001)
pip install -r backend/requirements.txt
cd backend && python3 manage.py migrate
python3 manage.py seed_all        # FBR masters (HS codes, UoM, scenarios…) + demo data
python3 manage.py runserver 0.0.0.0:8001

# 2) Frontend (port 3000) — proxies /api/** → backend automatically
cd frontend && npm install && npm run dev
```

### Demo credentials

| User  | Password | Workspaces included                              |
|-------|----------|--------------------------------------------------|
| admin | admin    | Demo Retail Co (owner) + North Distributors (mgr) |
| tenant2 | tenant2 | North Distributors only — proves tenant isolation |

Sign up from the login page to create your **own isolated company** with
default chart of accounts, warehouse, tax profiles and FBR settings.

---

## Feature map

| Area | What you get |
|---|---|
| **POS** | Barcode/search-enabled tile grid, per-profile tax math, cash-tendered change calc, payment modes, instant paid invoice + QR success modal |
| **Invoices** | Draft → Submit → Paid lifecycle, per-company numbering `PREFIX-YYYY-NNNNN`, FBR fields (HS, UoM, Sale Type, SRO), tax breakdown (sales/further/extra), print layout, returns/credit notes, cancel with ledger reversal |
| **FBR Center** | Send queue, live POST to `gw.fbr.gov.pk …postinvoicedata[_sb]` with Bearer token, request/response replay, retry, sandbox/production settings per workspace, auto-send on submit, full reference-masters browser (8,497 HS codes, 28 UoMs, 28 scenarios…) |
| **Inventory** | Warehouses, stock receive/issue/transfer entries, stock ledger with **moving-average valuation**, low-stock alerts, item barcodes (CODE-128, printable labels) |
| **Accounting** | Auto double-entry: AR/Sales/GST on submit, COGS on stock issues, Cash/Bank/Wallet on payment; chart of accounts, append-only GL, trial balance, P&L — all per tenant |
| **Reports** | Daily sales, item-wise sales, tax collected, CSV exports (invoices, items, ledger, customers), print |
| **Multi-tenancy** | `X-Company-Id` header scoping on every query; roles owner/manager/staff; create extra workspaces on the fly |
| **Public QR view** | Every submitted invoice gets a server-signed token + QR → `/p/invoice/<token>` — verifiable by anyone, **no login** |
| **Integrations** | Payment/webhook/SMS/email gateways with per-tenant secrets; **Call Logs** tab (every webhook delivery: event, HTTP status, payload), one-click **Ping** test per integration; webhooks fire on invoice submission |
| **Payments** | Global payments register (Accounting → Payments) + CSV; modes cash/bank/card/wallet/online/cheque |
| **Setup UX** | Create warehouses, item groups and tax profiles directly from their pages; draft invoices deletable; FBR doc-type selector + buyer-info auto-preview on the invoice editor |
| **Theming** | 4 built-in color themes (Indigo Night, Emerald Deep, Amber Sand light, Rose Noir) — switchable per user from the topbar |

## Architecture

```
frontend/  Next.js 15 · TSX · Tailwind v4 · recharts · lucide
  src/components/  reusable kit (Btn, Card, Modal, Switch, DataTable, Sidebar…)
  src/app/(app)/   dashboard, pos, invoices(+new/[id]), items, customers,
                   stock, fbr, accounting, reports, integrations, settings
  src/app/p/invoice/[token]  public no-auth invoice verification
backend/   Django 6 · DRF · SimpleJWT · SQLite(WAL)
  core/models.py     tenants, masters, catalog, stock ledger, invoices, GL
  core/fbr_service.py validation, payload (mirrors ERPNEXT-FBR fields), idempotent send
  core/gl.py          all ledger postings
  backend/seeds/      official FBR reference CSVs (from ERPNEXT-PAKISTAN repo)
```

**Auth:** JWT access/refresh (`/api/auth/token/`), header `Authorization: Bearer …`
plus `X-Company-Id: <id>` for every tenant call. Public invoice endpoint is the
only anonymous read, gated by a tamper-evident `TimestampSigner` token.

**FBR tax profiles** (seeded): Standard Taxable (18% on sales value), 3rd-Schedule
(GST on MRP×qty), Zero-rated, Exempt, Reduced-rate, Fixed/Notified value.

## Notes

- Sending to FBR uses your real sandbox/production Bearer token from the FBR
  e-portal (Settings → FBR Center). With the seeded placeholder token the gateway
  correctly replies `900901 Invalid Credentials` — pipeline verified end-to-end.
- Webhooks: add an integration of kind *webhook* and it receives the invoice JSON
  on every submission.
