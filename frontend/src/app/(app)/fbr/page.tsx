"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, Database, Settings2, Eye } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Modal, Select, Spinner, Switch, Tabs } from "@/components/ui";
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

  const load = async () => {
    const [m, s, i] = await Promise.all([api.get("/fbr/masters/?limit=300"), api.get("/fbr/settings/"), api.get("/invoices/")]);
    setMasters(m);
    setSettings(s);
    setForm(s);
    setInvoices(i);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company]);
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
            <Banner kind="warn">Credentials are stored per-workspace. In production, connect KMS/vault-managed secrets via the Integrations page.</Banner>
            <div className="flex justify-end"><Btn onClick={save} loading={busy === "settings"}>Save settings</Btn></div>
          </div>
        </Card>
      ) : null}

      {tab === "Reference Masters" ? (
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="!p-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold"><Database size={15} className="text-[var(--primary)]" /> HS Codes</div>
              <Badge>{fmt.num(masters.hs_total)} total</Badge>
            </div>
            <div className="p-3 border-b border-[var(--border)]">
              <Input placeholder={`Search ${fmt.num(masters.hs_total)} HS codes…`} value={hsQ} onChange={(e) => setHsQ(e.target.value)} />
            </div>
            <div className="max-h-[320px] overflow-y-auto">
              {masters.hs_codes.filter((h) => !hsQ || h.code.includes(hsQ) || h.detail.toLowerCase().includes(hsQ.toLowerCase())).slice(0, 100).map((h) => (
                <div key={h.id} className="px-4 py-2 border-b border-[var(--border)] text-[12.5px] flex gap-3">
                  <span className="font-mono font-bold text-[var(--accent)] whitespace-nowrap">{h.code}</span>
                  <span className="text-[var(--muted)] truncate">{h.detail || "—"}</span>
                </div>
              ))}
            </div>
          </Card>
          <div className="grid gap-4">
            <MasterCard title="Scenarios" rows={masters.scenarios.map((s) => `${s.scenario_id} — ${s.detail}`)} />
            <div className="grid grid-cols-2 gap-4">
              <MasterCard title="Sale Types" rows={masters.sale_types.map((s) => s.name)} />
              <MasterCard title="UoMs" rows={masters.uoms.map((s) => s.name)} />
              <MasterCard title="Payer Types" rows={masters.tax_payer_types.map((s) => s.name)} />
              <MasterCard title="Buyer Provinces" rows={masters.buyer_provinces.map((s) => s.name)} />
              <MasterCard title="SRO Schedules" rows={masters.sro_schedule_nos.map((s) => s.name)} />
              <MasterCard title="SRO Item Serials" rows={masters.sro_item_snos.map((s) => s.name)} />
            </div>
          </div>
        </div>
      ) : null}

      <Modal open={!!respView} onClose={() => setRespView(null)} title={`FBR pipeline — ${respView?.name}`} wide>
        <pre className="text-[11.5px] bg-[var(--bg-soft)] border border-[var(--border)] rounded-[10px] p-3 overflow-auto max-h-[55vh]">{respView ? JSON.stringify(respView.fbr_response, null, 2) : ""}</pre>
      </Modal>
    </div>
  );
}

function MasterCard({ title, rows }: { title: string; rows: string[] }) {
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border)] font-bold text-[13px] flex justify-between items-center">{title}<Badge>{rows.length}</Badge></div>
      <div className="max-h-[160px] overflow-y-auto">
        {rows.map((r, i) => <div key={i} className="px-4 py-1.5 text-[12px] text-[var(--muted)] border-b border-[var(--border)] last:border-0">{r}</div>)}
      </div>
    </Card>
  );
}
