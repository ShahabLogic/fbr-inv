"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Send, Trash2 } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Banner, Btn, Card, Field, Input, Select, Spinner } from "@/components/ui";
import type { Customer, FBRMasters, Item } from "@/lib/types";

type Line = {
  key: number; item: number | ""; description: string; qty: number; rate: number;
  uom: number | null; hs_code: number | null; sale_type: number | null;
  sro_schedule_no: number | null; sro_item_sno: number | null;
  tax_basis: string; retail_price: number; st: number; ft: number; et: number;
};

const emptyLine = (key: number): Line => ({ key, item: "", description: "", qty: 1, rate: 0, uom: null, hs_code: null, sale_type: null, sro_schedule_no: null, sro_item_sno: null, tax_basis: "", retail_price: 0, st: 0, ft: 0, et: 0 });

function lineCalc(l: Line) {
  const net = l.qty * l.rate;
  const base = l.tax_basis === "retail_price" ? l.qty * l.retail_price
    : l.tax_basis === "fixed_notified" ? (l.retail_price || net) : net;
  const st = base * l.st / 100;
  const ft = base * l.ft / 100;
  const et = base * l.et / 100;
  return { net, base, st, ft, et, total: base + st + ft + et, tax: st + ft + et };
}

export default function NewInvoicePage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [masters, setMasters] = useState<FBRMasters | null>(null);
  const [form, setForm] = useState({ customer: "", posting_date: new Date().toISOString().slice(0, 10), due_date: "", kind: "sale", discount: 0, remarks: "" });
  const [scenario, setScenario] = useState("");
  const [invType, setInvType] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine(1)]);
  const [hsSearch, setHsSearch] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<false | "save" | "submit">(false);

  const load = async () => {
    const [c, i, m] = await Promise.all([api.get("/customers/"), api.get("/items/?active=true"), api.get("/fbr/masters/?limit=200")]);
    setCustomers(c); setItems(i); setMasters(m);
    const reg = c.find((x: Customer) => x.tax_payer_type_name?.includes("Registered"));
    if (reg) setForm((f) => ({ ...f, customer: String(reg.id) }));
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company]);

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => l.key === key ? { ...l, ...patch } : l));

  const pickItem = (key: number, itemId: number) => {
    const it = items.find((x) => x.id === itemId);
    if (!it) return;
    setLine(key, {
      item: itemId, rate: Number(it.sale_price), uom: it.uom ?? null, hs_code: it.hs_code ?? null,
      tax_basis: it.basis || "", retail_price: Number(it.retail_price || 0),
      st: it.st_rate || 0, ft: it.ft_rate || 0, et: it.et_rate || 0, description: it.name,
    });
  };

  const totals = useMemo(() => {
    const t = lines.reduce((a, l) => {
      const c = lineCalc(l);
      return { net: a.net + c.net, st: a.st + c.st, ft: a.ft + c.ft, et: a.et + c.et, tax: a.tax + c.tax, gross: a.gross + c.total };
    }, { net: 0, st: 0, ft: 0, et: 0, tax: 0, gross: 0 });
    const grand = Math.max(0, t.gross - (form.discount || 0));
    return { ...t, grand };
  }, [lines, form.discount]);

  const save = async (mode: "save" | "submit") => {
    if (!form.customer) return toast("Select a customer", "err");
    const clean = lines.filter((l) => l.item && l.qty > 0);
    if (!clean.length) return toast("Add at least one item line", "err");
    setBusy(mode);
    try {
      const body = {
        customer: Number(form.customer), posting_date: form.posting_date, due_date: form.due_date || form.posting_date,
        kind: form.kind, discount_amount: String(form.discount || 0), remarks: form.remarks,
        scenario: scenario ? Number(scenario) : null,
        invoice_type_fbr: invType ? Number(invType) : null,
        items: clean.map((l) => ({
          item: l.item, description: l.description, qty: String(l.qty), rate: String(l.rate),
          uom: l.uom, hs_code: l.hs_code, sale_type: l.sale_type,
          sro_schedule_no: l.sro_schedule_no, sro_item_sno: l.sro_item_sno,
          tax_basis: l.tax_basis, retail_price: String(l.retail_price || 0),
          sales_tax_rate: l.st, further_tax_rate: l.ft, extra_tax_rate: l.et,
        })),
      };
      const inv = await api.post("/invoices/", body);
      if (mode === "submit") await api.post(`/invoices/${inv.id}/submit/`);
      toast(mode === "submit" ? "Invoice submitted & ledger posted" : "Draft saved");
      router.push(`/invoices/${inv.id}`);
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  if (!masters) return <Spinner label="Loading catalog & FBR masters…" />;

  const opt = (list: { id: number; name?: string; scenario_id?: string; detail?: string }[], label = "name") =>
    list.map((o: any) => <option key={o.id} value={o.id}>{o[label] || `${o.scenario_id} — ${o.detail}`}</option>);

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-center gap-3 flex-wrap">
        <Btn variant="ghost" size="sm" onClick={() => router.back()}><ArrowLeft size={16} /> Back</Btn>
        <h2 className="text-[20px] font-extrabold tracking-tight">New Invoice</h2>
        <Badge>Ledger posts automatically on submit</Badge>
        <div className="ml-auto flex gap-2">
          <Btn variant="outline" onClick={() => save("save")} loading={busy === "save"}><Save size={15} /> Save Draft</Btn>
          <Btn onClick={() => save("submit")} loading={busy === "submit"}><Send size={15} /> Save & Submit</Btn>
        </div>
      </div>

      <Card>
        <div className="grid md:grid-cols-4 gap-4">
          <Field label="Customer *">
            <Select value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })}>
              <option value="">— Select —</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.tax_id ? ` · ${c.tax_id}` : ""}</option>)}
            </Select>
          </Field>
          <Field label="Invoice kind">
            <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="sale">Sale Invoice</option>
              <option value="return">Return / Credit Note</option>
            </Select>
          </Field>
          <Field label="Posting date"><Input type="date" value={form.posting_date} onChange={(e) => setForm({ ...form, posting_date: e.target.value })} /></Field>
          <Field label="Due date"><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
          <Field label="FBR Scenario">
            <Select value={scenario} onChange={(e) => setScenario(e.target.value)}>
              <option value="">— default —</option>
              {masters.scenarios.map((s) => <option key={s.id} value={s.id}>{s.scenario_id} — {s.detail}</option>)}
            </Select>
          </Field>
          <Field label="FBR Document Type">
            <Select value={invType} onChange={(e) => setInvType(e.target.value)}>
              <option value="">— Sale Invoice —</option>
              {masters.invoice_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Remarks"><Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional note" /></Field>
        </div>
        {(() => {
          const cust = customers.find((c) => String(c.id) === form.customer);
          return cust ? (
            <div className="mt-4 pt-3 border-t border-[var(--border)] flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[var(--muted)]">
              <span>Buyer NTN/CNIC: <b className="text-[var(--text)]">{cust.tax_id || "unregistered"}</b></span>
              <span>Payer type: <b className="text-[var(--text)]">{cust.tax_payer_type_name || "—"}</b></span>
              <span>Province: <b className="text-[var(--text)]">{cust.buyer_province_name || "—"}</b></span>
              <span className="text-[11px]">→ auto-copied to the FBR payload on submit</span>
            </div>
          ) : null;
        })()}
      </Card>

      <Card className="!p-0 overflow-x-auto">
        <table className="w-full tbl text-sm min-w-[1000px]">
          <thead>
            <tr>
              <th className="w-[30%]">Item</th><th>Qty</th><th>Rate</th><th>Net</th>
              <th className="w-[28%]">FBR details (HS · Sale Type · SRO)</th><th>Tax</th><th className="!text-right">Gross</th><th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const c = lineCalc(l);
              const q = hsSearch[l.key] ?? "";
              const hsList = masters.hs_codes.filter((h) => !q || h.code.includes(q) || h.detail.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
              return (
                <tr key={l.key}>
                  <td>
                    <Select value={l.item} onChange={(e) => pickItem(l.key, Number(e.target.value))}>
                      <option value="">— Select item —</option>
                      {items.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
                    </Select>
                    <Input className="mt-1.5 !text-[12px] !py-1.5" placeholder="Description (optional)" value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                  </td>
                  <td><Input type="number" min={0} step="any" value={l.qty || ""} onChange={(e) => setLine(l.key, { qty: Number(e.target.value) })} /></td>
                  <td><Input type="number" min={0} step="any" value={l.rate || ""} onChange={(e) => setLine(l.key, { rate: Number(e.target.value) })} /></td>
                  <td className="font-semibold whitespace-nowrap">{fmt.money(c.net)}</td>
                  <td className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <Input className="!text-[11px] !py-1 !px-2 w-[86px]" placeholder="HS search" value={q} onChange={(e) => setHsSearch({ ...hsSearch, [l.key]: e.target.value })} />
                      <Select className="!text-[11.5px] !py-1" value={l.hs_code ?? ""} onChange={(e) => setLine(l.key, { hs_code: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">HS Code…</option>
                        {hsList.map((h) => <option key={h.id} value={h.id}>{h.code}</option>)}
                      </Select>
                    </div>
                    <div className="flex gap-1.5">
                      <Select className="!text-[11.5px] !py-1" value={l.sale_type ?? ""} onChange={(e) => setLine(l.key, { sale_type: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">Sale Type…</option>
                        {opt(masters.sale_types)}
                      </Select>
                      <Select className="!text-[11.5px] !py-1" value={l.uom ?? ""} onChange={(e) => setLine(l.key, { uom: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">UoM…</option>
                        {opt(masters.uoms)}
                      </Select>
                    </div>
                    <div className="flex gap-1.5">
                      <Select className="!text-[11.5px] !py-1" value={l.sro_schedule_no ?? ""} onChange={(e) => setLine(l.key, { sro_schedule_no: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">SRO Schedule…</option>
                        {opt(masters.sro_schedule_nos)}
                      </Select>
                      <Select className="!text-[11.5px] !py-1" value={l.sro_item_sno ?? ""} onChange={(e) => setLine(l.key, { sro_item_sno: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">SRO Item…</option>
                        {opt(masters.sro_item_snos)}
                      </Select>
                    </div>
                    {l.tax_basis && l.tax_basis !== "sales_value" ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[var(--warn)] font-semibold whitespace-nowrap">MRP ×{l.tax_basis === "fixed_notified" ? "1 (fixed)" : "qty"}:</span>
                        <Input type="number" className="!text-[11.5px] !py-1 w-24" value={l.retail_price || ""} onChange={(e) => setLine(l.key, { retail_price: Number(e.target.value) })} />
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <div className="text-[12px] font-bold">{fmt.money(c.tax)}</div>
                    <div className="text-[10px] text-[var(--muted)]">{l.st}%ST{l.ft ? ` +${l.ft}%FT` : ""}{l.et ? ` +${l.et}%ET` : ""}</div>
                  </td>
                  <td className="!text-right font-bold whitespace-nowrap">{fmt.money(c.total)}</td>
                  <td><button className="text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => setLines(lines.length > 1 ? lines.filter((x) => x.key !== l.key) : lines)}><Trash2 size={15} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="p-4 border-t border-[var(--border)]">
          <Btn variant="outline" size="sm" onClick={() => setLines([...lines, emptyLine(Date.now())])}><Plus size={14} /> Add line</Btn>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <h3 className="font-bold mb-3 text-sm">Tax breakdown (per FBR components)</h3>
          <div className="space-y-2 text-sm">
            {[["Sales Tax", totals.st], ["Further Tax", totals.ft], ["Extra Tax", totals.et]].map(([k, v]) => (
              <div key={k as string} className="flex justify-between"><span className="text-[var(--muted)]">{k}</span><span className="font-semibold">{fmt.money(v as number)}</span></div>
            ))}
            <div className="flex justify-between pt-2 border-t border-[var(--border)]"><span className="font-bold">Total Tax</span><span className="font-extrabold text-[var(--accent)]">{fmt.money(totals.tax)}</span></div>
          </div>
        </Card>
        <Card className="grad-soft">
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between"><span className="text-[var(--muted)]">Net total</span><span className="font-semibold">{fmt.money(totals.net)}</span></div>
            <div className="flex justify-between items-center"><span className="text-[var(--muted)]">Discount</span>
              <Input type="number" className="!w-28 !py-1.5 text-right" value={form.discount || ""} onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })} /></div>
            <div className="flex justify-between"><span className="text-[var(--muted)]">Total tax</span><span className="font-semibold">{fmt.money(totals.tax)}</span></div>
            <div className="flex justify-between pt-3 border-t border-[var(--border)] text-lg">
              <span className="font-extrabold">Grand Total</span>
              <span className="font-extrabold text-grad text-[24px]">{fmt.money(totals.grand)}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="badge text-[var(--accent)] border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]">{children}</span>;
}
