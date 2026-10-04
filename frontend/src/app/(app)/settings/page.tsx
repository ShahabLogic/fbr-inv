"use client";
import { useEffect, useState } from "react";
import { Building2, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Spinner, Switch, Tabs } from "@/components/ui";
import { Select, Modal } from "@/components/ui";

const BASIS_OPTS: [string, string][] = [
  ["sales_value", "Sales value"],
  ["retail_price", "Retail price (MRP) × qty"],
  ["fixed_notified", "Fixed / notified value"],
  ["manual", "Manual taxable value"],
];

export default function SettingsPage() {
  const { company, refreshMe, toast, me, setCompany } = useApp();
  const [tab, setTab] = useState("Company");
  const [co, setCo] = useState<any>(null);
  const [member, setMember] = useState({ username: "", role: "staff" });
  const [busy, setBusy] = useState("");

  const load = () => { if (company) api.get(`/companies/${company.id}/`).then(setCo).catch(() => {}); };
  useEffect(() => { load(); }, [company]);

  const save = async () => {
    setBusy("co");
    try {
      await api.patch(`/companies/${company!.id}/`, {
        name: co.name, abbr: co.abbr, business_name: co.business_name, ntn_cnic: co.ntn_cnic,
        bank_details: co.bank_details || "", letterhead_text: co.letterhead_text || "",
        plain_invoice_default: !!co.plain_invoice_default,
        province: co.province, address: co.address, phone: co.phone, invoice_prefix: co.invoice_prefix, logo_text: co.logo_text,
      });
      await refreshMe();
      toast("Company profile saved");
    } catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };

  const addMember = async () => {
    setBusy("member");
    try {
      await api.post(`/companies/${company!.id}/add_member/`, member);
      toast("Member added");
      setMember({ username: "", role: "staff" });
      load();
      await refreshMe();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };

  if (!co || !company) return <Spinner />;
  const canEdit = ["owner", "manager"].includes(company.role);

  return (
    <div className="space-y-5 max-w-4xl">
      <Tabs tabs={["Company", "Team & Roles", "Tax Profiles"]} active={tab} onChange={setTab} />

      {tab === "Company" ? (
        <Card>
          <div className="flex items-center gap-2 mb-5"><Building2 size={18} className="text-[var(--primary)]" /><h3 className="font-extrabold">Company Profile</h3>
            <Badge>{company.role}</Badge>
            {!canEdit ? <span className="text-[12px] text-[var(--warn)]">view-only — ask an owner/manager to edit</span> : null}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Company name"><Input value={co.name} disabled={!canEdit} onChange={(e) => setCo({ ...co, name: e.target.value })} /></Field>
            <Field label="Abbreviation"><Input value={co.abbr} disabled={!canEdit} onChange={(e) => setCo({ ...co, abbr: e.target.value })} /></Field>
            <Field label="Business name (FBR seller)"><Input value={co.business_name || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, business_name: e.target.value })} /></Field>
            <Field label="NTN / CNIC (FBR)"><Input value={co.ntn_cnic || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, ntn_cnic: e.target.value })} /></Field>
            <Field label="Province"><Input value={co.province || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, province: e.target.value })} /></Field>
            <Field label="Invoice prefix" hint={`e.g. ${co.invoice_prefix}-2026-00001`}><Input value={co.invoice_prefix || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, invoice_prefix: e.target.value })} /></Field>
            <Field label="Logo text (2 chars)"><Input value={co.logo_text || ""} maxLength={2} disabled={!canEdit} onChange={(e) => setCo({ ...co, logo_text: e.target.value })} /></Field>
            <Field label="Phone"><Input value={co.phone || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, phone: e.target.value })} /></Field>
            <Field label="Address" className="md:col-span-2"><Input value={co.address || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, address: e.target.value })} /></Field>
            <Field label="Letterhead strap (invoice print)" hint="Shown under the company name when the Letterhead toggle is on"><Input value={co.letterhead_text || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, letterhead_text: e.target.value })} placeholder="e.g. MM Alam Road, Lahore · 042-35770000 · GST Reg. 1234567" /></Field>
            <Field label="Bank details block (invoice print)" hint="Shown in the totals area when the Bank toggle is on"><Input value={co.bank_details || ""} disabled={!canEdit} onChange={(e) => setCo({ ...co, bank_details: e.target.value })} placeholder="e.g. MCB Bank · IBAN PK36MCBL… · Title: Demo Retail Co (Pvt) Ltd" /></Field>
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3">
            <Switch checked={!!co.plain_invoice_default} onChange={(v) => setCo({ ...co, plain_invoice_default: v })} disabled={!canEdit} />
            <div>
              <div className="text-[13px] font-bold">Without sales tax by default (plain invoices)</div>
              <div className="text-[11.5px] text-[var(--muted)]">For businesses that don't use FBR at all — every new invoice & POS sale starts in plain mode (no taxes, no FBR scenario/type, no send-to-FBR). Can still be toggled per invoice.</div>
            </div>
          </div>
          {canEdit ? <div className="flex justify-end mt-5"><Btn onClick={save} loading={busy === "co"}>Save profile</Btn></div> : null}
        </Card>
      ) : null}

      {tab === "Team & Roles" ? (
        <Card>
          <h3 className="font-extrabold mb-4">Workspace members</h3>
          <div className="space-y-2.5 mb-6">
            {co.members.map((m: any) => (
              <div key={m.id} className="flex items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3">
                <div className="w-9 h-9 rounded-full grad-primary text-white grid place-items-center text-[13px] font-extrabold">{m.username.slice(0, 2).toUpperCase()}</div>
                <div className="font-bold">{m.username}</div>
                {m.is_default ? <Badge color="text-[var(--accent)]">default</Badge> : null}
                <Badge className="ml-auto capitalize">{m.role}</Badge>
              </div>
            ))}
          </div>
          {canEdit ? (
            <>
            <div className="grid md:grid-cols-3 gap-3 mb-4">
              {[
                ["Cashier", "staff", "POS terminal, sessions, own invoices only"],
                ["Store & Buying", "staff", "inventory, stock entries, purchases"],
                ["Manager", "manager", "settings, FBR gateway, masters, reports"],
              ].map(([t, role, d]) => (
                <button key={t as string} onClick={() => setMember({ ...member, role: role as string })}
                  className={`text-left rounded-[10px] border p-3 transition-colors ${member.role === role ? "border-[var(--primary)] bg-[var(--primary)]/5" : "border-[var(--border)] bg-[var(--bg-soft)] hover:border-[var(--primary)]/50"}`}>
                  <div className="text-[12.5px] font-extrabold">{t} <span className="text-[10px] font-bold text-[var(--primary)] uppercase ml-1">{role}</span></div>
                  <div className="text-[11.5px] text-[var(--muted)] mt-0.5">{d}</div>
                </button>
              ))}
            </div>
            <div className="flex items-end gap-3 pt-4 border-t border-[var(--border)]">
              <Field label="Add member by username"><Input value={member.username} onChange={(e) => setMember({ ...member, username: e.target.value })} placeholder="existing user username" /></Field>
              <Field label="Role">
                <select className="input" value={member.role} onChange={(e) => setMember({ ...member, role: e.target.value })}>
                  <option value="staff">Staff (create invoices & POS)</option>
                  <option value="manager">Manager (edit settings)</option>
                  <option value="owner">Owner</option>
                </select>
              </Field>
              <Btn onClick={addMember} loading={busy === "member"} disabled={!member.username}><UserPlus size={15} /> Add</Btn>
            </div>
            </>
          ) : <Banner kind="warn">Only owners/managers can invite members.</Banner>}
          <p className="text-[12px] text-[var(--muted)] mt-4">Roles: <b>staff</b> operate POS & invoices · <b>manager</b> can change workspace & FBR settings · <b>owner</b> manages members.</p>
        </Card>
      ) : null}

      {tab === "Tax Profiles" ? <TaxProfilesTab /> : null}
    </div>
  );
}

function TaxProfilesTab() {
  const { company, toast } = useApp();
  const [rows, setRows] = useState<any[] | null>(null);
  const [saleTypes, setSaleTypes] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const [sroSchedules, setSroSchedules] = useState<any[]>([]);
  const [sroItems, setSroItems] = useState<any[]>([]);

  const load = () => Promise.all([api.get("/tax-profiles/"), api.get("/fbr/masters/?limit=50")])
    .then(([r, m]) => { setRows(r); setSaleTypes(m.sale_types); setSroSchedules(m.sro_schedules || []); setSroItems(m.sro_items || []); }).catch(() => setRows([]));
  useEffect(() => { if (company) { setRows(null); load(); } }, [company]);

  const BLANK = { name: "", enabled: true, basis: "sales_value", sales_tax_rate: 18, further_tax_rate: 0, extra_tax_rate: 0, fed_rate: 0,
    further_basis: "sales_value", extra_basis: "sales_value", fed_basis: "sales_value",
    requires_retail_price: false, requires_fixed_notified: false, requires_sro_fields: false,
    default_sro_schedule: "", default_sro_item: "", sale_type: "", description: "" };

  const startNew = () => { setEditing(null); setForm({ ...BLANK }); setOpen(true); };
  const startEdit = (p: any) => { setEditing(p); setForm({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, p[k] ?? BLANK[k as keyof typeof BLANK]])) }); setOpen(true); };

  const save = async () => {
    setBusy(true);
    try {
      const body = { ...form, sale_type: form.sale_type || null, default_sro_schedule: form.default_sro_schedule || null, default_sro_item: form.default_sro_item || null };
      if (editing) await api.patch(`/tax-profiles/${editing.id}/`, body);
      else await api.post("/tax-profiles/", body);
      toast("Tax profile saved");
      setOpen(false);
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  const BASIS_LBL: Record<string, string> = { sales_value: "Sales value", retail_price: "Retail price (MRP) × qty", fixed_notified: "Fixed / notified value" };

  if (!rows) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-[var(--muted)]">Profiles drive the tax math on every invoice line & POS sale.</p>
        <Btn onClick={startNew}>+ New Profile</Btn>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {rows.map((p) => (
          <Card key={p.id} hover onClick={() => startEdit(p)}>
            <div className="font-bold">{p.name}</div>
            <div className="mt-2 space-y-1 text-[13px] text-[var(--muted)]">
              <div>Basis: <b className="text-[var(--text)]">{BASIS_LBL[p.basis] || p.basis}</b></div>
              <div>Sales tax: <b className="text-[var(--accent)]">{p.sales_tax_rate}%</b>{p.fed_rate ? <> · FED: <b>{p.fed_rate}%</b></> : null}{p.further_tax_rate ? <> · Further: <b>{p.further_tax_rate}%</b></> : null}{p.extra_tax_rate ? <> · Extra: <b>{p.extra_tax_rate}%</b></> : null}{p.enabled === false ? <> · <span className="text-[var(--danger)] font-bold">disabled</span></> : null}</div>
              <div>Sale type: {p.sale_type_name || "—"}</div>
              <p className="text-[12px] pt-1">{p.description}</p>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${editing.name}` : "New Tax Profile"} wide>
        <div className="space-y-4">
          <Field label="Profile name *"><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tax base (FBR)">
              <Select value={form.basis} onChange={(e) => setForm({ ...form, basis: e.target.value })}>
                <option value="sales_value">Sales value</option>
                <option value="retail_price">3rd Schedule — retail price × qty</option>
                <option value="fixed_notified">Fixed / notified value</option>
                <option value="manual">Manual taxable value</option>
              </Select>
            </Field>
            <Field label="Sale Type (FBR)">
              <Select value={form.sale_type || ""} onChange={(e) => setForm({ ...form, sale_type: e.target.value })}>
                <option value="">—</option>
                {saleTypes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Sales tax %"><Input type="number" step="any" value={form.sales_tax_rate} onChange={(e) => setForm({ ...form, sales_tax_rate: Number(e.target.value) })} /></Field>
            <Field label="FED %"><Input type="number" step="any" value={form.fed_rate} onChange={(e) => setForm({ ...form, fed_rate: Number(e.target.value) })} /></Field>
            <Field label="Further tax %"><Input type="number" step="any" value={form.further_tax_rate} onChange={(e) => setForm({ ...form, further_tax_rate: Number(e.target.value) })} /></Field>
            <Field label="Extra tax %"><Input type="number" step="any" value={form.extra_tax_rate} onChange={(e) => setForm({ ...form, extra_tax_rate: Number(e.target.value) })} /></Field>
            <Field label="Further tax base"><Select value={form.further_basis} onChange={(e) => setForm({ ...form, further_basis: e.target.value })}>{BASIS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="Extra tax base"><Select value={form.extra_basis} onChange={(e) => setForm({ ...form, extra_basis: e.target.value })}>{BASIS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="FED base"><Select value={form.fed_basis} onChange={(e) => setForm({ ...form, fed_basis: e.target.value })}>{BASIS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="Default SRO schedule">
              <Select value={form.default_sro_schedule || ""} onChange={(e) => setForm({ ...form, default_sro_schedule: e.target.value })}>
                <option value="">—</option>
                {sroSchedules.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Default SRO item serial">
              <Select value={form.default_sro_item || ""} onChange={(e) => setForm({ ...form, default_sro_item: e.target.value })}>
                <option value="">—</option>
                {sroItems.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Switch checked={!!form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} label="Enabled (usable on invoice lines)" />
            <Switch checked={!!form.requires_retail_price} onChange={(v) => setForm({ ...form, requires_retail_price: v })} label="Requires retail price / MRP" />
            <Switch checked={!!form.requires_fixed_notified} onChange={(v) => setForm({ ...form, requires_fixed_notified: v })} label="Requires fixed / notified value" />
            <Switch checked={!!form.requires_sro_fields} onChange={(v) => setForm({ ...form, requires_sro_fields: v })} label="Requires SRO schedule & serial" />
          </div>
          <Field label="Description"><Input value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn onClick={save} loading={busy} disabled={!form.name}>Save profile</Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
