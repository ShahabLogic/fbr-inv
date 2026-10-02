"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Send, Trash2 } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Btn, Card, Field, Input, Select, Spinner } from "@/components/ui";
import { SupplierModal } from "@/components/SupplierModal";
import type { Item, Supplier, Warehouse } from "@/lib/types";

type Line = { key: number; item: number | ""; description: string; qty: number; rate: number; tax_rate: number };
const emptyLine = (key: number): Line => ({ key, item: "", description: "", qty: 1, rate: 0, tax_rate: 0 });

export default function NewPurchasePage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [form, setForm] = useState({ supplier: "", supplier_invoice_no: "", posting_date: new Date().toISOString().slice(0, 10), due_date: "", warehouse: "", remarks: "" });
  const [lines, setLines] = useState<Line[]>([emptyLine(1)]);
  const [supOpen, setSupOpen] = useState(false);
  const [busy, setBusy] = useState<false | "save" | "submit">(false);

  const load = async () => {
    const [s, i, w] = await Promise.all([api.get("/suppliers/"), api.get("/items/?active=true"), api.get("/warehouses/")]);
    setSuppliers(s); setItems(i); setWarehouses(w);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company]);

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => l.key === key ? { ...l, ...patch } : l));
  const pickItem = (key: number, itemId: number) => {
    const it = items.find((x) => x.id === itemId);
    if (!it) return;
    setLine(key, { item: itemId, rate: Number(it.cost_price) || Number(it.sale_price) || 0, description: it.name });
  };

  const totals = useMemo(() => lines.reduce((a, l) => {
    const net = l.qty * l.rate;
    const tax = net * (l.tax_rate || 0) / 100;
    return { net: a.net + net, tax: a.tax + tax, grand: a.grand + net + tax };
  }, { net: 0, tax: 0, grand: 0 }), [lines]);

  const save = async (mode: "save" | "submit") => {
    if (!form.supplier) return toast("Select a supplier", "err");
    const clean = lines.filter((l) => l.item && l.qty > 0);
    if (!clean.length) return toast("Add at least one item line", "err");
    setBusy(mode);
    try {
      const body = {
        supplier: Number(form.supplier), supplier_invoice_no: form.supplier_invoice_no,
        posting_date: form.posting_date, due_date: form.due_date || null,
        warehouse: form.warehouse ? Number(form.warehouse) : null, remarks: form.remarks,
        items: clean.map((l) => ({ item: l.item, description: l.description, qty: String(l.qty), rate: String(l.rate), tax_rate: l.tax_rate || 0 })),
      };
      const pur = await api.post("/purchases/", body);
      if (mode === "submit") await api.post(`/purchases/${pur.id}/submit/`);
      toast(mode === "submit" ? "Purchase submitted — stock received & AP posted" : "Draft saved");
      router.push(`/purchases/${pur.id}`);
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  if (!suppliers) return <Spinner label="Loading suppliers & catalog…" />;

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-center gap-3">
        <Btn variant="ghost" size="sm" onClick={() => router.push("/purchases")}><ArrowLeft size={16} /> Purchases</Btn>
        <h1 className="text-xl font-extrabold tracking-tight">New Purchase Invoice</h1>
      </div>

      <Card>
        <div className="grid md:grid-cols-3 gap-4">
          <Field label="Supplier *">
            <div className="flex gap-2">
              <Select value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} className="flex-1">
                <option value="">Select supplier…</option>
                {suppliers.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Btn variant="outline" size="md" title="Quick-add supplier" onClick={() => setSupOpen(true)}><Plus size={16} /></Btn>
            </div>
          </Field>
          <Field label="Supplier's bill no"><Input value={form.supplier_invoice_no} onChange={(e) => setForm({ ...form, supplier_invoice_no: e.target.value })} placeholder="Their invoice / bill number" /></Field>
          <Field label="Receiving warehouse">
            <Select value={form.warehouse} onChange={(e) => setForm({ ...form, warehouse: e.target.value })}>
              <option value="">Default warehouse</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          </Field>
          <Field label="Posting date *"><Input type="date" value={form.posting_date} onChange={(e) => setForm({ ...form, posting_date: e.target.value })} /></Field>
          <Field label="Due date"><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
          <Field label="Remarks"><Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></Field>
        </div>
      </Card>

      <Card className="!p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase text-[var(--muted)] border-b border-[var(--border)]">
              <th className="px-4 py-3 w-[34%]">Item</th>
              <th className="px-3 py-3">Description</th>
              <th className="px-3 py-3 w-[90px]">Qty</th>
              <th className="px-3 py-3 w-[120px]">Rate</th>
              <th className="px-3 py-3 w-[90px]">Tax %</th>
              <th className="px-3 py-3 w-[120px] text-right">Total</th>
              <th className="w-[40px]"></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const net = l.qty * l.rate;
              const tot = net + net * (l.tax_rate || 0) / 100;
              const it = items.find((x) => x.id === l.item);
              return (
                <tr key={l.key} className="border-b border-[var(--border)] align-middle">
                  <td className="px-4 py-2">
                    <Select value={l.item} onChange={(e) => pickItem(l.key, Number(e.target.value))}>
                      <option value="">Pick item…</option>
                      {items.map((x) => <option key={x.id} value={x.id}>{x.code} — {x.name}{x.is_stock ? "" : " (svc)"}</option>)}
                    </Select>
                    {it ? <div className="text-[10.5px] text-[var(--muted)] mt-1">{it.is_stock ? "📦 stock will be received" : "🧾 service — expense only"}</div> : null}
                  </td>
                  <td className="px-3 py-2"><Input value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} /></td>
                  <td className="px-3 py-2"><Input type="number" min="0" step="any" value={l.qty} onChange={(e) => setLine(l.key, { qty: Number(e.target.value) })} /></td>
                  <td className="px-3 py-2"><Input type="number" min="0" step="any" value={l.rate} onChange={(e) => setLine(l.key, { rate: Number(e.target.value) })} /></td>
                  <td className="px-3 py-2"><Input type="number" min="0" step="any" value={l.tax_rate} onChange={(e) => setLine(l.key, { tax_rate: Number(e.target.value) })} /></td>
                  <td className="px-3 py-2 text-right font-bold">{fmt.money(tot)}</td>
                  <td className="pr-3 text-right">
                    <button className="text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => setLines((ls) => ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls)}><Trash2 size={15} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-4 py-3 bg-[var(--bg-soft)]">
          <Btn variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, emptyLine(ls.length + 1)])}><Plus size={14} /> Add line</Btn>
          <div className="text-right text-sm space-y-0.5">
            <div className="text-[var(--muted)]">Net <b className="text-[var(--text)] ml-3">{fmt.money(totals.net)}</b></div>
            <div className="text-[var(--muted)]">Purchase tax <b className="text-[var(--text)] ml-3">{fmt.money(totals.tax)}</b></div>
            <div className="text-lg font-extrabold">Total <span className="text-grad ml-3">{fmt.money(totals.grand)}</span></div>
          </div>
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Btn variant="outline" onClick={() => save("save")} loading={busy === "save"}><Save size={15} /> Save draft</Btn>
        <Btn onClick={() => save("submit")} loading={busy === "submit"}><Send size={15} /> Save & Submit (receive stock)</Btn>
      </div>

      <SupplierModal open={supOpen} onClose={() => setSupOpen(false)} onSaved={(s) => {
        toast("Supplier created"); load().catch(() => {}); setForm((f) => ({ ...f, supplier: String(s.id) }));
      }} />
    </div>
  );
}
