# FBR Suite — DEEP INVENTORY (page / sub-page / tab / modal / shortcut level)

Source: `ERPNEXT-PAKISTAN/FBR_Integration` (fresh clone, this pass) + `ERPNEXT-PAKISTAN/FBR-Pakistan` kit.
Method: workspace JSON, all 16 doctype JSONs (every field incl. hidden/RO), 67 custom-field fixtures, 99 property-setters, all `public/js` form scripts incl. the 1,906-line Sales Invoice script, all 20 reports (filters + type), 5 desk pages, 10 print formats, `www/fbr_verify` public page, hooks.py lifecycle, fixtures row counts.

> Note: the reference is a **Frappe/ERPNext app** — its "routes" are workspace cards, DocType list/form views, script-report routes, desk pages, and in-form buttons/dialogs. ERPNext host surfaces it attaches to (Customer, Item, Sales Invoice, POS) are inventoried too because its FBR fields/buttons live inside them.

---

# STEP 1 — FULL REFERENCE INVENTORY

## A. Navigation map (their sidebar = "FBR Pakistan" workspace)

| Card | Links (each = a navigable route) |
|---|---|
| Documents | Sales Invoice · Customer · Item · Item Group |
| FBR Data | FBR UoM · Buyer Province · HS Code · Invoice Type · SRO Item SNo · SRO Schedule No · Sale Type · Scenario ID · Tax Payer Type |
| Setting | FBR Invoice Settings · FBR Payload Field Mapping · FBR Payload Field · FBR Payload Source Field |
| Tax Masters | FBR Tax Profile · Sales Taxes & Charges Template · Purchase Taxes & Charges Template · Item Tax Template · Tax Category · Tax Rule · Tax Withholding Category |
| Reports (16) | Stock, Consumption, Supplier Wise Purchases, Sales Trend Analysis, FBR Expenses GL Dynamic, Sales by Item Group, Sales by Item, Sales Invoices Detail, FBR Sales Detail, FBR Purchases Detail, FBR Expenses Detail, FBR Sales Summary, FBR Item Wise, + 3 fixture summaries |
| Pages | Financial Dashboard · FBR Home · Customer Supplier Trial Balance · Account Details Trial Balance · (+FBR Usage Guide under Support) |
| Support & Logs | FBR Usage Guide · Error Log · Scheduled Job Log |
| App launcher | "FBR Integration" icon → /app/fbr-pakistan |
| Public (no login) | `/fbr_verify?invoice=<FBR no>` |

## B. Page-by-page inventory

### B1. Sales Invoice — form (core page; has an "FBR Pakistan" tab injected by the app)
- **Header custom fields:** `custom_invoice_no` (Invoice No), `custom_fbr_source_invoice_no` (return → source invoice), `custom_fbr_reason` (return reason, Small Text) — return fields surface when is_return.
- **FBR Pakistan tab:** Invoice Type (Link)*, Tax Payer Type (Link), Buyer Province (Link), Scenario Detail (Link), Scenario ID (Data).
- **Scenario Details section:** dynamic HTML guidance pane; on scenario select shows scenario tree (which sale types allowed, description) — sub-dialog "Scenario Tree: SNxxx".
- **FBR Response section:** Integration Type, **FBR Invoice Status**, Submission Time, **Status Code**, **QR Code (Barcode field)**, Statuses (Long Text), Responsed, **FBR Invoice No**, Digital Invoice Response (full JSON, Long Text), Invoice Item No (list, Long Text), QR HTML pane.
- **Buttons/actions:** **Send to FBR** · **Send to FBR (Sandbox Test)** · **✓ Sent to FBR** (disabled state after success) · **Scenario Index** → modal: Search box + SN001–SN028 table (id, detail; pick → auto-sets fields; per-row scenario tree view) · **Clear FBR Error** → confirm dialog → wipes error/response fields · success modal "Invoice Sent" (FBR # + QR + barcode + print) · auto-fill: item pick → tax defaults (`get_item_fbr_tax_defaults`); live tax recalc on every line change; duplicate-send protected.
- **Standard host actions kept:** Save/Submit/Cancel/Amend, Duplicate, Create Payment, Print (10 formats), Email.
- **Items child table (29 custom fields):** Sale Type (L), SRO Schedule No (L), SRO Item SNo (L), HS Code (L), FBR UoM (L), Scenario Detail (L) + guidance HTML, Sales Tax Rate, Further Tax Rate, Extra Tax Rate, Tax Inclusive Amount, Sales Tax, Further Tax, Extra Tax, Total Tax Amount, **Batch, Mfg Date, Exp Date**.

### B2. POS / POS Invoice (sub-flows inside POS)
- POS list shows FBR status column; per-row **FBR status check** button; **bulk FBR status** refresh action.
- Failed invoice → **"Correct FBR fields" dialog** — Section "Invoice": Invoice Type, Scenario Detail, Tax Payer Type, Buyer Province, NTN/CNIC, FBR Source Invoice No — Section "Items": Item, Tax Template, HS Code, Scenario — primary action **"Save and Send to FBR"** (re-send after correction).
- XPOS bridge: QR + FBR no injected into printed receipt.
- POS Closing Entry drives the **POS Closing Summary** report (closing entry, date, profile, user, #invoices, sent/not-sent, grand total).

### B3. Customer form (host) — FBR fields: FBR Province (L), Tax Payer Type (L), Buyer Province (L); **territory auto-sync** from buyer province on insert/update + on invoice validate. Quick-create available from invoice Customer field (host behavior).

### B4. Item form (host) — customs: HS Code (L), FBR UoM (L). Item Group master used by reports.

### B5. Nine FBR master doctypes (each = List view + Form view + Import/Export)
| Master | Fields | Seed rows |
|---|---|---|
| Buyer Province | buyer_province | 12 |
| FBR UOM | fbr_uom | 24 |
| HS Code | hs_code, hs_code_detail | 77 |
| Invoice Type | invoice_type | 5 |
| Sale Type | sale_type | 33 |
| Scenario ID | scenario_id, scenario_detail (+28 scenario-docs w/ allowed sale types) | 28 |
| SRO Item SNo | sro_item_sno | 28 |
| SRO Schedule No | sro_schedule_no | 19 |
| Tax Payer Type | tax_payer_type | 4 |
Permissions: System Manager full; Accounts/Sales/Stock Managers read (+write on Tax Profile).

### B6. FBR Invoice Settings (single) — sections/fields:
Enabled · SSL Applied · Integration Type (Production/Sandbox) · **Auto Send**: auto_send_all_on_submit, **auto_send_pos_on_submit** (separate!) · **POS Tax Withholding**: apply_tax_withholding_on_pos · **Universal Taxation**: default_fbr_tax_profile (L), fbr_retail_price_list (L Price List), auto_fetch_fbr_retail_price, allow_item_level_tax_profile, validate_fbr_tax_profile_before_submission · sandbox URL+token, production URL+token · **POS Credentials child table** (rows: enabled, pos_profile*, fbr_pos_id*, sandbox/production tokens, optional URL overrides, remarks) · **action: "Import from POS Profiles" button** auto-fills credentials rows · Import Help HTML.

### B7. FBR Tax Profile — list + form:
profile_name*, enabled, sale_type (L), **tax_calculation_basis*** (Sales Value / Retail Price-MRP / Fixed-Notified / Manual), default rates (sales/further/extra/**FED**), per-component bases (further/extra/fed × 4 bases each), requires_retail_price, requires_fixed_notified, **requires_sro_fields**, default sro_schedule_no (L), default sro_item_serial_no (L), description.

### B8. Payload-mapping configurator (3 doctypes, single mapping doc):
FBR Payload Field (section Header/Item*, payload_field*, description) · FBR Payload Source Field (source_doctype* L-DocType, fieldname*, label, fieldtype) · FBR Payload Field Mapping (single; enabled; header_mappings[] + item_mappings[] rows: enabled, payload_field* L, source_doctype L, source_field L, **transform**: Raw/Text/FBR Text/FBR Item Text/Registration No/Date YYYY-MM-DD/Float, current_source RO; legacy mappings hidden) · Payload Reference dialogs (current payload sample preview).

### B9. ERPNext tax masters attached (workspace): Sales/Purchase Taxes & Charges Templates, Item Tax Template (+**custom_print_tax_label**), Tax Category, Tax Rule, Tax Withholding Category.

### B10. Desk pages (5)
| Page | What it renders | Data API |
|---|---|---|
| FBR Home | Module hub landing (cards → workspace links) | — |
| FBR Usage Guide | In-app documentation (305 LOC, sectioned guide) | — |
| Financial Dashboard | Full-page KPIs/charts (1,613 LOC, multi-method) | dashboard API (multi) |
| Account Details Trial Balance | Account-wise TB page | account_details_dashboard_api |
| Customer Supplier Trial Balance | Party-wise TB (both customers & suppliers) | customer_supplier_details_dashboard_api |

### B11. Reports (20) — name | type | filters
| Report | Type | Filters |
|---|---|---|
| FBR Sales Summary | Query (Sales Invoice) | date range (+company) |
| FBR Sales Detail | Query (Sales Invoice) | date range, invoice-level FBR fields |
| FBR Item Wise | Script | company, from/to, item_group, item_code |
| FBR Purchases Detail | Query (Purchase Invoice) | date range, supplier |
| FBR Expenses Detail | Query (Expense Claim) | date range |
| FBR Expenses GL Dynamic | Script | company, periodicity, from/to, expense_account |
| Sales by Item / by Item Group | Query (Sales Invoice) | standard |
| Sales Invoices Detail Report | Query (Sales Invoice) | standard |
| Sales Trend Analysis | Script | period, source, show_by, group_by, from/to, company, customer, item_group, item_code |
| Stock Report | Script | group_by, from/to, warehouse, company, template/variant/attributes, item_group, item_code |
| Consumption Report | Script | group_by, from/to, company, sales_order, work_order, stock_entry_type, warehouse, item_group, item_code |
| Supplier Wise Purchases Detail | Script | group_by, purchase_document, docstatus, from/to, company, supplier, warehouse, item_group, item_code |
| POS Sales Summary | Script | company, from/to, pos_profile, fbr_status |
| POS Item Wise | Script | company, from/to, pos_profile, fbr_status |
| POS Order History | Script | company, from/to, pos_profile, customer, fbr_status |
| POS Closing Summary | Script | company, from/to, pos_profile → cols: Closing Entry, Date, Profile, User, Invoices, Sent, Not sent, Grand Total |
| Sales Invoice Summary | Script fixture (Sales Invoice) | standard |
| Purchase Invoice Summary | Script fixture (Purchase Invoice) | standard |
| Purchase Receipts Summary | Script fixture (Purchase Receipt) | standard |

### B12. Print formats (10, all for Sales Invoice)
Sales Invoice Tax · Sales Tax · Sales Tax Invoice · Warranty · Warranty Letterhead · FBR Letterhead · FBR Letterhead-2 · FBR Sales Invoice · **FBR Sales Invoice 3rd Schedule** · **FBR Letterhead-2 3rd Schedule** (3rd-schedule = MRP/retail-price column layout).

### B13. Public verify page
`/fbr_verify?invoice=` → lookup Sales Invoice by FBR Invoice No → shows: invoice id, FBR no, customer, posting date, grand total, currency, FBR status + status code, submitted flag; valid ⇔ status_code == "00".

### B14. Lifecycle automations (server hooks on Sales + POS Invoice)
sync return source → POS flag → WHT gate → master defaults sync → **territory sync** → TDS propagate to items → **tax engine calc** → **enforce_return_invoice_type** → before_submit: **validate_fbr_invoice_for_submission** (SRO/retail/profile/registration rules) → on_submit: **auto-send** (per settings) → failure → Error Log record. Buyer Province insert/update → territory sync. Signer: HMAC SHA-256 b64url payload signing + barcode service.

---

# STEP 2 — GAP TABLE (ref deep-inventory vs current app)

Legend: ✅ both · ⚠️ partial · ❌ missing · ◻ intentionally differs (documented). Priority: P0 critical path, P1 high, P2 polish, P3 defer.

| Page / Sub-page / Shortcut | Parent | Ref | Ours | Missing in ours | Pri |
|---|---|---|---|---|---|
| Workspace/nav grouping | — | ✅ cards | ⚠️ flat sidebar | Sidebar section grouping (Sales / Masters / FBR / Accounts) | P2 |
| **FBR Home hub page** | — | ✅ | ⚠️ FBR Center | dedicated hub w/ cards to every FBR area | P2 |
| **FBR Usage Guide page** | FBR Center | ✅ | ❌ | whole in-app guide page | P2 |
| **Financial Dashboard page** | Dashboard | ✅ | ⚠️ | ours=dashboard stats; ref=full-page financial KPI board | P1 |
| **Account Details TB page** | Accounting | ✅ | ❌ | account-wise TB view | P1 |
| **Customer & Supplier TB page** | Accounting | ✅ | ⚠️ | customer ledger rough; **no supplier side** | P0 |
| Sales Invoice list | Invoices | ✅ | ✅ | — (bulk FBR-status refresh row action P2) | P2 |
| Invoice:new form | Invoices | ✅ | ✅ | — | — |
| Invoice tab "FBR Pakistan" | Invoice form | ✅ | ✅ | — | — |
| **Return: source invoice + reason fields** | Invoice form | ✅ | ⚠️ | `kind=return` exists; **no source-invoice picker, no reason, no invoiceRefNo payload, not enforced** | **P0** |
| **Scenario guidance pane** | Invoice form | ✅ HTML section | ❌ | live scenario-details pane on invoice form | P1 |
| **Scenario Index modal + Search + Scenario Tree** | Invoice form btn | ✅ | ❌ | whole modal flow | P1 |
| **Send to FBR (Sandbox Test)** button | Invoice detail | ✅ | ❌ | one-click sandbox send regardless of settings | P2 |
| **Clear FBR Error** action | Invoice detail | ✅ | ❌ | confirm dialog → wipes status/response fields | P1 |
| FBR Response section (all 11 fields) | Invoice detail | ✅ | ⚠️ | we show status/no/QR; missing status_code, statuses, submission_time, full JSON response, item-nos | P1 |
| Success modal (FBR # + QR + barcode + print) | send action | ✅ | ⚠️ | QR modal exists; barcode inside modal missing (interrupted edit) | P0 (quick) |
| Duplicate-send protection | send action | ✅ | ✅ | — | — |
| **Duplicate / clone invoice** shortcut | Invoice detail | ✅(host) | ❌ | clone button → new draft prefilled | P1 |
| Item pick → tax defaults auto-fill | Invoice form | ✅ | ✅ | — | — |
| Item line batch/mfg/exp dates | Invoice form | ✅ | ❌ | 3 columns on line items | P1 |
| Tax-inclusive amount per line | Invoice form | ✅ | ⚠️ | computed, not shown per line | P2 |
| **Quick-add customer from invoice form** | invoice/new modal | ✅(host) | ❌ | "+" modal | P1 |
| **Quick-add item from invoice form** | invoice/new modal | ✅(host) | ❌ | "+" modal | P1 |
| Customer list + form + FBR fields | Customers | ✅ | ✅ | CUSTOMER **detail page** (transactions/documents tabs) | P1 |
| Territory auto-sync from province | Customer hook | ✅ | ❌ | (we have no territories — ◻ skip; noted) | ◻ |
| Item form HS Code + FBR UoM | Items | ✅ | ✅ | — | — |
| Item Group master | Items | ✅ | ✅ | — | — |
| 9 FBR masters CRUD | FBR Center | ✅ | ✅ | seeded fixture **counts** differ (we seed full set too ✔) | — |
| FBR Settings page — full sections | FBR Center | ✅ | ⚠️ | missing: ssl flag, **auto_send_pos_on_submit**, **apply_tax_withholding_on_pos**, default profile link, retail price list, auto-fetch retail price, allow item-level, validate-before-submit, **POS credentials table + Import button** | P0/P1 |
| Import POS credentials shortcut | Settings btn | ✅ | ❌ | ◻ adaptation: we have single POS profile → auto-derive | P2 |
| FBR Tax Profile — full fields | FBR Center | ✅ | ⚠️ | missing: enabled, **FED rate**, 3 component-basis selects, manual basis option, requires_fixed_notified, **requires_sro_fields**, SRO defaults, description | **P0** |
| Payload mapping configurator (3 doctypes + dialogs) | Setting | ✅ | ❌ | our payload is fixed & upstream-faithful → **defer**, keep P3 | P3 |
| Item Tax Template print label | Tax | ✅ | ❌ | tax label on print | P3 |
| Tax Rule / Withholding Category / Tax Category masters | Tax | ✅ | ❌ | ERPNext-wide tax engine — out of FBR scope | P3 |
| Sales/Purchase tax templates | Tax | ✅ | ⚠️ | our TaxProfile ≈ item tax template; purchase-side template needs purchase module | P1 |
| **Suppliers module** (list/form/detail/quick-add) | — | ✅(host) | ❌ | **entire module** | **P0** |
| **Purchase Invoice** create/detail/post/print | Purchases | ✅(host) | ❌ | **entire module** (stock receive + AP GL) | **P0** |
| **Purchase Receipt summary/doc** | Purchases | ✅ | ❌ | goods-receipt flow (we have stock entry inward — adapt) | P1 |
| POS terminal | — | ✅ | ✅ | — | — |
| **POS session open/close + closing modal** | POS | ✅ | ❌ | closing entry: opening cash, counted vs system, variance, close action | P1 |
| **POS FBR status column + per-row + bulk refresh** | POS list | ✅ | ❌ | order history view w/ FBR status + resend | P1 |
| **Correct-FBR-fields resend dialog** | POS row | ✅ | ❌ | modal (invoice section + item section) → save & resend | P1 |
| XPOS receipt FBR block | POS print | ✅ | ⚠️ | our receipt print has QR; FBR no line to confirm in print | P1 |
| Reports hub | Reports | ✅ 20 | ⚠️ ~9 | see next 12 rows | — |
| FBR Sales Summary tab | Reports | ✅ | ✅ built (unverified in build) | verify | P0 |
| FBR Item Wise tab | Reports | ✅ | ✅ built (unverified) | verify | P0 |
| FBR Sales Detail / Sales Invoices Detail tabs | Reports | ✅ | ❌ | invoice-grain FBR flat lists | P1 |
| Sales by Item / by Item Group tabs | Reports | ✅ | ⚠️ | by-item ✔; **by-group** missing | P1 |
| Sales Trend Analysis tab | Reports | ✅ | ❌ | period/group filters + chart + table | P2 |
| FBR Purchases Detail tab | Reports | ✅ | ❌ | needs purchase module | P0 |
| Supplier Wise Purchases tab | Reports | ✅ | ❌ | needs suppliers | P0 |
| FBR Expenses Detail + GL Dynamic tabs | Reports | ✅ | ❌ | need expense-flagged GL view | P1 |
| Stock Report / Consumption tabs | Reports | ✅ | ⚠️ | stock levels+ledger ✔; consumption summary missing | P1 |
| 4 POS report tabs | Reports | ✅ | ❌ | sales summary, item wise, order history, **closing summary** | P1 |
| Sales/Purchase Invoice Summary, Purchase Receipts Summary | Reports | ✅ fixtures | ❌ | 3 summary tabs | P2 |
| Print formats x10 | Invoice print | ✅ | ⚠️ 1 | **3rd-schedule (MRP) layout**, warranty slip, letterhead/bank block variant | P1 |
| Print tax-label on invoice | Print | ✅ | ❌ | P3 | P3 |
| Public verify page | /p/invoice | ✅ status-only | ✅ full view (+status banner) | ours richer — optionally add bare `?fbr_no=` status mode | P3 |
| FBR send attempt history (Error Log parity) | Invoice detail | ✅ | ❌ | per-attempt log list (time, result, message) | P1 |
| Scheduled Job Log parity | Support | ✅ | ◻ | n/a (no scheduler) | ◻ |
| Users & roles | Settings | ✅(host) | ✅ | owner/manager/staff ✔ | — |
| Permission templates | Settings | ✅(host) | ❌ | template-based role assignment | P3 |
| Tenant creation flow | — | (ERP co.) | ✅ | companies + tenant users ✔ | — |
| Keyboard shortcuts / bulk toolbar | List pages | ✅(host) | ❌ | row-select bulk actions (export/delete) + ⌘K quick-jump | P3 |
| Dashboard stat shortcuts → filtered lists | Dashboard | ✅(host) | ⚠️ | we have 3 links; add click-through on stat cards | P2 |

**Totals:** 55 rows — ✅ 17 · ⚠️ 14 · ❌ 24 · ◻ 3 (3 deferred by design, rest buildable).

---

# STEP 3 — IMPLEMENTATION PLAN (files, order)

### Wave 0 — quick wins + verification harness (do first)
- Finish barcode-in-QR-modal edit (`invoices/[id]/page.tsx`), `npm run build`, restart :3000, verify 2 new report tabs render (they're P0 "verify" rows).
- Backend: `Invoice.source_invoice` (FK self, null), `Invoice.return_reason`; enforce when kind=return + payload `invoiceRefNo`; migration.

### Wave 1 — data-model foundations (backend)
Files: `backend/core/models.py`, `serializers.py`, `views.py`, `fbr.py`, `urls.py`, `admin.py`, `seed` cmd; new migrations.
1. `Supplier` (name, contact, phone, email, address, ntn, opening_balance) + `/suppliers/` VS
2. `PurchaseInvoice` + `PurchaseInvoiceItem` (supplier FK, posting date, warehouse receive → StockLedgerEntry, posting_status, totals; on submit → GL: Dr Inventory/Expense, Cr Accounts Payable; AP paid via Payment extension or `Payment.party_type`) + `/purchases/` VS
3. `TaxProfile` +7 fields (enabled, fed_rate, further/extra/fed basis, requires_fixed_notified, requires_sro_fields, sro defaults) + `_compute_line`/payload maps FED→extraTax semantics per profile
4. `FBRSettings` +7 fields (ssl, auto_send_pos, pos_withholding, default_tax_profile FK, allow_item_level, validate_before_submit, retail_price_list→`retail_price_source` select since no price lists)
5. `InvoiceItem` + batch, mfg_date, exp_date; `Item` + retail_price (MRP) if absent; Invoice + `fbr_status_code`, `fbr_submission_time`, `fbr_response_json` capture on send
6. `FBRSendLog` (invoice FK, at, ok, status_code, message, payload hash) + per-invoice history endpoint
7. `POSSession` (company, user, opened_at, opening_cash, closed_at, counted_cash, system_cash, variance, invoice_count, fbr_sent/not_sent) + open/close endpoints + closing-summary data
8. Report APIs stay client-computed + a few server aggregates for POS closing & TB
9. Migrations + seed updates (scenario docs allowed-sale-types data as JSON on ScenarioID)

### Wave 2 — pages/sub-routes (frontend, theme unchanged)
Files: new `app/(app)/suppliers/page.tsx`, `app/(app)/purchases/page.tsx` + `purchases/new`, `purchases/[id]`; edits: invoice new/[id], pos, fbr center, reports, accounting, dashboard, Sidebar, DataTable.
10. Suppliers list + CRUD modal + **detail drawer/page w/ transactions tab + quick-add modal** reused in purchases/new
11. Purchases list + new form (supplier picker w/ quick-add, warehouse, items grid, totals) + detail (print, receive-stock state, AP status, delete draft)
12. Invoice detail: return-source picker + reason, **response panel upgrade** (status code, statuses, time, JSON viewer, item nos), **send-log timeline**, **Clear FBR Error**, **Sandbox Test send**, **Clone** btn, barcode in QR modal
13. Invoice new: **Scenario Index modal** (search + tree), scenario guidance pane, batch/mfg/exp columns, quick-add customer/item modals, per-line tax-inclusive display
14. POS: session open modal (opening cash) → terminal → **close session modal** (counted vs system cash, variance, FBR sent/not) → closing summary; **Orders history** tab w/ FBR status + bulk refresh + **Correct & Resend dialog**
15. FBR center: Settings sections expand (POS withholding, POS credentials-lite, defaults); Tax Profile modal full field set; Masters keep
16. Reports: + FBR Sales Detail, Sales Invoices Detail, Sales by Group, Purchases Detail, Supplier-wise Purchases, Expenses Detail, Expense GL Dynamic, Stock Consumption, POS ×4, Sales Trend, 3 fixture summaries (≈+13 tabs)
17. Accounting: + Account Details TB tab, + Customer/Supplier TB tab; Financial-dashboard upgrade on Dashboard page
18. Print: 3rd-schedule variant toggle (MRP columns), letterhead + bank block toggle, warranty slip; FBR no line on POS receipt print

### Wave 3 — shortcuts & chrome
19. Sidebar: add Suppliers, Purchases (+ section group headers); stat-card click-throughs; row quick-actions (send/print/clone) on invoices; "+" add-payment shortcut; ⌘K jump (optional P3)

### Wave 4 — verification (standing rule)
20. Every new form submitted for real → record printed in chat; every new route clicked → lands right; every modal/button demoed; `npm run build` + migrate + API smoke logged. Deferred by design (override welcome): payload-mapping configurator, Tax Rule/Withholding doctypes, keyboard/bulk P3s.
