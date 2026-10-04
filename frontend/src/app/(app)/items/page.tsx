"use client";
import { useEffect, useMemo, useState } from "react";
import { Barcode, Plus } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Field, Input, Modal, Select, Spinner, Switch } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, applyStockAlert, applyActiveFilter } from "@/components/Filters";
import { Combobox } from "@/components/Combobox";
import type { FBRMasters, Item, TaxProfile } from "@/lib/types";

const EMOJIS = ["📦", "🧵", "🧼", "🥛", "🌾", "🛢️", "🍵", "🧥", "👟", "📱", "🍫", "☕", "🧃", "🍞", "🧀", "🪥", "💊", "📖", "🎧", "🔧"];

export default function ItemsPage() {
  const { company, toast } = useApp();
  const [rows, setRows] = useState<Item[] | null>(null);
  const [masters, setMasters] = useState<FBRMasters | null>(null);
  const [profiles, setProfiles] = useState<TaxProfile[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [groupModal, setGroupModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [open, setOpen] = useState(false);
  const [barcodeFor, setBarcodeFor] = useState<any>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState<any>(null);
  const [hsQ, setHsQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });

  const load = async () => {
    const [i, m, p, g] = await Promise.all([api.get("/items/"), api.get("/fbr/masters/?limit=200"), api.get("/tax-profiles/"), api.get("/item-groups/")]);
    setRows(i); setMasters(m); setProfiles(p); setGroups(g);
  };
  useEffect(() => { if (company) { setRows(null); load().catch(() => setRows([])); } }, [company]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    let r: any[] = [...rows];
    if (filters.search) { const q = filters.search.toLowerCase(); r = r.filter((x) => [x.name, x.code, x.hs_code_name].some((v) => v?.toLowerCase().includes(q))); }
    if (filters.group) r = r.filter((x) => String(x.group) === filters.group);
    r = applyStockAlert(r, filters.stockAlert, "stock_qty");
    r = applyActiveFilter(r, filters.isActive);
    return r;
  }, [rows, filters]);

  const blank = { code: "", name: "", group: "", uom: "", hs_code: "", sale_price: "", cost_price: "", retail_price: "", tax_profile: "", is_stock: true, image_emoji: "📦", is_active: true };

  const startEdit = (r: Item) => {
    setEditing(r);
    setForm({ code: r.code, name: r.name, group: r.group || "", uom: r.uom || "", hs_code: r.hs_code || "", sale_price: r.sale_price, cost_price: r.cost_price, retail_price: r.retail_price, tax_profile: r.tax_profile || "", is_stock: r.is_stock, image_emoji: r.image_emoji || "📦", is_active: r.is_active });
    setOpen(true);
  };
  const startNew = () => { setEditing(null); setForm({ ...blank, code: `SKU-${String((rows?.length || 0) + 1).padStart(3, "0")}` }); setOpen(true); };

  const save = async () => {
    setBusy(true);
    const body = { ...form, group: form.group || null, uom: form.uom || null, hs_code: form.hs_code || null, tax_profile: form.tax_profile || null };
    try {
      if (editing) await api.patch(`/items/${editing.id}/`, body);
      else await api.post("/items/", body);
      toast(editing ? "Item updated" : "Item created");
      setOpen(false);
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  const showBarcode = async (r: Item) => {
    const res = await api.get(`/items/${r.id}/barcode/`);
    setBarcodeFor({ ...res, name: r.name, price: r.sale_price });
  };

  if (!rows || !masters) return <Spinner />;

  const f = (list: { id: number; name?: string }[]) => list.map((x: any) => <option key={x.id} value={x.id}>{x.name || x.code}</option>);
  const profile = profiles.find((p) => String(p.id) === String(form?.tax_profile));

  const groupOpts = groups.map((g) => ({ id: g.id, label: g.name }));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-[var(--muted)]">{filtered.length} of {rows.length} items · barcodes auto-generated (CODE-128) · tax profiles drive invoice math</p>
        <Btn onClick={startNew}><Plus size={16} /> New Item</Btn>
      </div>

      <Filters value={filters} onChange={setFilters} showSearch showStock showActive showStatus={false}
        showGroup groupOptions={groupOpts} />

      <DataTable cols={[
        { key: "code", label: "Item", render: (r: Item) => <div className="flex items-center gap-2.5"><span className="text-xl">{r.image_emoji || "📦"}</span><div><div className="font-bold">{r.name}</div><div className="text-[11px] text-[var(--muted)]">{r.code} · {r.group_name || "General"}</div></div></div> },
        { key: "hs_code_name", label: "HS Code", render: (r) => r.hs_code_name || <span className="text-[var(--warn)] text-[12px]">⚠ missing</span> },
        { key: "tax_profile_name", label: "Tax Profile", render: (r) => <Badge>{r.tax_profile_name || "—"}</Badge> },
        { key: "sale_price", label: <div className="text-right">Sale Price</div>, render: (r) => <div className="text-right font-semibold">{fmt.money(r.sale_price)}</div> },
        { key: "retail_price", label: <div className="text-right">MRP</div>, render: (r) => <div className="text-right text-[var(--muted)]">{Number(r.retail_price) ? fmt.money(r.retail_price) : "—"}</div> },
        { key: "stock_qty", label: <div className="text-right">Stock</div>, render: (r) => <div className={`text-right font-bold ${r.stock_qty <= 0 && r.is_stock ? "text-[var(--danger)]" : ""}`}>{r.is_stock ? fmt.num(r.stock_qty) : "—"}</div> },
        { key: "barcode", label: "Barcode", render: (r) => <button className="text-[var(--accent)] hover:scale-110 transition" title={`${r.barcode}`} onClick={(e) => { e.stopPropagation(); showBarcode(r); }}><Barcode size={18} /></button> },
        { key: "is_active", label: "Status", render: (r) => <Badge color={r.is_active ? "text-[var(--ok)]" : "text-[var(--muted)]"}>{r.is_active ? "Active" : "Inactive"}</Badge> },
      ]} rows={filtered} onRow={startEdit} searchKeys={[]} exportUrl="/export/items/" />

      {/* editor modal */}
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${editing.code}` : "New Item"} wide>
        <div className="grid md:grid-cols-3 gap-4">
          <Field label="Code *"><Input value={form?.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Name *"><Input value={form?.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Group / category">
            <div className="flex gap-2">
              <Select value={form?.group || ""} onChange={(e) => setForm({ ...form, group: e.target.value })}>
                <option value="">— General —</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Select>
              <Btn variant="outline" size="sm" className="!px-2.5" title="New group" onClick={() => setGroupModal(true)}>+</Btn>
            </div>
          </Field>
          <Field label="UoM (FBR)"><Select value={form?.uom || ""} onChange={(e) => setForm({ ...form, uom: e.target.value })}><option value="">—</option>{f(masters.uoms)}</Select></Field>
          <Field label="HS Code (FBR)">
            <div className="flex gap-2">
              <Input className="!w-[120px]" placeholder="search…" value={hsQ} onChange={(e) => setHsQ(e.target.value)} />
              <Select value={form?.hs_code || ""} onChange={(e) => setForm({ ...form, hs_code: e.target.value })}>
                <option value="">—</option>
                {masters.hs_codes.filter((h) => !hsQ || h.code.includes(hsQ) || h.detail.toLowerCase().includes(hsQ.toLowerCase())).slice(0, 80).map((h) => <option key={h.id} value={h.id}>{h.code}</option>)}
              </Select>
            </div>
          </Field>
          <Field label="Tax Profile" hint={profile ? `${profile.sales_tax_rate}% ST on ${profile.basis === "retail_price" ? "MRP × qty" : profile.basis === "fixed_notified" ? "fixed value" : "sales value"}${profile.further_tax_rate ? ` + ${profile.further_tax_rate}% further` : ""}${profile.extra_tax_rate ? ` + ${profile.extra_tax_rate}% extra` : ""}` : undefined}>
            <Select value={form?.tax_profile || ""} onChange={(e) => setForm({ ...form, tax_profile: e.target.value })}><option value="">—</option>{f(profiles)}</Select>
          </Field>
          <Field label="Sale price"><Input type="number" step="any" value={form?.sale_price ?? ""} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} /></Field>
          <Field label="Cost price" hint="Used for moving-average valuation"><Input type="number" step="any" value={form?.cost_price ?? ""} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} /></Field>
          <Field label="Retail price / MRP" hint="Required for 3rd-schedule basis"><Input type="number" step="any" value={form?.retail_price ?? ""} onChange={(e) => setForm({ ...form, retail_price: e.target.value })} /></Field>
          <Field label="Emoji icon">
            <div className="flex flex-wrap gap-1.5">
              {EMOJIS.map((e) => <button key={e} onClick={() => setForm({ ...form, image_emoji: e })}
                className={`w-8 h-8 rounded-lg text-lg grid place-items-center border ${form?.image_emoji === e ? "border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_15%,transparent)]" : "border-[var(--border)]"}`}>{e}</button>)}
            </div>
          </Field>
          <div className="flex flex-col gap-3 justify-end pb-1">
            <Switch checked={!!form?.is_stock} onChange={(v) => setForm({ ...form, is_stock: v })} label="Stock-tracked" />
            <Switch checked={!!form?.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Active" />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
          <Btn onClick={save} loading={busy} disabled={!form?.code || !form?.name || !form?.sale_price}>{editing ? "Save changes" : "Create item"}</Btn>
        </div>
      </Modal>

      {/* new group modal */}
      <Modal open={groupModal} onClose={() => setGroupModal(false)} title="New Item Group">
        <div className="space-y-4">
          <Field label="Group name *"><Input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Electronics" /></Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setGroupModal(false)}>Cancel</Btn>
            <Btn onClick={async () => {
              try {
                await api.post("/item-groups/", { name: groupName });
                toast("Group created");
                setGroupModal(false); setGroupName("");
                const g = await api.get("/item-groups/"); setGroups(g);
              } catch (e: any) { toast(e.message, "err"); }
            }} disabled={!groupName.trim()}>Create</Btn>
          </div>
        </div>
      </Modal>

      {/* barcode view */}
      <Modal open={!!barcodeFor} onClose={() => setBarcodeFor(null)} title="Item Barcode (CODE-128)">
        {barcodeFor ? (
          <div className="text-center space-y-3 print-area print-label-target">
            <div className="font-bold">{barcodeFor.name}</div>
            <img src={barcodeFor.data_uri} alt={barcodeFor.barcode} className="mx-auto max-w-full rounded-lg bg-white p-4" />
            <div className="font-mono text-[13px] tracking-widest">{barcodeFor.barcode}</div>
            <div className="font-extrabold">{fmt.money(barcodeFor.price)}</div>
            <Btn className="no-print" variant="outline" size="sm" onClick={() => {
              document.body.classList.add("print-label");
              const restore = () => document.body.classList.remove("print-label");
              window.addEventListener("afterprint", restore, { once: true });
              window.print();
            }}>Print label</Btn>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
