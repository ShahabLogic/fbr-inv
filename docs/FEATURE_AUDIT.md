# FBR Suite — Feature Audit vs Reference Repos

**Sources of truth audited (both):**
1. `ERPNEXT-PAKISTAN/FBR-Pakistan` — deployment kit: doctype specs, 9 master CSVs, scripts, PRAL guide PDFs
2. `ERPNEXT-PAKISTAN/FBR_Integration` — the actual app it installs: **16 doctypes, 5 pages, 20+ reports, 10 print formats, 23 patches, payloads/validation/tax engines** (this is the *field-level* source)

---

## STEP 1 — Complete inventory of the reference

### 1A. Doctypes / entities (16) with every field

| # | Doctype | Fields (bold = required) |
|---|---------|--------------------------|
| 1 | Buyer Province | buyer_province |
| 2 | Tax Payer Type | tax_payer_type |
| 3 | Scenario ID | scenario_id, scenario_detail — plus 28 JSON scenario docs with per-scenario **applicable sale types** |
| 4 | Sale Type | sale_type |
| 5 | SRO Schedule No | sro_schedule_no |
| 6 | SRO Item SNo | sro_item_sno |
| 7 | Invoice Type | invoice_type |
| 8 | HS Code | hs_code, hs_code_detail |
| 9 | FBR UOM | fbr_uom |
| 10 | **FBR Tax Profile** | **profile_name**, enabled, sale_type(L), **tax_calculation_basis**(Sales Value/Retail Price MRP/Fixed-Notified/Manual Taxable V.), default_sales_tax_rate, default_further_tax_rate, default_extra_tax_rate, **default_fed_rate**, **per-component bases** (further/extra/fed each Sales/Retail/Fixed/Manual), requires_retail_price, requires_fixed_notified_value, **requires_sro_fields**, default sro_schedule_no, default sro_item_serial_no, description |
| 11 | **FBR Invoice Settings** | enabled, integration_type(Prod/Sandbox), ssl_applied    · auto_send_on_submit, **auto_send_pos_on_submit** · **apply_tax_withholding_on_pos** · **default_fbr_tax_profile**, **fbr_retail_price_list**, auto_fetch_fbr_retail_price, allow_item_level_tax_profile, validate_fbr_tax_profile_before_submission · sandbox_api_url/token, production_api_url/token · **pos_credentials** (child table) |
| 12 | **FBR POS Credential** (child row) | enabled, **pos_profile**, **fbr_pos_id**, sandbox_token, production_token, sandbox_api_url, production_api_url, remarks |
| 13 | FBR Payload Field | **payload_section**(Header/Item), **payload_field**, description |
| 14 | FBR Payload Source Field | **source_doctype**, **fieldname**, label, fieldtype |
| 15 | FBR Payload Field Mapping | enabled, description, header_mappings[], item_mappings[], legacy mappings[] |
| 16 | FBR Payload Field Mapping Detail (row) | enabled, **payload_section**, **payload_field**(L), source_doctype, source_field(L), transform(Raw/Text/FBR Text/FBR Item Text/Registration No/Date YYYY-MM-DD/Float), current_source, description |

### 1B. Invoice form — all custom fields (29 header + 29 item)

**On invoice:** custom_invoice_no, **fbr_source_invoice_no** (for returns), **fbr_reason** (return reason), invoice_type(L), tax_payer_type(L), buyer_province(L), scenario_detail(L), scenario_id, scenario guidance HTML pane, fbr_integration_type, **fbr_invoice_status**, fbr_invoice_status_code, fbr_invoice_statuses, fbr_submission_time, fbr_responsed, **fbr_invoice_no**, fbr_digital_invoice_response, fbr_invoice_item_no, fbr_qr_code(barcode), qr_code html, response section.
**On invoice item:** sale_type(L), sro_schedule_no(L), sro_item_sno(L), hs_code(L), fbr_uom(L), scenario_detail(L), rates(3), tax_inclusive_amount, sales_tax, further_tax, extra_tax, total_tax_amount, **custom_batch**, **custom_mfg_date**, **custom_exp_date**.
**On Item:** hs_code(L), fbr_uom(L). **On Customer:** fbr_province + tax_payer_type + buyer_province (upstream duplicates two province fields).

### 1C. Lifetime behavior (server hooks)

- before_validate/validate/before_submit/on_submit chains on Sales + POS Invoice: tax engine run, **return-source sync**, **enforce_return_invoice_type**, master defaults sync, TDS/withholding gate, **validate_fbr_invoice_for_submission** (blocks submit if SRO/retail/profile missing), territory sync, after-submit **auto-send** setting
- After submit → failure → error log recorded; response stored (status, code, item numbers, full JSON)
- Send button duplicate-protected; success dialog = FBR no + QR + barcode + print
- Public page `fbr_verify?invoice=…` validates by **FBR invoice number** (server-signed HMAC token also supported on receipts)

### 1D. Pages (5)

| Page | Purpose |
|------|---------|
| FBR Home | Module landing/dashboard card hub |
| FBR Usage Guide | In-app documentation |
| Financial Dashboard | Financial KPIs/charts full page |
| Account Details Trial Balance | Account-focused TB |
| Customer & Supplier Trial Balance | Party-wise ledger balances (both sides) |

### 1E. Reports (17 in app + 3 fixtures)

Sales side: **FBR Sales Summary, FBR Sales Detail, Sales Invoices Detail, Sales by Item, Sales by Item Group, Sales Trend Analysis, Sales Invoice Summary(fix)** · Item/tax: **FBR Item Wise** · Purchases: **FBR Purchases Detail, Purchase Invoice Summary(fix), Purchase Receipts Summary(fix), Supplier Wise Purchases Detail** · Expenses/GL: **FBR Expenses Detail, FBR Expenses GL Dynamic** · Stock: **Stock Report, Consumption Report** · POS: **POS Sales Summary, POS Item Wise, POS Order History, POS Closing Summary** (closing entry, date, profile, user, invoices, sent/not-sent counts, grand total)

### 1F. Print formats (10)

Sales Invoice Tax, Sales Tax, Sales Tax Invoice, Warranty, Warranty Letterhead, FBR Letterhead, FBR Letterhead-2, FBR Sales Invoice, **FBR Sales Invoice 3rd Schedule**, FBR Letterhead-2 3rd Schedule — letterheads + bank-details block + QR + barcode + 3rd-schedule variant (MRP columns).

### 1G. Tax/pay-side masters referenced (ERPNext)

Sales/Purchase Taxes & Charges Template, Item Tax Template (+custom print tax label), Tax Category, Tax Rule, **Tax Withholding Category**, Price List (for retail/MRP fetch), POS Profile, Territories (synced from buyer provinces).

### 1H. Payload & validation engine

- Header: invoiceType, invoiceDate(clamped range), sellerNTNCNIC/BusinessName/Province/Address, buyerNTNCNIC/BusinessName/Province/RegistrationType, invoiceRefNo (returns, required), scenarioId
- Items: hsCode, productDescription, rate(%), uoM, quantity, totalValues, valueSalesExcludingST, fixedNotifiedValueOrRetailPrice, salesTaxApplicable, salesTaxWithheldAtSource, extraTax, furtherTax, sroScheduleNo, sroItemSerialNo, saleType(**validated against scenario's allowed list**)
- Validation: NTN/CNIC 7|13-digit normalized; profile required when validate-before-submission; SRO fields required if profile.requires_sro_fields; retail price required on retail basis; return requires source invoice no + return invoice type
- Signer: HMAC payload for receipt QR verify

### 1I. POS specifics

pos_fbr.js enrichments, XPOS bridge injection, POS receipt FBR block (QR + FBR no), auto-send-on-submit separate flag for POS, withholding gate on POS, closing summary, POS order history.

---

## STEP 2 — Gap analysis (✅ = present, ⚠️ = partial, ❌ = missing)

| # | Feature (reference) | Ref | Ours | Missing detail | Priority |
|---|---|---|---|---|---|
| 1 | 9 seed masters + CRUD | ✅ | ✅ | — | — |
| 2 | FBR Tax Profiles | ✅ | ⚠️ | FED rate + per-component basis + manual basis + requires_fixed_notified + requires_sro_fields + default SRO links + enable flag | **P0** |
| 3 | FBR Settings | ✅ | ⚠️ | ssl flag, separate POS auto-send, withholding switch, default profile, retail price-list fetch, allow item-level, validate-before-submit, multi POS credentials | **P0** |
| 4 | Send pipeline + dup protection + stored full response | ✅ | ✅ | — | — |
| 5 | Scene detail guidance pane (SN001–028 docs) | ✅ | ⚠️ | only id + short detail; add per-scenario **applicable sale types** + rich doc view when scenario chosen | P1 |
| 6 | Invoice form fields | ✅ | ⚠️ | **source_invoice_no** + **return reason** (credit notes), fbr_invoice_status_code/statuses/submission_time/fbr_response text + response section | P0 |
| 7 | Invoice item fields | ✅ | ⚠️ | **batch**, **mfg_date**, **exp_date**, tax_inclusive_amount display | P1 |
| 8 | Item fields | ✅ | ✅ | — | — |
| 9 | Customer fields | ✅ | ✅ | (upstream's duplicate province intentional skip) | — |
| 10 | Public verification | ✅ | ✅ | ours = full invoice view; theirs = minimal status ✔ (ours richer) | — |
| 11 | QR + Barcode on invoice (UI + print) | ✅ | ⚠️ | invoice **barcode** backend was added; QR-dialog barcode display edit **incomplete** (interrupted) | P0 (quick) |
| 12 | FBR Home / module landing | ✅ | ⚠️ | our FBR Center covers hub; no dedicated "FBR Home" with guide | P2 (add Guide link) |
| 13 | FBR Usage Guide page | ✅ | ❌ | in-app doc page | P2 |
| 14 | Financial Dashboard page | ✅ | ⚠️ | ours = Dashboard; add **Financial Dashboard** tab view w/ KPIs from ledger | P1 |
| 15 | Account Details Trial Balance | ✅ | ❌ | — | P1 |
| 16 | Customer & Supplier Trial Balance | ✅ | ⚠️ | customer ledger exists conceptually via receivables; **no party-wise TB report; no suppliers at all** | **P0** |
| 17 | **Vendors/Suppliers module** | ✅ | ❌ | whole module: supplier CRUD, purchase invoices, supplier ledger | **P0** |
| 18 | **Purchase invoices / receipts** | ✅ | ❌ | purchase entry (stock receive exists) + AP posting + supplier linkage + reports | **P0** |
| 19 | FBR Sales Summary report | ✅ | ✅ | — | — |
| 20 | FBR Item Wise report | ✅ | ✅ | — | — |
| 21 | FBR Sales Detail / Sales Invoices Detail | ✅ | ❌ | invoice-grain flat list w/ FBR fields | P1 |
| 22 | Sales by Item / by Item Group | ✅ | ⚠️ | by-item ✅; **by item group** ❌ | P1 |
| 23 | Sales Trend Analysis | ✅ | ⚠️ | dashboard chart only; make report w/ totals + comparison | P2 |
| 24 | FBR Purchases Detail | ✅ | ❌ | purchase report (needs #17-18) | P0 |
| 25 | Supplier Wise Purchases Detail | ✅ | ❌ | needs suppliers | P0 |
| 26 | FBR Expenses Detail / GL Dynamic | ✅ | ❌ | expense register + GL-by-account report (GL export partially covers) | P1 |
| 27 | Stock Report / Consumption Report | ✅ | ⚠️ | stock levels+ledger ✅; consumption (issue summarised) ❌ | P1 |
| 28 | POS Sales Summary / Item Wise / Order History / Closing Summary | ✅ | ❌ | 4 POS reports; **POS Closing** (open/close session, declared vs counted cash) big one | **P1** |
| 29 | Print formats (letterheads, warranty, 3rd-schedule) | ✅ | ⚠️ | single print view; add **3rd-schedule variant** (MRP cols) + letterhead/bank block + warranty slip | P1 |
| 30 | Payload field mapping engine | ✅ | ❌ | 4 doctypes configurator — overkill post-MVP; our payload is upstream-faithful & fixed. Provide advanced "Payload Prefs" later | P3 |
| 31 | Validate-before-submit engine | ✅ | ⚠️ | server validates on send; add same gate **on submit** (ours blocks at FBR send; upstream blocks at submit) | P1 |
| 32 | Return invoice enforcement (ref no + return type) | ✅ | ⚠️ | `kind=return` exists; **no ref-invoice link enforcement + payload invoiceRefNo** | **P0** |
| 33 | Withholding (salesTaxWithheldAtSource, POS withholding gate) | ✅ | ❌ | field accepted in payload only (0); add setting + line withheld amount | P2 |
| 34 | Batch / mfg / expiry on items+lines | ✅ | ❌ | batch tracking on stock | P2 |
| 35 | Item Tax Template print label | ✅ | ❌ | tax label string per profile → print | P3 |
| 36 | Tax withold category / tax rules | ✅ | ❌ | ERPNext tax-rule tables — intentionally out (10% scope) | P3 |
| 37 | Warranty print formats | ✅ | ❌ | warranty slip print | P3 |
| 38 | Signer HMAC receipt verify | ✅ | ✅ | ours: Django signer token in QR ✔ equivalent | — |
| 39 | Error-log/activity list per send | ✅ | ⚠️ | last error stored; **per-attempt history** missing | P1 |
| 40 | User management / roles | (ERP Core) | ✅ | TenantUser owner/manager/staff ✔ | — |
| 41 | Permission templates | (ERP Core) | ⚠️ | no template editor | P3 |

**Coverage today ≈ 60% by feature count, ~90% on the FBR-critical path.** The big real-deal holes: **Suppliers/Purchases (#17/18/24/25)**, **POS closing & POS reports (#28)**, **return-invoice enforcement (#32)**, **Tax Profile depth (#2)**, **Settings depth (#3)**.

---

## STEP 3 — Implementation plan (build order)

**Batch A — Foundation (backend models + migrations)**
1. `Supplier` + `PurchaseInvoice`(+items) + AP/GL postings + purchase↔stock link (`stock_entry` reference) — models, serializers, viewsets
2. TaxProfile: add `enabled`, `fed_rate`, `further_basis`, `extra_basis`, `fed_basis`, `manual_basis`, `requires_fixed_notified`, `requires_sro_fields`, `default_sro_schedule`, `default_sro_item` + migrate + **fed → extraTax** mapping in `_compute_line`/payload
3. FBRSettings: add `auto_send_pos_on_submit`, `apply_tax_withholding_on_pos`, `default_tax_profile`, `allow_item_level_tax_profile` (skip price-list link — no price lists; note), + `validate_before_submit`
4. Invoice: `source_invoice` FK + `return_reason` + capture `fbr_status_code/fbr_statuses/fbr_submission_time`; enforcement: return ⇒ requires source + payload `invoiceRefNo`
5. InvoiceItem: `batch`, `mfg_date`, `exp_date`; Item: `reorder_level`; SLE keeps as-is
6. FBR send-attempt log model (per send: response, status code, ok) + invoice response panel uses it
7. POS session: `POSSession`(open/close, opening cash, declared totals, closing totals, diffs) + `pos_sessions` endpoints + Closing Summary data

**Batch B — Pages/forms (UI, all sidebar-linked)**
8. **Suppliers** page (CRUD + opening balance + transactions)
9. **Purchases** page (list/new/detail: receive stock + AP + print)
10. Invoice form: source-invoice picker & reason on kind=return, batch/mfg/exp columns, scenario guidance pane + allowed-sale-type filter, tax profile auto-fill from defaults
11. POS: **Open/Close session** modal + history + Closing Summary view
12. Settings: expanded Tax Profile modal (FED etc.), expanded FBR settings form, validate-before-submit
13. Reports page: add tabs — Sales Detail, Sales by Group, Purchases Detail, Supplier-wise Purchases, Expenses Detail, Expense GL Dynamic, Stock Consumption, 4 POS reports, Account-detail TB, Customer/Supplier TB
14. Print: 3rd-schedule invoice layout variant (MRP cols), bank block + letterhead toggle, warranty slip
15. FBR Home: add **Usage Guide** page + link; Financial Dashboard tab on Accounting
16. QR dialog: add barcode image (fix interrupted edit)

**Batch C — permissions/polish**
17. Master write guards already (owner/manager); suppliers/purchases same; POS session close = manager
18. FBR send-attempt timeline UI

> Deferred intentionally (upstream-specific ERP glue, low value for our stack): payload mapping configurator doctypes (#30), Tax Rules & Withholding Category tables (#36), Warranty letterheads (#37), print-tax-label (#35) — will revisit if you want them.

---

## Verification rules (same as before)
Every batch ends with: `makemigrations+migrate`, API smoke (real created records printed), each new page compiled 200 and reachable from sidebar, and one real end-to-end run logged in chat.
