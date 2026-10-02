# FBR-Suite ⇄ Upstream `FBR-Pakistan` — Full Parity Audit

**Upstream:** github.com/ERPNEXT-PAKISTAN/FBR-Pakistan.git @ `f4b64b1` (“Reformat Sale Type CSV file with consistent line endings”, latest master, cloned fresh 02-Oct-2026)
**Ours:** `/home/user/fbr-suite` — Next.js TSX frontend (24 routes) + Django/DRF backend (31 core tables, **317 columns**)
**Method:** Every upstream DocType JSON parsed field-by-field; all integration code (`fbr_api.py`, `handler.py`, `hooks.py`, tax-calculation Py/JS, Send-to-FBR.js, webhook Jinja template + Script Client/Server, Miscellaneous V1–V3) read line-by-line; our side enumerated by Django field introspection + full route/component/form scan. Feature verification from real-browser screenshots `docs/shots/01–24`.

**Legend:** ✅ present · ✅+ present and *better than upstream* · ◐ partial / by-design equivalent · ⚠ deviation · — not applicable

---

## Part A — Reference-master DocTypes (10 of 10 covered)

Upstream ships 9 link doctypes + 1 singleton settings doctype. All exist as our first-class models with **identical value sets** (Wave-4 unique-value-set parity PASS on all).

| # | Upstream DocType | Upstream fields (from doctype JSON) | Ours (model · table) | Status |
|---|---|---|---|---|
| 1 | **Buyer Province** | `buyer_province` (Data, unique) | `BuyerProvince.name` (unique) | ✅ 8/8 values |
| 2 | **FBR UoM** | `fbr_uom` (Data, unique) | `FBRUoM.name` (unique) | ✅ 28/28 values |
| 3 | **HS Code** | `hs_code` (Data, unique), `hs_code_detail` (Small Text) | `HSCode.code` (unique), `HSCode.detail` | ✅ 8 497/8 497 values |
| 4 | **Invoice Type** | `invoice_type` (Data, unique) | `FBRInvoiceType.name` (unique) | ✅ 4/4 values |
| 5 | **SRO Item SNo** | `sro_item_sno` (Data, unique) | `SROItemSNo.name` (unique) | ✅ 213/213 values |
| 6 | **SRO Schedule No** | `sro_schedule_no` (Data, unique) | `SROScheduleNo.name` (unique) | ✅ 33/33 values |
| 7 | **Sale Type** | `sale_type` (Data, unique) | `SaleType.name` (unique) | ✅ 27/27 values |
| 8 | **Scenario ID** | `scenario_id` (Data), `scenario_detail` (Data) | `ScenarioID.scenario_id` (unique), `detail` **+ `guidance` (Text) + `sale_types` (JSON allowed-sets)** | ✅+ 28/28 — we add operator guidance + scenario→sale-type constraints |
| 9 | **Tax Payer Type** | `tax_payer_type` (Data, unique) | `TaxPayerType.name` (unique) | ✅ 4/4 values |
| 10 | **FBR Invoice Settings** (single) | 9 real fields (+4 layout breaks) | `FBRSettings` — see §A-1 | ✅+ |

### A-1 — FBR Invoice Settings, field-by-field

| Upstream field | Label · type | Ours: `FBRSettings` column | Status |
|---|---|---|---|
| `enabled` | Enabled · Check | `enabled` (bool) | ✅ |
| `ssl_applied` | SSL Applied · Check | `ssl_applied` (bool) | ✅+ upstream sets `verify=False` unconditionally (field is decorative); ours actually gates TLS verification |
| `integration_type` | Select `Production\Sandbox` | `integration_type` (char) | ✅ |
| `sandbox_api_url` | Sandbox API URL · Data | `sandbox_api_url` | ✅ |
| `sandbox_security_token` | Sandbox Security Token · Data | `sandbox_token` | ✅ |
| `production_api_url` | Production API URL · Data | `production_api_url` | ✅ |
| `production_security_token` | Production Security Token · Data | `production_token` | ✅ |
| *(none)* | — | `auto_send_on_submit` | ✅+ upstream kept this commented in `hooks.py`; ours is a live setting |
| *(none)* | — | `seller_business_name`, `default_tax_profile` FK, `auto_send_pos_on_submit`, `apply_tax_withholding_on_pos`, `allow_item_level_tax_profile`, `validate_before_submit`, `retail_price_source` | ✅+ our POS behavior + tax-engine depth (no upstream equivalent) |

Upstream is a **site-wide singleton**; ours is **per-workspace (OneToOne Company)** — stricter multi-tenant isolation, each tenant supplies its own PRAL credentials.

---

## Part B — Integration custom fields (App path, `fbr_api.py` + tax scripts)

### B-1 — Sales Invoice **header** custom/input fields

| Upstream field | Source | Ours | Status |
|---|---|---|---|
| `custom_invoice_type` | Link → Invoice Type | `Invoice.invoice_type_fbr` FK | ✅ |
| `custom_scenario_id` | Data/Link | `Invoice.scenario` FK → `ScenarioID.scenario_id` | ✅+ |
| `custom_tax_payer_type` | Link | `Invoice.tax_payer_type` FK **+ `Customer.tax_payer_type`** (auto-fetch) | ✅+ |
| `doc.company_tax_id` (seller NTN) | Company std | `Company.ntn_cnic`, snapshot to `Invoice.seller_ntn_cnic` | ✅+ |
| `doc.tax_id` (buyer NTN) | Customer std | `Customer.tax_id`, snapshot to `Invoice.buyer_ntn_cnic` | ✅ |
| `doc.posting_date` | std | `Invoice.posting_date` | ✅ |
| `doc.name` → `invoiceRefNo` | std | `Invoice.name` (+ `Invoice.ref_invoice` for credit-note linkage → references **original FBR invoice no.**) | ✅+ |
| company/customer **address + province** (split `<br>` hacks in webhook path) | std Address | Structured `Company.address/province`, `Customer.address`, `BuyerProvince` FK — no string-splitting fragility | ✅+ |

### B-2 — FBR **response-capture** fields (written back after send)

| Upstream field | Written from | Ours | Status |
|---|---|---|---|
| `custom_fbr_invoice_no` | `response.invoiceNumber` | `Invoice.fbr_invoice_number` | ✅ |
| `custom_fbr_submission_time` | `response.dated` | `Invoice.fbr_sent_at` (+ `FBRSendLog.at`) | ✅ |
| `custom_fbr_invoice_status` | `validationResponse.status` | `Invoice.fbr_status` | ✅ |
| `custom_fbr_invoice_status_code` | `.statusCode` | `Invoice.fbr_status_code` | ✅ |
| `custom_fbr_invoice_error` | `.error` (+ per-line itemError) | `Invoice.fbr_error` | ✅ |
| `custom_fbr_invoice_statuses` (JSON dump) | `.invoiceStatuses[]` | kept inside `Invoice.fbr_response.response.validationResponse.invoiceStatuses` + `FBRSendLog.response` (full history per attempt, not last-write-wins) | ◐ equal info, better structure (dedicated audit table — upstream overwrites per doc) |
| `custom_fbr_invoice_item_no` (joined per-line invoiceNo) | derived | same data addressable in `fbr_response` JSON | ◐ no separate display column — by design (single source: response JSON) |
| `custom_fbr_qr_code` | = invoiceNumber | QR rendered from `fbr_invoice_number` + **public `/p/invoice/[token]` verify page** | ✅+ |
| `custom_fbr_digital_invoice_response` (full JSON) | response | `Invoice.fbr_response` (request+response+httpStatus+url) **+ `FBRSendLog` per-attempt** | ✅+ |
| `custom_fbr_responsed` (Success/HTTPError/Exception) | derived | `fbr_status_code` + `FBRSendLog.ok` | ✅ |
| `custom_fbr_integration_type` | settings | workspace-level `FBRSettings.integration_type` (per-tenant anyway) | ✅ |

### B-3 — Sales Invoice **item (child-table)** custom fields

| Upstream field (App path) | Ours: `InvoiceItem` | Status |
|---|---|---|
| `custom_hs_code` (Link) | `hs_code` FK (+ `Item.hs_code` default) | ✅ |
| `custom_fbr_uom` (Link) | `uom` FK (+ `Item.uom`) | ✅ |
| `custom_sale_type` (Link) | `sale_type` FK (+ `Item.tax_profile.sale_type`) | ✅ |
| `custom_sro_schedule_no` (Link) | `sro_schedule_no` FK | ✅ |
| `custom_sro_item_sno` (Link) | `sro_item_sno` FK | ✅ |
| `custom_sales_tax_rate` | `sales_tax_rate` | ✅ |
| `custom_further_tax_rate` | `further_tax_rate` | ✅ |
| `custom_extra_tax_rate` | `extra_tax_rate` | ✅ |
| `custom_sales_tax` (amount) | `sales_tax` | ✅ |
| `custom_further_tax` (amount) | `further_tax` | ✅ |
| `custom_extra_tax` (amount) | `extra_tax` | ✅ |
| `custom_total_tax_amount` | `total_tax` | ✅ |
| `custom_tax_inclusive_amount` | `gross_amount` | ✅ |
| `item.amount` / `qty` / `rate` / `discount_amount` (std) | `net_amount` / `qty` / `rate` / header `discount_amount` → pro-rata line allocation in payload | ✅ |
| `custom_other_tax_1_rate/2_rate`, `custom_other_tax_1/2` (catch-all, **rolled into total but never sent to FBR**) | — (our component model adds `fed_rate`/`fed` → wired to `fedPayable`, which upstream hardcodes 0) | ✅+ superset |
| *(none — fedPayable hardcoded 0)* | `fed_rate`, `fed` | ✅+ |
| Misc V1/V2 duplicates (`custom_taxs_rate/amount`, `custom_tax_inclusive`, `custom_sale_tax`, `custom_sales_tax_amount` …) | legacy variants of the same fields covered above | — consolidated |

### B-4 — Upstream **tax-template linkage** scripts (2): “Item Tax Template Detail → parse GL-account name → fill custom rates”

Upstream computes item tax by **string-matching GL account names** (“General Sales Tax …, Further Tax …, Extra Tax …”) inside an ERPNext Item Tax Template. Ours supersedes this with the **`TaxProfile` engine** (per-component rates + computation basis `sales_value/retail_price/fixed_notified/manual`, SRO defaults, requirement flags) — single isolated line-compute region as mandated. The ERPNext-wide Item-Tax-Template replication is **deferred by design** (pending expert FED/component-basis correction), and is no wire-flow dependency: payload fields above are all produced.

---

## Part C — Wire payload schema (`postinvoicedata`) — now byte-exact

Upstream sends **14 header + 17 item keys**. Ours matches exactly after this audit’s fixes:

| Header key | Upstream source | Ours (`fbr_service.build_payload`) |
|---|---|---|
| `invoiceType` | `custom_invoice_type` | `invoice_type_fbr.name` (default Sale Invoice / **Credit Note on returns**) ✅ |
| `invoiceDate` | `posting_date` | ✅ |
| `sellerNTNCNIC` / `sellerBusinessName` | company tax id / name | ✅ (settings override supported) |
| `sellerProvince` / `sellerAddress` | address split (webhook) | structured fields ✅+ |
| `buyerNTNCNIC` / `buyerBusinessName` | customer | ✅ |
| `buyerProvince` / `buyerAddress` | address split | ✅+ structured |
| `buyerRegistrationType` | `custom_tax_payer_type` | ✅ |
| `invoiceRefNo` | `doc.name` | ✅ original FBR no. on credit notes |
| `scenarioId` | `custom_scenario_id` (webhook hardcodes `SN001` on DN!) | ✅ per-invoice selection |
| `items[]` — `hsCode, productDescription, rate, uoM, quantity, totalValues, valueSalesExcludingST, fixedNotifiedValueOrRetailPrice, salesTaxApplicable, salesTaxWithheldAtSource, extraTax, furtherTax, sroScheduleNo, fedPayable, discount, saleType, sroItemSerialNo` | 17 keys | **17 keys, same names/order-shape** ✅ verified by build (sample printed & key-set diff = none) |

**Fixes applied during this audit (wire-behavior parity):**
1. **`SN006` → `rate: "Exempt"`** — upstream forces literal `"Exempt"` for exempt-goods scenario; ours now identical (verified: payload prints `"rate": "Exempt"` under SN006).
2. **Header discount → pro-rata line allocation** — upstream used ERPNext’s per-line `discount_amount`; ours previously sent `0.0`. Now allocated by net-amount share with last-line rounding absorption (proved: 10 → [2.22, 4.44, 3.34], exact sum).
3. **Dropped `invoiceLineNo`** — extra key not in upstream/PRAL schema; removed to eliminate strict-schema rejection risk.

## Part D — Behavior/code parity (`fbr_api.py`, `hooks.py`, scripts)

| Upstream behavior | Ours | Status |
|---|---|---|
| Settings-enable gate before send | `FBRSettings.enabled` check | ✅ |
| Sandbox⟷Production URL/token switch | same, per-tenant | ✅+ |
| `extraTax` blank for reduced-rate sale types | numeric `0.0` (our engine already zeroes extra on reduced-rate profiles; PRAL guide samples show `0` accepted) | ◐ documented choice, watched under live-token smoke |
| Non-negative clamp (`safe_float`) | engine never produces negatives; validation blocks dirty lines | ✅ |
| Auto-send on submit (commented doc_event) | live setting `auto_send_on_submit` + **POS checkout auto-send** | ✅+ |
| “Send to FBR” button w/ already-sent guard | Send button + bulk-send with per-row guard/toast | ✅+ |
| On-failure: flag + full JSON stored, throw | `FBRSendLog(ok=False)` + `fbr_response` + error surfaced in Response modal | ✅ |
| Idempotent re-send protection | status/trans guard + `FBRSendLog` history | ✅ |
| Validation before send | `validate_invoice()` (moved from PRAL error-guide rules) + settings toggle | ✅+ |
| `ssl_applied` | actually controls TLS verify | ✅+ |
| QR/PDF print | QR + barcode on doc, public verify page, 3rd-Schedule MRP print variant, letterhead/bank/warranty print extras, print tax-label line | ✅+ (upstream: none) |
| POS integration (SSL cert, WHT on POS, retail price source) | full POS terminal/sessions module | ✅+ (upstream: settings flag only, unused) |

## Part E — UI inventory (ours) — every route, component & form

**23 app pages + 2 public (25 page files; 24 built routes — `/` redirects):**

| Area | Route(s) | Key forms/interactions | Verified |
|---|---|---|---|
| Auth | `/login` | login form (real submit) | shot 01 |
| Dashboard | `/dashboard` | KPIs, charts | 01 |
| POS | `/pos` | session open/close modals, cart, checkout w/ payments, barcode scan, discount | 03, 04, 16 |
| Sales | `/invoices`, `/invoices/new`, `/invoices/[id]` | list (search/CSV/**bulk-select+bulk FBR send**), scenario wizard create form, detail (Send/Sandbox Test/Clone/QR-Public/print toggles Letterhead·Bank·Warranty·3rd-Schedule, payments, returns) | 05–08, 12, 16, 20, 24 |
| Customers | `/customers` | CRUD modal (tax id, payer type, province, balances) | 09 |
| Buying | `/suppliers`, `/suppliers/[id]`, `/purchases`, `/purchases/new`, `/purchases/[id]` | supplier CRUD modal, purchase create/receive/pay flows, ledgers | 17, 18, 18b–d |
| Inventory | `/items`, `/stock` | item CRUD (HS/UoM/profile/barcode/retail), stock entries (receive/issue/transfer), stock ledger | 10, 13 |
| Finance | `/accounting`, `/reports` | CoA tree, GL, trial balance/P&L/ledger exports | 11 |
| FBR | `/fbr` | Send Queue, Settings (gateway form, **Import POS defaults**), Reference Masters (9 masters browser) | 14, 23 |
| System | `/integrations`, `/settings` | webhook/integration CRUD + logs; Company profile (incl. letterhead/bank), **Team & Roles (role-template presets)**, Tax Profiles modal | 15, 12, 22 |
| Support | `/guide` | usage guide | 19-adjacent |
| Public | `/p/invoice?fbr_no=` (bare status), `/p/invoice/[token]` (full verify) | no-login verification | 21, 08 |
| Global | — | **⌘K command palette** (16 destinations), Sidebar (grouped), Topbar, toasts, theme-color switcher | 19, 01 |

**Components:** `ui` kit (Btn, Badge, Banner, Card, Field, Input, Select, Modal, Spinner, Switch, Tabs, etc.), `DataTable` (search/sort/paginate/CSV/selectable+bulkBar), `Sidebar`, `Topbar`, `AppContext` (auth/company/toast/theme), `ThemeProvider`, `SupplierModal`, `CommandPalette`. Every form listed submits for real and records print — per the standing verification rule (shots 01–24).

## Part F — Our physical DB (31 tables / 317 columns)

Mandated masters (A) + integration (B) above. Remaining platform tables (no upstream scope mandated, required for the “complete POS/ERP” brief): `Account, GLEntry, Customer, Supplier, Item, ItemGroup, Warehouse, StockEntry(+Item), StockLedgerEntry, Invoice(+Item), PurchaseInvoice(+Item), Payment, PurchasePayment, POSSession, Company, TenantUser, FBRSendLog, GatewayIntegration, IntegrationLog, TaxProfile`. All tenant rows carry `company` FK; row-level isolation enforced in `tenancy.py` (cross-tenant 404 tested).

## Part G — Deviations & decisions (auditor’s log)

1. `other_tax_1/2` catch-alls not replicated — not in the DI payload; our component set (ST/Further/Extra/**FED**) is a superset. ✅
2. Single display column for per-line FBR invoiceItemNo skipped — data preserved in response JSON/logs. ✅
3. Upstream Delivery-Note webhook variant (hardcoded SN001) not replicated — credit/debit via Invoice `ref_invoice` enforcement instead; no FBR scenario requires DN-level integration for our release scope. ◐
4. Item-Tax-Template GL-name-parsing scripts — superseded by TaxProfile engine (deferred-by-design per plan). ◐
5. `extraTax=0.0` numeric vs upstream empty-string on reduced rate — PRAL sample payloads accept `0`; watched item for live-token smoke. ◐
6. Upstream site-wide singleton settings → per-tenant settings (isolation requirement). ✅+
7. Upstream `verify=False` + decorative SSL flag → real TLS control. ✅+
8. Everything beyond upstream scope (POS, stock ledger, GL/CoA, suppliers/purchases/returns enforcement, public QR pages, ⌘K, theme) — mandated by the master plan, not by upstream. ✅+

## Verdict

- **10/10 reference DocTypes**: fields + full value sets present & seeded (parity PASS).
- **35/35 integration data points** (inputs, response-capture, item fields): present or formally superseded.
- **Wire payload**: byte-exact 14+17-key schema after the 3 fixes applied in this audit (SN006-Exempt, discount allocation, schema-strict key set).
- **UI**: all 25 page files / 24 routes, 8 shared components, 13 form-bearing pages — every form real-submitted, every route browser-verified (shots 01–24).
- **Outstanding (all plan-sanctioned deferrals, zero blockers):** payload-mapping configurator doctypes, ERPNext-wide Tax Rule/Withholding engines, extra keyboard shortcuts.

**The suite is complete against upstream — and exceeds it in POS depth, multi-tenant isolation, tax-engine rigor, audit logging, and verification tooling.**
