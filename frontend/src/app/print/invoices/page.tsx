"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { Btn, Spinner, Badge } from "@/components/ui";
import { useApp } from "@/components/AppContext";
import { STATUS_LABEL, type Invoice } from "@/lib/types";

function Batch() {
  const params = useSearchParams();
  const ids = (params.get("ids") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const { company } = useApp();
  const [docs, setDocs] = useState<{ inv: Invoice; qr: any }[] | null>(null);
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    if (!company || !ids.length) return;
    Promise.all(ids.map(async (id) => {
      try {
        const [inv, qr] = await Promise.all([api.get(`/invoices/${id}/`), api.get(`/invoices/${id}/qr/`).catch(() => null)]);
        return { inv: inv as Invoice, qr };
      } catch { setMissing((m) => [...m, id]); return null; }
    })).then((out) => setDocs(out.filter(Boolean) as any));
  }, [company, params]);

  useEffect(() => {
    document.body.classList.add("print-batch");
    return () => document.body.classList.remove("print-batch");
  }, []);

  if (!ids.length) return <div className="p-10 text-center text-[var(--muted)]">No invoice ids provided.</div>;
  if (!docs) return <Spinner label={`Preparing ${ids.length} invoice(s) for print…`} />;

  return (
    <div className="min-h-screen bg-[var(--bg-soft)] py-6 space-y-6">
      <div className="batch-bar max-w-3xl mx-auto flex items-center justify-between gap-3 px-4">
        <button onClick={() => window.close()} className="inline-flex items-center gap-2 text-[13px] font-bold text-[var(--muted)] hover:text-[var(--text)]"><ArrowLeft size={15} /> Close</button>
        <div className="text-[12.5px] text-[var(--muted)]">{docs.length} of {ids.length} invoice(s) ready{missing.length ? ` · failed: ${missing.join(", ")}` : ""}</div>
        <Btn onClick={() => window.print()}><Printer size={15} /> Print all / Save as PDF</Btn>
      </div>
      {docs.map(({ inv, qr }) => {
        const plain = inv.tax_mode === "plain";
        return (
          <section key={inv.id} className="batch-page print-area max-w-3xl mx-auto card !p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl grad-primary grid place-items-center text-white font-extrabold">{company?.logo_text || company?.abbr?.slice(0, 2)}</div>
                <div>
                  <div className="font-extrabold text-[18px]">{company?.name}</div>
                  <div className="text-[11.5px] text-[var(--muted)]">{inv.seller_ntn_cnic ? `NTN/CNIC: ${inv.seller_ntn_cnic}` : ""}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[20px] font-extrabold">{inv.kind === "return" ? "CREDIT NOTE" : "SALES INVOICE"}</div>
                <div className="font-bold text-[14px]">{inv.name || `Draft #${inv.id}`}</div>
                <Badge color="mt-1">{STATUS_LABEL[inv.status] || inv.status}</Badge>
                {plain ? <div className="text-[10.5px] font-bold tracking-wider mt-0.5">— WITHOUT SALES TAX —</div> : null}
                {inv.fbr_invoice_number ? <div className="text-[11px] mt-0.5 font-bold text-[var(--ok)]">FBR DI# {inv.fbr_invoice_number}</div> : null}
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-[12.5px]">
              <div>
                <div className="text-[10.5px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1">Bill To</div>
                <div className="font-bold">{inv.customer_name}</div>
                <div className="text-[var(--muted)]">{inv.buyer_ntn_cnic ? `NTN/CNIC: ${inv.buyer_ntn_cnic}` : "—"}</div>
              </div>
              <div>
                <div className="text-[10.5px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1">Dates</div>
                <div>Posting: <b>{fmt.date(inv.posting_date)}</b></div>
                <div className="text-[var(--muted)]">Due: {fmt.date(inv.due_date)}</div>
              </div>
              <div className="sm:text-right">
                {qr ? <img src={qr.qr_data_uri} alt="QR" className="w-[84px] h-[84px] sm:ml-auto rounded-lg border border-[var(--border)]" /> : null}
                <div className="text-[9.5px] text-[var(--muted)] mt-1">Scan to verify online</div>
              </div>
            </div>
            <table className="w-full tbl text-[12.5px]">
              <thead><tr><th>Item</th><th className="!text-right">Qty</th><th className="!text-right">Rate</th><th className="!text-right">Net</th>{!plain ? <><th className="!text-right">ST</th><th className="!text-right">Other Tax</th></> : null}<th className="!text-right">Gross</th></tr></thead>
              <tbody>
                {(inv.items || []).map((l) => (
                  <tr key={l.id}>
                    <td><div className="font-semibold">{l.item_name}</div><div className="text-[10px] text-[var(--muted)]">{l.item_code}{l.description ? ` · ${l.description}` : ""}</div></td>
                    <td className="!text-right">{fmt.num(l.qty)}</td>
                    <td className="!text-right">{fmt.num(l.rate)}</td>
                    <td className="!text-right">{fmt.num(l.net_amount)}</td>
                    {!plain ? <><td className="!text-right">{fmt.num(l.sales_tax)}</td>
                    <td className="!text-right">{fmt.num(Number(l.further_tax) + Number(l.extra_tax) + Number((l as any).custom_tax || 0))}</td></> : null}
                    <td className="!text-right font-bold">{fmt.num(l.gross_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid sm:grid-cols-2 gap-6">
              <div className="text-[11.5px]">
                {!plain ? (inv.tax_breakdown || []).filter((b) => b.amount).map((b) => (
                  <div key={b.label} className="flex justify-between py-1 border-b border-[var(--border)]"><span>{b.label}</span><span className="font-semibold">{fmt.money(b.amount)}</span></div>
                )) : <div className="text-[var(--muted)]">Without sales tax</div>}
              </div>
              <div className="text-[12.5px] space-y-1.5">
                <div className="flex justify-between"><span>Net Total</span><span>{fmt.money(inv.net_total)}</span></div>
                {Number(inv.discount_amount) ? <div className="flex justify-between"><span>Discount</span><span>- {fmt.money(inv.discount_amount)}</span></div> : null}
                {!plain ? <div className="flex justify-between"><span>Total Tax</span><span>{fmt.money(inv.total_tax)}</span></div> : null}
                <div className="flex justify-between text-[16px] font-extrabold pt-2 border-t border-[var(--border)]"><span>Grand Total</span><span>{fmt.money(inv.grand_total)}</span></div>
              </div>
            </div>
            <div className="text-[9.5px] text-[var(--muted)] pt-3 border-t border-[var(--border)]">Digitally generated invoice — verify authenticity by scanning the QR code, no login required.</div>
          </section>
        );
      })}
    </div>
  );
}

export default function Page() { return <Suspense fallback={<Spinner />}><Batch /></Suspense>; }
