"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Btn, Field, Input, Modal, Select, Spinner, Switch } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, applyActiveFilter } from "@/components/Filters";
import type { Customer, FBRMasters } from "@/lib/types";

export default function CustomersPage() {
  const { company, toast } = useApp();
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [masters, setMasters] = useState<FBRMasters | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });

  const load = async () => {
    const [c, m] = await Promise.all([api.get("/customers/"), api.get("/fbr/masters/?limit=100")]);
    setRows(c); setMasters(m);
  };
  useEffect(() => { if (company) { setRows(null); load().catch(() => setRows([])); } }, [company]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    let r: any[] = [...rows];
    if (filters.search) { const q = filters.search.toLowerCase(); r = r.filter((x) => [x.name, x.tax_id, x.phone, x.email].some((v) => v?.toLowerCase().includes(q))); }
    r = applyActiveFilter(r, filters.isActive);
    return r;
  }, [rows, filters]);

  const blank = { name: "", tax_id: "", tax_payer_type: "", buyer_province: "", address: "", phone: "", email: "", opening_balance: "0", is_active: true };
  const startNew = () => { setEditing(null); setForm(blank); setOpen(true); };
  const startEdit = (r: Customer) => {
    setEditing(r);
    setForm({ name: r.name, tax_id: r.tax_id || "", tax_payer_type: r.tax_payer_type || "", buyer_province: r.buyer_province || "", address: r.address || "", phone: r.phone || "", email: r.email || "", is_active: r.is_active });
    setOpen(true);
  };

  const save = async () => {
    setBusy(true);
    const body = { ...form, tax_payer_type: form.tax_payer_type || null, buyer_province: form.buyer_province || null };
    try {
      if (editing) await api.patch(`/customers/${editing.id}/`, body);
      else await api.post("/customers/", body);
      toast(editing ? "Customer updated" : "Customer created");
      setOpen(false);
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  if (!rows || !masters) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">{filtered.length} of {rows.length} customers · NTN/CNIC auto-copied to invoices for FBR</p>
        <Btn onClick={startNew}><Plus size={16} /> New Customer</Btn>
      </div>

      <Filters value={filters} onChange={setFilters} showSearch showActive showStatus={false} />

      <DataTable cols={[
        { key: "name", label: "Customer", render: (r) => <div><div className="font-bold">{r.name}</div><div className="text-[11px] text-[var(--muted)]">{r.phone || r.email || "—"}</div></div> },
        { key: "tax_id", label: "NTN / CNIC", render: (r) => <span className="font-mono text-[12.5px]">{r.tax_id || "—"}</span> },
        { key: "tax_payer_type_name", label: "Payer Type" },
        { key: "buyer_province_name", label: "Province" },
        { key: "address", label: "Address", render: (r) => <span className="text-[12.5px] text-[var(--muted)]">{r.address || "—"}</span> },
        { key: "id", label: <div className="text-right">Ledger</div>, render: (r) => (
          <div className="text-right" onClick={(e) => e.stopPropagation()}>
            <Link href={`/ledger?party=customer:${r.id}`}><Btn variant="ghost" size="sm" title="Party ledger"><BookOpen size={14} /></Btn></Link>
          </div>
        ) },
      ]} rows={filtered} onRow={startEdit} searchKeys={[]} exportUrl="/export/customers/" />

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Customer" : "New Customer"} wide>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Name *"><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="NTN / CNIC" hint="7 digits (NTN) or 13 digits (CNIC)"><Input value={form.tax_id || ""} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} placeholder="1234567 / 3520212345678" /></Field>
          <Field label="Tax Payer Type (FBR)">
            <Select value={form.tax_payer_type || ""} onChange={(e) => setForm({ ...form, tax_payer_type: e.target.value })}>
              <option value="">—</option>
              {masters.tax_payer_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Province (FBR)">
            <Select value={form.buyer_province || ""} onChange={(e) => setForm({ ...form, buyer_province: e.target.value })}>
              <option value="">—</option>
              {masters.buyer_provinces.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Phone"><Input value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Address" className="md:col-span-2"><Input value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          {!editing ? <Field label="Opening balance (receivable)"><Input type="number" step="any" value={form.opening_balance || ""} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} /></Field> : null}
          <div className="flex items-end pb-1"><Switch checked={!!form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Active" /></div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
          <Btn onClick={save} loading={busy} disabled={!form.name}>{editing ? "Save changes" : "Create customer"}</Btn>
        </div>
      </Modal>
    </div>
  );
}
