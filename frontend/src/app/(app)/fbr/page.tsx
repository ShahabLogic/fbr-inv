"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, Database, Settings2, Eye } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Modal, Select, Spinner, Switch, Tabs } from "@/components/ui";
import { Filters, FilterState, emptyFilters, filtersToParams } from "@/components/Filters";
import type { FBRMasters, FBRSettings, Invoice } from "@/lib/types";

export default function FBRCenterPage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState("Send Queue");
  const [masters, setMasters] = useState<FBRMasters | null>(null);
  const [settings, setSettings] = useState<FBRSettings | null>(null);
  const [form, setForm] = useState<any>({});
  const [tokens, setTokens] = useState({ sandbox_token: "", production_token: "" });
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [hsQ, setHsQ] = useState("");
  const [respView, setRespView] = useState<Invoice | null>(null);
  const [busy, setBusy] = useState("");

  const [taxProfiles, setTaxProfiles] = useState<any[]>([]);

  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });

  const load = async () => {
    const [m, s, i, tp] = await Promise.all([api.get("/fbr/masters/?limit=300"), api.get("/fbr/settings/"), api.get(`/invoices/${filtersToParams(filters)}`), api.get("/tax-profiles/")]);
    setMasters(m);
    setSettings(s);
    setForm(s);
    setInvoices(i.results || i || []);
    setTaxProfiles(tp || []);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company, filters]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const save = async () => {
    setBusy("settings");
    try {
      const body: any = { ...form };
      if (tokens.sandbox_token) body.sandbox_token = tokens.sandbox_token;
      if (tokens.production_token) body.production_token = tokens.production_token;
      await api.patch("/fbr/settings/", body);
      toast("FBR settings saved");
      setTokens({ sandbox_token: "", production_token: "" });
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };

  const send = async (inv: Invoice) => {
    setBusy(`send-${inv.id}`);
    try {
      const r = await api.post(`/invoices/${inv.id}/send_to_fbr/`);
      if (r.ok) toast(`✅ ${inv.name} → FBR # ${r.fbr?.invoiceNumber}`);
      else toast(`FBR rejected ${inv.name}: ${r.fbr?.validationResponse?.error || r.fbr?.fault?.message || "see response"}`, "err");
    } catch (e: any) { toast(e.message, "err"); }
    await load();
    setBusy("");
  };

  if (!masters || !settings) return <Spinner label="Loading FBR center…" />;

  const pending = invoices.filter((i) => ["submitted", "paid", "partly_paid"].includes(i.status) && !i.fbr_invoice_number);
  const sent = invoices.filter((i) => i.fbr_invoice_number);
  const failed = invoices.filter((i) => i.fbr_error && !i.fbr_invoice_number);

  return (
    <div className="space-y-5">
      <Banner kind="info">
        <b>FBR Digital Invoicing (PRAL gateway)</b> — posts signed payloads to <code className="text-[12px]">gw.fbr.gov.pk/di_data/v1/di/postinvoicedata[_sb]</code> with your Bearer token. Sandbox tokens are issued via the FBR e-portal.
      </Banner>
      <Tabs tabs={["Send Queue", "Settings", "Reference Masters"]} active={tab} onChange={setTab} />

      {tab === "Send Queue" ? (
        <div className="space-y-4">
          <Filters value={filters} onChange={setFilters} showSearch={false} />
          <div className="grid grid-cols-3 gap-4">
            <Card><div className="text-[12px] font-semibold text-[var(--muted)] uppercase">Ready To Send</div><div className="text-[28px] font-extrabold text-[var(--warn)]">{pending.length}</div></Card>
            <Card><div className="text-[12px] font-semibold text-[var(--muted)] uppercase">Accepted By FBR</div><div className="text-[28px] font-extrabold text-[var(--ok)]">{sent.length}</div></Card>
            <Card><div className="text-[12px] font-semibold text-[var(--muted)] uppercase">Failed</div><div className="text-[28px] font-extrabold text-[var(--danger)]">{failed.length}</div></Card>
          </div>
          <Card className="!p-0 overflow-hidden">
            <table className="w-full tbl text-sm">
              <thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Total</th><th>FBR Status</th><th className="!text-right">Action</th></tr></thead>
              <tbody>
                {[...pending, ...sent].map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-bold cursor-pointer" onClick={() => router.push(`/invoices/${inv.id}`)}>{inv.name}</td>
                    <td>{inv.customer_name}</td>
                    <td className="text-[var(--muted)]">{fmt.date(inv.posting_date)}</td>
                    <td className="font-semibold">{fmt.money(inv.grand_total)}</td>
                    <td>
                      {inv.fbr_invoice_number ? <Badge color="text-[var(--ok)]">#{inv.fbr_invoice_number}</Badge>
                        : inv.fbr_error ? <Badge color="text-[var(--danger)]">Failed</Badge>
                        : <Badge color="text-[var(--warn)]">Pending</Badge>}
                    </td>
                    <td className="!text-right space-x-2 whitespace-nowrap">
                      {inv.fbr_response ? <Btn size="sm" variant="ghost" onClick={() => setRespView(inv)}><Eye size={13} /> Response</Btn> : null}
                      {!inv.fbr_invoice_number ? <Btn size="sm" variant="outline" onClick={() => send(inv)} loading={busy === `send-${inv.id}`}><CloudUpload size={13} /> Send</Btn> : null}
                    </td>
                  </tr>
                ))}
                {pending.length + sent.length === 0 ? (
                  <tr><td colSpan={6} className="text-center text-[var(--muted)] py-10">No submitted invoices yet — submit an invoice first.</td></tr>
                ) : null}
              </tbody>
            </table>
          </Card>
        </div>
      ) : null}

      {tab === "Settings" ? (
        <Card className="max-w-3xl">
          <div className="flex items-center gap-2 mb-5"><Settings2 size={18} className="text-[var(--primary)]" /><h3 className="font-extrabold text-[16px]">Gateway Settings — {company?.name}</h3></div>
          <div className="space-y-5">
            <Switch checked={!!form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} label="Enable FBR integration for this workspace" />
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Integration type">
                <Select value={form.integration_type || "sandbox"} onChange={(e) => setForm({ ...form, integration_type: e.target.value })}>
                  <option value="sandbox">Sandbox (testing)</option>
                  <option value="production">Production (live)</option>
                </Select>
              </Field>
              <Field label="Seller business name (on FBR payload)"><Input value={form.seller_business_name || ""} onChange={(e) => setForm({ ...form, seller_business_name: e.target.value })} placeholder={company?.name} /></Field>
              <Field label="Sandbox API URL"><Input value={form.sandbox_api_url || ""} onChange={(e) => setForm({ ...form, sandbox_api_url: e.target.value })} /></Field>
              <Field label="Production API URL"><Input value={form.production_api_url || ""} onChange={(e) => setForm({ ...form, production_api_url: e.target.value })} /></Field>
              <Field label={`Sandbox token ${form.sandbox_token_set ? "✅ set" : "— not set"}`} hint="Leave blank to keep existing">
                <Input type="password" value={tokens.sandbox_token} onChange={(e) => setTokens({ ...tokens, sandbox_token: e.target.value })} placeholder="Bearer token from FBR e-portal" /></Field>
              <Field label={`Production token ${form.production_token_set ? "✅ set" : "— not set"}`}>
                <Input type="password" value={tokens.production_token} onChange={(e) => setTokens({ ...tokens, production_token: e.target.value })} placeholder="Bearer token (live)" /></Field>
            </div>
            <Switch checked={!!form.auto_send_on_submit} onChange={(v) => setForm({ ...form, auto_send_on_submit: v })} label="Auto-send invoice to FBR when it is submitted" />
            <div className="border-t border-[var(--border)] pt-4">
              <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--muted)] mb-3">POS behaviour</div>
              <div className="grid md:grid-cols-2 gap-2.5">
                <Switch checked={!!form.ssl_applied} onChange={(v) => setForm({ ...form, ssl_applied: v })} label="SSL applied (FBR POS certificate installed)" />
                <Switch checked={!!form.auto_send_pos_on_submit} onChange={(v) => setForm({ ...form, auto_send_pos_on_submit: v })} label="Auto-send POS sales to FBR on checkout" />
                <Switch checked={!!form.apply_tax_withholding_on_pos} onChange={(v) => setForm({ ...form, apply_tax_withholding_on_pos: v })} label="Apply tax withholding on POS" />
              </div>
            </div>
            <div className="border-t border-[var(--border)] pt-4">
              <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--muted)] mb-3">Tax engine defaults</div>
              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Default tax profile">
                  <Select value={form.default_tax_profile || ""} onChange={(e) => setForm({ ...form, default_tax_profile: e.target.value || null })}>
                    <option value="">— none —</option>
                    {taxProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </Field>
                <Field label="Retail price source">
                  <Select value={form.retail_price_source || "retail_price"} onChange={(e) => setForm({ ...form, retail_price_source: e.target.value })}>
                    <option value="retail_price">Item Retail Price / MRP</option>
                    <option value="sale_price">Item Sale Price</option>
                    <option value="manual">Manual Entry</option>
                  </Select>
                </Field>
                <div className="space-y-2.5 pt-1">
                  <Switch checked={!!form.validate_before_submit} onChange={(v) => setForm({ ...form, validate_before_submit: v })} label="Validate before FBR submit" />
                  <Switch checked={!!form.allow_item_level_tax_profile} onChange={(v) => setForm({ ...form, allow_item_level_tax_profile: v })} label="Allow item-level tax profile" />
                </div>
              </div>
            </div>
            <Banner kind="warn">Credentials are stored per-workspace. In production, connect KMS/vault-managed secrets via the Integrations page.</Banner>
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <Btn variant="ghost" size="sm" title="Fill the upstream FBR-Pakistan app defaults (single POS profile), then Save"
                onClick={() => { setForm({ ...form, ssl_applied: true, auto_send_pos_on_submit: true, validate_before_submit: true, allow_item_level_tax_profile: true, retail_price_source: "retail_price" }); toast("Upstream defaults applied — review & Save"); }}>
                Import POS defaults
              </Btn>
              <Btn onClick={save} loading={busy === "settings"}>Save settings</Btn>
            </div>
          </div>
        </Card>
      ) : null}

      {tab === "Reference Masters" ? <MastersBrowser /> : null}

      <Modal open={!!respView} onClose={() => setRespView(null)} title={`FBR pipeline — ${respView?.name}`} wide>
        <pre className="text-[11.5px] bg-[var(--bg-soft)] border border-[var(--border)] rounded-[10px] p-3 overflow-auto max-h-[55vh]">{respView ? JSON.stringify(respView.fbr_response, null, 2) : ""}</pre>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------- Reference Masters — full CRUD
   Mirrors the upstream FBR-Pakistan app's 9 doctypes, but editable:
   every row can be created, edited, or deleted (role: owner/manager). */

const MASTER_DEFS = [
  { slug: "hs-codes", title: "HS Codes", fields: [{ key: "code", label: "HS Code", req: true }, { key: "detail", label: "Description" }] },
  { slug: "scenarios", title: "Scenario IDs", fields: [{ key: "scenario_id", label: "Scenario ID", req: true }, { key: "detail", label: "Description" }] },
  { slug: "sale-types", title: "Sale Types", fields: [{ key: "name", label: "Sale Type", req: true }] },
  { slug: "uoms", title: "UoMs", fields: [{ key: "name", label: "UoM", req: true }] },
  { slug: "tax-payer-types", title: "Tax Payer Types", fields: [{ key: "name", label: "Payer Type", req: true }] },
  { slug: "buyer-provinces", title: "Buyer Provinces", fields: [{ key: "name", label: "Province", req: true }] },
  { slug: "sro-schedules", title: "SRO Schedule Nos", fields: [{ key: "name", label: "SRO Schedule", req: true }] },
  { slug: "sro-items", title: "SRO Item Serials", fields: [{ key: "name", label: "SRO Item SNo", req: true }] },
  { slug: "invoice-types", title: "Invoice Types", fields: [{ key: "name", label: "Invoice Type", req: true }] },
];

function MastersBrowser() {
  const { company, toast } = useApp();
  const [active, setActive] = useState("hs-codes");
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const def = MASTER_DEFS.find((d) => d.slug === active)!;

  const load = () => api.get(`/masters/${active}/?limit=2000`).then(setRows).catch(() => setRows([]));
  useEffect(() => { if (company) { setRows([]); load(); } }, [company, active]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company, active]);

  const filterLl = q.toLowerCase();
  const visible = rows.filter((r) => !filterLl || JSON.stringify(r).toLowerCase().includes(filterLl)).slice(0, 400);

  const save = async () => {
    setBusy(true);
    try {
      if (form.id) await api.patch(`/masters/${active}/${form.id}/`, form);
      else await api.post(`/masters/${active}/`, form);
      toast(form.id ? "Master row updated" : "Master row created");
      setForm(null);
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  const del = async (r: any) => {
    if (!confirm(`Delete “${r.name || r.code || r.scenario_id}”?`)) return;
    try { await api.del(`/masters/${active}/${r.id}/`); toast("Deleted"); load(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const labelOf = (r: any) => r.code ? `${r.code} — ${r.detail || ""}` : r.scenario_id ? `${r.scenario_id} — ${r.detail || ""}` : r.name;

  return (
    <div className="grid lg:grid-cols-[220px_1fr] gap-4 items-start">
      <Card className="!p-2 space-y-1 sticky top-[84px]">
        {MASTER_DEFS.map((d) => (
          <button key={d.slug} onClick={() => { setActive(d.slug); setQ(""); setForm(null); }}
            className={`w-full text-left px-3 py-2.5 rounded-[10px] text-[13px] font-semibold transition ${active === d.slug ? "grad-primary text-white" : "text-[var(--muted)] hover:bg-[var(--card-2)] hover:text-[var(--text)]"}`}>
            {d.title}
          </button>
        ))}
      </Card>

      <div className="space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div>
            <h3 className="font-extrabold text-[16px]">{def.title}</h3>
            <p className="text-[12px] text-[var(--muted)]">{rows.length} rows · full CRUD — edits are global reference data (shared across the install, like the upstream ERPNext app)</p>
          </div>
          <div className="ml-auto flex gap-2">
            <Input className="!w-52 !py-2" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
            <Btn onClick={() => setForm(Object.fromEntries(def.fields.map((f) => [f.key, ""])))}>+ Add {def.title}</Btn>
          </div>
        </div>
        <Card className="!p-0 overflow-hidden">
          <table className="w-full tbl text-sm">
            <thead>
              <tr>
                {def.fields.map((f) => <th key={f.key}>{f.label}</th>)}
                <th className="!text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} onClick={() => setForm({ ...r })}>
                  {def.fields.map((f) => (
                    <td key={f.key} className="text-[13px]">
                      {f.key === def.fields[0].key ? <span className="font-semibold font-mono text-[var(--accent)]">{r[f.key]}</span> : <span className="text-[var(--muted)]">{r[f.key] || "—"}</span>}
                    </td>
                  ))}
                  <td className="!text-right">
                    <Btn size="sm" variant="ghost" onClick={(e) => { e?.stopPropagation?.(); setForm({ ...r }); }}>Edit</Btn>
                    <Btn size="sm" variant="danger" onClick={(e) => { e?.stopPropagation?.(); del(r); }}>Delete</Btn>
                  </td>
                </tr>
              ))}
              {visible.length === 0 ? <tr><td colSpan={def.fields.length + 1} className="text-center text-[var(--muted)] py-10">No rows found.</td></tr> : null}
            </tbody>
          </table>
          {rows.length > 400 ? <div className="px-4 py-2 text-[11px] text-[var(--muted)] border-t border-[var(--border)]">Showing first 400 of {rows.length} rows — use search to narrow.</div> : null}
        </Card>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? `Edit ${def.title}` : `New ${def.title}`}>
        {form ? (
          <div className="space-y-4">
            {def.fields.map((f) => (
              <Field key={f.key} label={f.label + (f.req ? " *" : "")}>
                <Input value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              </Field>
            ))}
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setForm(null)}>Cancel</Btn>
              <Btn onClick={save} loading={busy} disabled={def.fields.filter((f) => f.req).some((f) => !form[f.key])}>{form.id ? "Save changes" : "Create"}</Btn>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

