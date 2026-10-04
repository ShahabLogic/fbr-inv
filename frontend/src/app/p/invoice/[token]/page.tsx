"use client";
import { use, useEffect, useState } from "react";
import { ShieldCheck, Printer, BadgeCheck } from "lucide-react";
import { fmt } from "@/lib/api";

type Pub = {
  invoice: {
    name: string; kind: string; posting_date: string; seller_business_name: string; seller_ntn_cnic: string;
    buyer_name: string; buyer_ntn_cnic: string; currency: string; status: string;
    fbr_invoice_number?: string; net_total: number; total_tax: number; grand_total: number;
    paid_amount: number; outstanding: number; tax_breakdown: { label: string; amount: number }[];
    items: { item?: string; item_name?: string; qty: number; rate: number; net?: number; net_amount?: number; sales_tax: number; total_tax: number; gross?: number; gross_amount?: number }[];
  };
};

export default function PublicInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [data, setData] = useState<Pub | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    // token is URL-safe (base64url + ':' separators); encodeURIComponent
    // plus Next's rewrite re-encoding caused a doubled %253A → broken verify.
    fetch(`/api/public/invoice/${token}/`)
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setData)
      .catch(() => setErr(true));
  }, [token]);

  return (
    <div className="min-h-screen bg-[#0b1020] text-[#e8ecf8] p-4 lg:p-10" style={{ backgroundImage: "radial-gradient(600px 300px at 80% -10%, rgba(99,102,241,.25), transparent)" }}>
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6 no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl grid place-items-center text-white font-extrabold" style={{ background: "linear-gradient(135deg,#6366f1,#8b5cf6)" }}>FB</div>
            <div>
              <div className="font-extrabold">Invoice Verification</div>
              <div className="text-[11px] text-[#8b94b8]">Public — scanned via QR · no account required</div>
            </div>
          </div>
          {data ? (
            <button onClick={() => window.print()} className="inline-flex items-center gap-2 text-sm font-bold px-4 py-2 rounded-[10px] text-white" style={{ background: "linear-gradient(135deg,#6366f1,#8b5cf6)" }}>
              <Printer size={15} /> Print / PDF
            </button>
          ) : null}
        </div>

        {err ? (
          <div className="rounded-2xl border border-[#4a2437] bg-[#1d0f1a] p-10 text-center">
            <div className="text-4xl mb-3">🔒</div>
            <div className="font-extrabold text-lg">Invalid or revoked verification link</div>
            <p className="text-[#8b94b8] text-sm mt-2">This QR link does not match any invoice, or it has been rotated. Ask the seller for a fresh copy.</p>
          </div>
        ) : !data ? (
          <div className="text-center text-[#8b94b8] py-20 animate-pulse">Verifying invoice…</div>
        ) : (
          <div className="rounded-2xl border border-[#26304f] bg-[#141b31] overflow-hidden print-area" style={{ boxShadow: "0 30px 80px -40px rgba(99,102,241,.35)" }}>
            <div className="flex items-center justify-between px-7 py-5 border-b border-[#26304f]" style={{ background: "linear-gradient(135deg, rgba(99,102,241,.14), rgba(139,92,246,.14))" }}>
              <div>
                <div className="text-[17px] font-extrabold print:text-black">{data.invoice.seller_business_name}</div>
                <div className="text-[12px] text-[#8b94b8] print:text-gray-600">NTN/CNIC: {data.invoice.seller_ntn_cnic || "—"}</div>
              </div>
              <div className="text-right">
                <div className="text-[21px] font-extrabold print:text-black">{data.invoice.name}</div>
                <div className="text-[12px] text-[#8b94b8] print:text-gray-600">{fmt.date(data.invoice.posting_date)} · {data.invoice.currency}</div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 px-7 py-5 text-sm border-b border-[#26304f]">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#8b94b8] mb-1">Bill To</div>
                <div className="font-bold print:text-black">{data.invoice.buyer_name}</div>
                <div className="text-[#8b94b8] text-[12px] print:text-gray-600">NTN/CNIC: {data.invoice.buyer_ntn_cnic || "unregistered"}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#8b94b8] mb-1">Status</div>
                <span className="inline-flex px-3 py-1 rounded-full text-[12px] font-bold bg-[#34d39922] text-[#34d399] print:text-black">{data.invoice.status.toUpperCase()}</span>
              </div>
              <div className="sm:text-right">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#8b94b8] mb-1">Authenticity</div>
                <div className="inline-flex items-center gap-1.5 text-[#34d399] font-bold text-[13px] print:text-black"><ShieldCheck size={15} /> Verified — signed token</div>
              </div>
            </div>

            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-[#8b94b8] print:text-gray-600">
                  <th className="px-7 py-3">Item</th><th className="px-3 py-3 text-right">Qty</th><th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">Tax</th><th className="px-7 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.invoice.items.map((l, i) => (
                  <tr key={i} className="border-t border-[#26304f] print:text-black">
                    <td className="px-7 py-3 font-semibold">{l.item_name || l.item}</td>
                    <td className="px-3 py-3 text-right">{fmt.num(l.qty)}</td>
                    <td className="px-3 py-3 text-right">{fmt.num(l.rate)}</td>
                    <td className="px-3 py-3 text-right text-[#8b94b8] print:text-gray-600">{fmt.num(l.total_tax)}</td>
                    <td className="px-7 py-3 text-right font-bold">{fmt.num(l.gross_amount ?? l.gross)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid sm:grid-cols-2 gap-6 px-7 py-6 border-t border-[#26304f]">
              <div className="text-[12px] space-y-1">
                {(data.invoice.tax_breakdown || []).filter((b) => b.amount).map((b) => (
                  <div key={b.label} className="flex justify-between text-[#8b94b8] print:text-gray-600"><span>{b.label}</span><span className="font-semibold print:text-black">{fmt.money(b.amount)}</span></div>
                ))}
              </div>
              <div className="text-sm space-y-1.5 print:text-black">
                <div className="flex justify-between text-[#8b94b8] print:text-gray-600"><span>Net total</span><span className="font-semibold print:text-black">{fmt.money(data.invoice.net_total)}</span></div>
                <div className="flex justify-between text-[#8b94b8] print:text-gray-600"><span>Total tax</span><span className="font-semibold print:text-black">{fmt.money(data.invoice.total_tax)}</span></div>
                <div className="flex justify-between text-[19px] font-extrabold pt-2 border-t border-[#26304f]"><span>Grand Total</span><span>{fmt.money(data.invoice.grand_total)}</span></div>
                <div className="flex justify-between text-[13px]"><span className={data.invoice.outstanding > 0 ? "text-[#fbbf24]" : "text-[#34d399]"}>Balance due</span><span className="font-bold">{fmt.money(data.invoice.outstanding)}</span></div>
              </div>
            </div>

            {data.invoice.fbr_invoice_number ? (
              <div className="mx-7 mb-6 rounded-[12px] border border-[#2f5d46] bg-[#0f2a1f] px-5 py-4 flex items-center gap-3">
                <BadgeCheck size={20} className="text-[#34d399] shrink-0" />
                <div>
                  <div className="text-[13px] font-extrabold text-[#34d399]">FBR Digital Invoice Verified</div>
                  <div className="text-[12px] text-[#8fe0bb]">FBR Invoice Number: <b>{data.invoice.fbr_invoice_number}</b></div>
                </div>
              </div>
            ) : null}

            <div className="px-7 pb-6 text-[11px] text-[#636a87] print:text-gray-500">
              Rendered from a server-signed public token ({token.slice(0, 18)}…). Figures shown here are read-only and tamper-evident.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
