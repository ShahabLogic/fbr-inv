"use client";
import { useEffect, useState } from "react";
import { Plug, Plus, Webhook, Zap } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Modal, Select, Spinner, Switch, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";

const KINDS = [
  ["payment", "💳 Payment Gateway", "Stripe / Raast / bank acquirer — captures online card payments against invoices."],
  ["webhook", "🔔 Webhook", "Receives an HTTP POST whenever an invoice is submitted — wire Slack, n8n, Make, CRM."],
  ["sms", "📱 SMS Gateway", "Send invoice links via SMS to customers."],
  ["email", "✉️ Email Gateway", "Deliver printable invoices to inboxes."],
  ["custom", "🧩 Custom", "Any other integration keyed with an Authorization header."],
];

export default function IntegrationsPage() {
  const { company, toast } = useApp();
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const load = () => api.get("/integrations/").then(setRows).catch(() => setRows([]));
  useEffect(() => { if (company) { setRows(null); load(); } }, [company]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const startNew = (kind: string) => { setEditing(null); setForm({ kind, name: "", endpoint_url: "", auth_header: "Authorization", auth_value: "", enabled: true, fire_on_submit: kind === "webhook" }); setOpen(true); };
  const startEdit = (r: any) => { setEditing(r); setForm({ ...r, auth_value: "" }); setOpen(true); };

  const save = async () => {
    setBusy(true);
    const body: any = { ...form };
    if (!body.auth_value) delete body.auth_value;
    body.config = body.config || {};
    try {
      if (editing) await api.patch(`/integrations/${editing.id}/`, body);
      else await api.post("/integrations/", body);
      toast("Integration saved");
      setOpen(false);
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  const connected = (rows || []).map((r) => r.kind);
  const [tab, setTab] = useState("Connections");
  const [logs, setLogs] = useState<any[]>([]);
  const [testing, setTesting] = useState(0);

  const loadLogs = () => api.get("/integration-logs/").then(setLogs).catch(() => {});
  useEffect(() => { if (company && tab === "Call Logs") loadLogs(); }, [tab, company]);

  const test = async (r: any) => {
    setTesting(r.id);
    try {
      const res = await api.post(`/integrations/${r.id}/test_call/`);
      toast(res.ok ? `✅ ${r.endpoint_url} answered ${res.status}` : `Endpoint failed (${res.status || res.error || "network"})`, res.ok ? "ok" : "err");
      if (tab === "Call Logs") loadLogs();
    } catch (e: any) { toast(e.message, "err"); }
    setTesting(0);
  };

  return (
    <div className="space-y-5">
      <Banner kind="info">Gateway credentials are stored <b>per workspace</b>. Update tokens anytime — webhooks fire on invoice submission with the full invoice payload.</Banner>
      <Tabs tabs={["Connections", "Call Logs"]} active={tab} onChange={setTab} />

      {tab === "Call Logs" ? (
        <DataTable cols={[
          { key: "created_at", label: "When", render: (l: any) => <span className="text-[var(--muted)] text-[12.5px]">{new Date(l.created_at).toLocaleString("en-PK")}</span> },
          { key: "integration", label: "Integration", render: (l: any) => <div><div className="font-bold">{l.integration}</div><div className="text-[11px] text-[var(--muted)] capitalize">{l.kind}</div></div> },
          { key: "event", label: "Event", render: (l: any) => <code className="text-[12px] text-[var(--accent)]">{l.event}</code> },
          { key: "status", label: "HTTP", render: (l: any) => <b className={l.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"}>{l.status || "timeout"}</b> },
          { key: "ok", label: "Result", render: (l: any) => <Badge color={l.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"}>{l.ok ? "delivered" : "failed"}</Badge> },
        ]} rows={logs} searchKeys={["integration", "event"]} />
      ) : (
      <>
      <div className="grid md:grid-cols-3 xl:grid-cols-5 gap-3">
        {KINDS.map(([k, title, desc]) => (
          <Card key={k} hover className="flex flex-col">
            <div className="font-bold text-[14px]">{title}</div>
            <p className="text-[12px] text-[var(--muted)] mt-1.5 flex-1">{desc}</p>
            <div className="mt-3">
              {connected.includes(k) ? <Badge color="text-[var(--ok)]">● Connected ×{connected.filter((x) => x === k).length}</Badge> : (
                <Btn variant="outline" size="sm" onClick={() => startNew(k)}><Plus size={13} /> Connect</Btn>
              )}
            </div>
          </Card>
        ))}
      </div>

      {!rows ? <Spinner /> : (
        <DataTable cols={[
          { key: "kind", label: "Type", render: (r) => <Badge className="capitalize">{r.kind}</Badge> },
          { key: "name", label: "Name", render: (r) => <span className="font-bold">{r.name}</span> },
          { key: "endpoint_url", label: "Endpoint", render: (r) => <span className="font-mono text-[11.5px] text-[var(--muted)] truncate max-w-[260px] inline-block align-middle">{r.endpoint_url}</span> },
          { key: "auth_value_set", label: "Secret", render: (r) => r.auth_value_set ? <Badge color="text-[var(--ok)]">● set</Badge> : <span className="text-[var(--muted)] text-[12px]">none</span> },
          { key: "fire_on_submit", label: "On Submit", render: (r) => r.fire_on_submit ? <Badge color="text-[var(--accent)]">fires</Badge> : "—" },
          { key: "enabled", label: "Status", render: (r) => <Badge color={r.enabled ? "text-[var(--ok)]" : "text-[var(--muted)]"}>{r.enabled ? "Enabled" : "Disabled"}</Badge> },
          { key: "t", label: "Test", render: (r) => (
            <Btn size="sm" variant="outline" loading={testing === r.id}
              onClick={(e) => { e?.stopPropagation?.(); test(r); }}><Zap size={13} /> Ping</Btn>
          ) },
        ]} rows={rows} onRow={startEdit} searchKeys={["name", "endpoint_url", "kind"]} />
      )}
      </>)}

      <Modal open={open} onClose={() => setOpen(false)} title={<span className="flex items-center gap-2"><Plug size={17} className="text-[var(--primary)]" /> {editing ? "Edit integration" : "Connect integration"}</span>}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select value={form.kind || "payment"} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Name *"><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Stripe Live" /></Field>
          </div>
          <Field label="Endpoint URL *"><Input value={form.endpoint_url || ""} onChange={(e) => setForm({ ...form, endpoint_url: e.target.value })} placeholder="https://hooks.slack.com/services/…" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Auth header"><Input value={form.auth_header || ""} onChange={(e) => setForm({ ...form, auth_header: e.target.value })} placeholder="Authorization" /></Field>
            <Field label="Auth value (secret)" hint="Leave blank to keep existing"><Input type="password" value={form.auth_value || ""} onChange={(e) => setForm({ ...form, auth_value: e.target.value })} placeholder="Bearer sk_live_…" /></Field>
          </div>
          <div className="flex gap-6">
            <Switch checked={!!form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} label="Enabled" />
            <Switch checked={!!form.fire_on_submit} onChange={(v) => setForm({ ...form, fire_on_submit: v })} label="Fire on invoice submit" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn onClick={save} loading={busy} disabled={!form.name || !form.endpoint_url}>Save</Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
