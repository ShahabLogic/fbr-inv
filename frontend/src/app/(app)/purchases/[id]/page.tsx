"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Banknote, Printer, Send, Trash2 } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Field, Input, Modal, Select, Spinner } from "@/components/ui";
import type { PurchaseInvoice, PurchasePayment } from "@/lib/types";

const statusColor: Record<string, string> = {
  draft: "", submitted: "text-[var(--accent)] border-[var(--accent)]",
  partly_paid: "text-[var(--warn)] border-[var(--warn)]", paid: "text-[var(--ok)] border-[var(--ok)]",
  cancelled: "text-[var(--danger)] border-[var(--danger)]",
};

export default function PurchaseDetailPage() {
  const { id } = useParams() as { id: string };
  const { company, toast } = useApp();
  const router = useRouter();
  const [pur, setPur] = useState<PurchaseInvoice | null>(null);
  const [pays, setPays] = useState<PurchasePayment[]>([]);
  const [payOpen, setPayOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [payForm, setPayForm] = useState({ posting_date: new Date().toISOString().slice(0, 10), mode: "bank", amount: "", reference: "" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [p, py] = await Promise.all([api.get(`/purchases/${id}/`), api.get(`/purchase-payments/?purchase=${id}`)]);
    setPur(p); setPays(Array.isArray(py) ? py.filter((x: PurchasePayment) => String(x.purchase) === String(id)) : []);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company, id]);

  if (!pur) return <Spinner />;
  const outstanding = Number(pur.outstanding);

  const submit = async () => {
    setBusy(true);
    try { await api.post(`/purchases/${id}/submit/`); toast("Submitted — stock received & AP posted"); load().catch(() => {}); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  const del = async () => {
    setBusy(true);
    try { await api.del(`/purchases/${id}/`); toast("Draft deleted"); router.push("/purchases"); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  const pay = async () => {
    setBusy(true);
    try {
      await api.post("/purchase-payments/", { purchase: Number(id), ...payForm, amount: String(payForm.amount || outstanding) });
      toast("Payment recorded & ledger posted"); setPayOpen(false); load().catch(() => {});
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Btn variant="ghost" size="sm" onClick={() => router.push("/purchases")}><ArrowLeft size={16} /> Purchases</Btn>
          <h1 className="text-xl font-extrabold tracking-tight">{pur.name || `Draft #${pur.id}`}</h1>
          <Badge color={statusColor[pur.status]}>{pur.status_display}</Badge>
        </div>
        <div className="flex gap-2">
          {pur.status === "draft" ? <>
            <Btn variant="danger" size="sm" onClick={() => setDelOpen(true)}><Trash2 size={14} /> Delete</Btn>
            <Btn size="sm" onClick={submit} loading={busy}><Send size={14} /> Submit</Btn>
          </> : null}
          {outstanding > 0 && pur.status !== "draft" && pur.status !== "cancelled" ? (
            <Btn variant="ok" size="sm" onClick={() => { setPayForm((f) => ({ ...f, amount: String(outstanding) })); setPayOpen(true); }}><Banknote size={14} /> Record Payment</Btn>
          ) : null}
          <Btn variant="outline" size="sm" onClick={() => window.print()}><Printer size={14} /> Print</Btn>
        </div>
      </div>

      <div className="grid md:grid-cols-4 gap-4">
        <Card><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Supplier</div>
          <div className="font-bold mt-1 cursor-pointer text-[var(--primary)]" onClick={() => router.push(`/suppliers/${pur.supplier}`)}>{pur.supplier_name}</div>
          <div className="text-[12px] text-[var(--muted)]">Bill no: {pur.supplier_invoice_no || "—"}</div></Card>
        <Card><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Dates</div>
          <div className="font-bold mt-1">{pur.posting_date}</div><div className="text-[12px] text-[var(--muted)]">Due: {pur.due_date || "—"}</div></Card>
        <Card><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Warehouse</div>
          <div className="font-bold mt-1">{pur.warehouse_name || "Default"}</div><div className="text-[12px] text-[var(--muted)]">{pur.remarks || ""}</div></Card>
        <Card><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Outstanding</div>
          <div className={`text-xl font-extrabold mt-1 ${outstanding > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{fmt.money(outstanding)}</div>
          <div className="text-[12px] text-[var(--muted)]">Paid {fmt.money(pur.paid_amount)} of {fmt.money(pur.grand_total)}</div></Card>
      </div>

      <Card className="!p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase text-[var(--muted)] border-b border-[var(--border)]">
              <th className="px-4 py-3">Item</th><th className="px-3 py-3">Description</th>
              <th className="px-3 py-3 text-right">Qty</th><th className="px-3 py-3 text-right">Rate</th>
              <th className="px-3 py-3 text-right">Tax %</th><th className="px-3 py-3 text-right">Tax</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {pur.items.map((l) => (
              <tr key={l.id} className="border-b border-[var(--border)]">
                <td className="px-4 py-2.5"><div className="font-bold">{l.item_name}</div>
                  <div className="text-[11px] text-[var(--muted)]">{l.item_code}{l.is_stock ? " · 📦 received" : " · service"}</div></td>
                <td className="px-3 py-2.5 text-[var(--muted)]">{l.description}</td>
                <td className="px-3 py-2.5 text-right">{l.qty}</td>
                <td className="px-3 py-2.5 text-right">{fmt.money(l.rate)}</td>
                <td className="px-3 py-2.5 text-right">{l.tax_rate}%</td>
                <td className="px-3 py-2.5 text-right">{fmt.money(l.tax_amount || 0)}</td>
                <td className="px-4 py-2.5 text-right font-bold">{fmt.money(l.total_amount || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end px-4 py-3 bg-[var(--bg-soft)]">
          <div className="text-right text-sm space-y-0.5">
            <div className="text-[var(--muted)]">Net <b className="text-[var(--text)] ml-3">{fmt.money(pur.net_total)}</b></div>
            <div className="text-[var(--muted)]">Input tax <b className="text-[var(--text)] ml-3">{fmt.money(pur.tax_amount)}</b></div>
            <div className="text-lg font-extrabold">Grand total <span className="text-grad ml-3">{fmt.money(pur.grand_total)}</span></div>
          </div>
        </div>
      </Card>

      {pays.length ? (
        <Card className="!p-0 overflow-hidden">
          <div className="px-4 py-3 font-bold border-b border-[var(--border)]">Payments</div>
          <table className="w-full text-sm">
            <tbody>
              {pays.map((p) => (
                <tr key={p.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-2.5">{p.posting_date}</td>
                  <td className="px-3 py-2.5 capitalize">{p.mode}</td>
                  <td className="px-3 py-2.5 text-[var(--muted)]">{p.reference || "—"}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-[var(--ok)]">{fmt.money(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {/* print area */}
      <div className="hidden print:block">
        <h2>Purchase Invoice {pur.name}</h2>
        <p>Supplier: {pur.supplier_name} · Bill: {pur.supplier_invoice_no} · Date: {pur.posting_date}</p>
        <p>Total: {pur.grand_total} {pur.currency} · Paid: {pur.paid_amount} · Status: {pur.status_display}</p>
      </div>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title={`Pay ${pur.supplier_name} — ${pur.name || "draft"}`}>
        <div className="space-y-4">
          <Field label="Amount *"><Input type="number" step="any" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Date"><Input type="date" value={payForm.posting_date} onChange={(e) => setPayForm({ ...payForm, posting_date: e.target.value })} /></Field>
            <Field label="Mode">
              <Select value={payForm.mode} onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })}>
                <option value="cash">Cash</option><option value="bank">Bank Transfer</option>
                <option value="card">Card</option><option value="wallet">Mobile Wallet</option>
                <option value="cheque">Cheque</option>
              </Select>
            </Field>
          </div>
          <Field label="Reference"><Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} placeholder="Cheque / IBFT / receipt no" /></Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setPayOpen(false)}>Cancel</Btn>
            <Btn variant="ok" onClick={pay} loading={busy}>Record payment</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Delete draft?">
        <p className="text-sm text-[var(--muted)] mb-5">This permanently deletes draft purchase <b>{pur.name || `#${pur.id}`}</b>. No stock or ledger was posted yet.</p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setDelOpen(false)}>Cancel</Btn>
          <Btn variant="danger" onClick={del} loading={busy}>Delete draft</Btn>
        </div>
      </Modal>
    </div>
  );
}
