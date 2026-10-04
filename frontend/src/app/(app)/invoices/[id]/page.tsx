"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, CheckCircle2, Copy, CreditCard, FileText, Pencil, Printer, QrCode, RefreshCw, Send, Trash2 } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Modal, Select, Spinner } from "@/components/ui";
import { statusColor, STATUS_LABEL, type Invoice } from "@/lib/types";

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { company, toast } = useApp();
  const router = useRouter();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [qr, setQr] = useState<any>(null);
  const [bc, setBc] = useState<any>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [pay, setPay] = useState({ date: new Date().toISOString().slice(0, 10), mode: "cash", amount: "" });
  const [respOpen, setRespOpen] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [busy, setBusy] = useState("");
  const [fallback, setFallback] = useState(false);
  const [printMode, setPrintMode] = useState<"standard" | "schedule3">("standard");
  const [printOpts, setPrintOpts] = useState({ letterhead: false, bank: false, warranty: false });

  const load = async () => {
    const [i, q, b, lg] = await Promise.all([
      api.get(`/invoices/${id}/`),
      api.get(`/invoices/${id}/qr/`).catch(() => null),
      api.get(`/invoices/${id}/barcode/`).catch(() => null),
      api.get(`/invoices/${id}/fbr_logs/`).catch(() => []),
    ]);
    setInv(i); setQr(q); setBc(b); setLogs(lg || []);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company, id]);

  const act = async (key: string, fn: () => Promise<any>, okMsg: string) => {
    setBusy(key);
    try { await fn(); toast(okMsg); await load(); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };

  const sendFbr = () => act("fbr", async () => {
    const r = await api.post(`/invoices/${id}/send_to_fbr/`);
    if (r.ok) { toast(`FBR accepted — Invoice # ${r.fbr?.invoiceNumber || ""}`); setQrOpen(true); }
  }, "FBR pipeline executed");

  const makePayment = () => act("pay", async () => {
    await api.post("/payments/", { invoice: inv!.id, posting_date: pay.date, mode: pay.mode, amount: pay.amount });
    setPayOpen(false);
  }, "Payment recorded & ledger posted");

  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast("Copied to clipboard"); };

  if (!inv) return <Spinner label="Loading invoice…" />;
  const isPlain = inv.tax_mode === "plain";
  const canFbr = !isPlain && (inv.status === "submitted" || inv.status === "paid");
  const outstanding = Number(inv.outstanding);

  return (
    <div className="space-y-5 max-w-6xl">
      {/* actions bar */}
      <div className="flex items-center gap-2 flex-wrap no-print">
        <Btn variant="ghost" size="sm" onClick={() => router.push("/invoices")}><ArrowLeft size={16} /> Invoices</Btn>
        <div className="ml-auto flex gap-2 flex-wrap">
          {inv.status === "draft" ? <Btn onClick={() => act("submit", () => api.post(`/invoices/${id}/submit/`), "Invoice submitted")} loading={busy === "submit"}><CheckCircle2 size={15} /> Submit</Btn> : null}
          {inv.status === "draft" ? <Btn variant="outline" onClick={() => router.push(`/invoices/new?edit=${id}`)}><Pencil size={15} /> Edit</Btn> : null}
          {inv.status === "draft" ? <Btn variant="danger" onClick={async () => {
            if (!confirm("Delete this draft invoice?")) return;
            try { await api.del(`/invoices/${id}/`); toast("Draft deleted"); router.push("/invoices"); }
            catch (e: any) { toast(e.message, "err"); }
          }}><Trash2 size={15} /> Delete Draft</Btn> : null}
          {canFbr ? <Btn variant="outline" onClick={sendFbr} loading={busy === "fbr"} disabled={!!inv.fbr_invoice_number} title={inv.fbr_invoice_number ? "Already sent" : "POST to gw.fbr.gov.pk"}><Send size={15} /> {inv.fbr_invoice_number ? "Sent to FBR" : "Send to FBR"}</Btn> : null}
          {canFbr ? <Btn variant="ghost" onClick={() => act("sandbox", () => api.post(`/invoices/${id}/sandbox_test_send/`), "Sandbox test executed — logged")} loading={busy === "sandbox"} title="Force-send to FBR sandbox endpoint, regardless of integration type">Sandbox Test</Btn> : null}
          <Btn variant="ghost" onClick={async () => { if (!confirm("Clone this invoice into a new draft?")) return; try { const r = await api.post(`/invoices/${id}/clone/`); toast("Cloned to draft"); router.push(`/invoices/${r.id}`); } catch (e: any) { toast(e.message, "err"); } }} title="Duplicate as a new draft"><Copy size={15} /> Clone</Btn>
          {outstanding > 0 && inv.status !== "draft" && inv.status !== "cancelled" ? <Btn variant="ok" onClick={() => { setPay({ ...pay, amount: String(inv.outstanding) }); setPayOpen(true); }}><CreditCard size={15} /> Record Payment</Btn> : null}
          <Btn variant="outline" onClick={() => setQrOpen(true)}><QrCode size={15} /> QR / Public Link</Btn>
          <div className="flex rounded-lg overflow-hidden border border-[var(--border)]" title="Print format variant">
            {([["standard", "Standard"], ["schedule3", "3rd Schedule (MRP)"]] as const).map(([k, lbl]) => (
              <button key={k} onClick={() => setPrintMode(k)}
                className={`px-2.5 py-1.5 text-[11.5px] font-bold transition-colors ${printMode === k ? "bg-[var(--primary)] text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>{lbl}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 no-print text-[11.5px] font-bold text-[var(--muted)]">
            {([["letterhead", "Letterhead"], ["bank", "Bank"], ["warranty", "Warranty"]] as const).map(([k, lbl]) => (
              <label key={k} className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors ${printOpts[k] ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)]"}`}>
                <input type="checkbox" checked={printOpts[k]} onChange={(e) => setPrintOpts({ ...printOpts, [k]: e.target.checked })} className="accent-[var(--primary)]" />{lbl}
              </label>
            ))}
          </div>
          <Btn variant="outline" onClick={() => window.print()}><Printer size={15} /> Print</Btn>
          {(inv.status === "submitted") ? <Btn variant="danger" onClick={() => act("cancel", () => api.post(`/invoices/${id}/cancel/`), "Invoice cancelled & ledger reversed")} loading={busy === "cancel"}><Ban size={15} /> Cancel</Btn> : null}
        </div>
      </div>

      {logs.length ? (
        <Card className="no-print">
          <div className="font-bold text-[14px] mb-2.5">FBR submission history</div>
          <div className="divide-y divide-[var(--border)]">
            {logs.slice(0, 6).map((lg) => (
              <div key={lg.id} className="py-2 flex items-center gap-3 text-[13px]">
                <span className={`w-2 h-2 rounded-full ${lg.ok ? "bg-[var(--ok)]" : "bg-[var(--danger)]"}`} />
                <span className="text-[var(--muted)] w-[150px] shrink-0">{new Date(lg.at).toLocaleString()}</span>
                {lg.status_code ? <Badge>{lg.status_code}</Badge> : null}
                <span className="flex-1 truncate" title={lg.message}>{lg.message}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
      {isPlain ? (
        <Banner kind="info">Plain invoice — without sales tax · no FBR scenario/type · this document is not sent to FBR.</Banner>
      ) : inv.fbr_error ? (
        <Banner kind="danger" >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span><b>FBR Error:</b> {inv.fbr_error.slice(0, 220)}</span>
            <div className="flex gap-2 flex-wrap">
              {inv.fbr_response ? <Btn size="sm" variant="danger" onClick={() => setRespOpen(true)}>View request/response</Btn> : null}
              <Btn size="sm" variant="outline" onClick={sendFbr} loading={busy === "fbr"}><RefreshCw size={13} /> Retry</Btn>
              <Btn size="sm" variant="ghost" onClick={() => act("clear", () => api.post(`/invoices/${id}/clear_fbr_error/`), "FBR error cleared")} loading={busy === "clear"}>Clear error</Btn>
            </div>
          </div>
        </Banner>
      ) : inv.fbr_invoice_number ? (
        <Banner kind="ok">✅ FBR Digital Invoice Number: <b>{inv.fbr_invoice_number}</b> — sent {fmt.date(inv.fbr_sent_at?.slice(0, 10))}</Banner>
      ) : null}

      {/* printable invoice */}
      <Card className="print-area">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl grad-primary grid place-items-center text-white font-extrabold text-lg print:!bg-none print:!text-black print:border print:border-black">{company?.logo_text || company?.abbr?.slice(0, 2)}</div>
            <div>
              <div className="font-extrabold text-[19px] tracking-tight print:text-black">{company?.name}</div>
              <div className="text-[12px] text-[var(--muted)] print:text-gray-600">{inv.seller_ntn_cnic ? `NTN/CNIC: ${inv.seller_ntn_cnic}` : ""}</div>
              {printOpts.letterhead && company?.letterhead_text ? <div className="text-[11px] italic text-[var(--muted)] print:text-gray-600 mt-0.5">{company.letterhead_text}</div> : null}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[24px] font-extrabold tracking-tight print:text-black">{inv.kind === "return" ? "CREDIT NOTE" : "SALES INVOICE"}</div>
            <div className="font-bold text-[15px] mt-0.5 print:text-black">{inv.name || `Draft #${inv.id}`}</div>
            <Badge color={statusColor[inv.status]}>{STATUS_LABEL[inv.status]}</Badge>
            {isPlain ? <div className="text-[11px] font-bold tracking-wider print:text-black mt-0.5">— WITHOUT SALES TAX —</div> : null}
            {inv.fbr_invoice_number ? <div className="text-[12px] mt-1 font-bold text-[var(--ok)] print:text-black">FBR DI# {inv.fbr_invoice_number}</div> : null}
            {printMode === "schedule3" ? <div className="text-[11px] font-bold mt-0.5 tracking-wider print:text-black">— THIRD SCHEDULE (MRP / RETAIL PRICE) —</div> : null}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 mt-6 text-sm">
          <div>
            <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1">Bill To</div>
            <div className="font-bold print:text-black">{inv.customer_name}</div>
            <div className="text-[var(--muted)] print:text-gray-600">{inv.buyer_ntn_cnic ? `NTN/CNIC: ${inv.buyer_ntn_cnic}` : "—"}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1">Dates</div>
            <div className="print:text-black">Posting: <b>{fmt.date(inv.posting_date)}</b></div>
            <div className="text-[var(--muted)] print:text-gray-600">Due: {fmt.date(inv.due_date)}</div>
          </div>
          <div className="sm:text-right">
            {qr ? <img src={qr.qr_data_uri} alt="Invoice QR" className="w-[92px] h-[92px] sm:ml-auto rounded-lg border border-[var(--border)]" /> : null}
            <div className="text-[10px] text-[var(--muted)] mt-1">Scan to verify online</div>
            {bc ? <img src={bc.data_uri} alt={bc.value} className="sm:ml-auto mt-2 rounded border border-[var(--border)] bg-white p-1 max-w-[160px]" /> : null}
          </div>
        </div>

        {printMode === "schedule3" ? (
          <table className="w-full tbl text-[13px] mt-6 print:text-black">
            <thead>
              <tr><th className="!text-right">S#</th><th>Item</th><th className="!text-right">Retail Price (MRP)</th><th className="!text-right">Qty</th><th className="!text-right">Retail Value</th><th className="!text-right">Sales Tax</th><th className="!text-right">Value incl ST</th></tr>
            </thead>
            <tbody>
              {inv.items.map((l, i) => {
                const mrp = Number((l as any).retail_price) || Number(l.rate);
                const retailVal = mrp * Number(l.qty);
                return (
                  <tr key={l.id}>
                    <td className="!text-right text-[var(--muted)]">{i + 1}</td>
                    <td><div className="font-semibold">{l.item_name}</div><div className="text-[10px] text-[var(--muted)]">{l.item_code}{l.description ? ` · ${l.description}` : ""}</div>{(l as any).sale_type_name || (l as any).tax_profile_name ? <div className="text-[9.5px] font-bold text-[var(--accent)] mt-0.5">{[(l as any).sale_type_name, (l as any).tax_profile_name].filter(Boolean).join(" · ")}</div> : null}</td>
                    <td className="!text-right">{fmt.money(mrp)}</td>
                    <td className="!text-right">{fmt.num(l.qty)}</td>
                    <td className="!text-right">{fmt.money(retailVal)}</td>
                    <td className="!text-right">{fmt.money(l.sales_tax)}</td>
                    <td className="!text-right font-bold">{fmt.money(retailVal + Number(l.sales_tax))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
        <table className="w-full tbl text-[13px] mt-6 print:text-black">
          <thead>
            <tr><th>Item</th><th>HS</th><th className="!text-right">Qty</th><th className="!text-right">Rate</th><th className="!text-right">Net</th>{!isPlain ? <><th className="!text-right">ST</th><th className="!text-right">Other Tax</th></> : null}<th className="!text-right">Gross</th></tr>
          </thead>
          <tbody>
            {inv.items.map((l) => (
              <tr key={l.id}>
                <td><div className="font-semibold">{l.item_name}</div><div className="text-[10px] text-[var(--muted)]">{l.item_code}{l.description ? ` · ${l.description}` : ""}</div>{(l as any).sale_type_name || (l as any).tax_profile_name ? <div className="text-[9.5px] font-bold text-[var(--accent)] mt-0.5">{[(l as any).sale_type_name, (l as any).tax_profile_name].filter(Boolean).join(" · ")}</div> : null}</td>
                <td className="text-[12px]">{(l as any).hs_code_name || ((l as any).hs_code ? `#${l.hs_code}` : "-")}</td>
                <td className="!text-right">{fmt.num(l.qty)}</td>
                <td className="!text-right">{fmt.num(l.rate)}</td>
                <td className="!text-right">{fmt.num(l.net_amount)}</td>
                {!isPlain ? <><td className="!text-right">{fmt.num(l.sales_tax)}</td>
                <td className="!text-right">{fmt.num(Number(l.further_tax) + Number(l.extra_tax) + Number((l as any).custom_tax || 0))}</td></> : null}
                <td className="!text-right font-bold">{fmt.num(l.gross_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
        {printMode === "schedule3" ? (
          <div className="text-[10.5px] text-[var(--muted)] mt-2 italic print:text-gray-600">Third Schedule of the Sales Tax Act, 1990 — supplies charged to tax on retail price (MRP) basis.</div>
        ) : null}

        <div className="grid sm:grid-cols-2 gap-6 mt-6">
          <div className="text-[12px]">
            <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--muted)] mb-2">Tax Breakdown</div>
            {isPlain ? <div className="text-[var(--muted)] print:text-black">Without sales tax</div> :
              (inv.tax_breakdown || []).filter((b) => b.amount).map((b) => (
              <div key={b.label} className="flex justify-between py-1 border-b border-[var(--border)] print:text-black">
                <span>{b.label}</span><span className="font-semibold">{fmt.money(b.amount)}</span>
              </div>
            ))}
            {inv.remarks ? <p className="mt-3 text-[var(--muted)] print:text-gray-600">{inv.remarks}</p> : null}
          </div>
          <div className="text-sm space-y-1.5 print:text-black">
            <Row label="Net Total" value={fmt.money(inv.net_total)} />
            {Number(inv.discount_amount) ? <Row label="Discount" value={`- ${fmt.money(inv.discount_amount)}`} /> : null}
            {!isPlain ? <Row label="Total Tax" value={fmt.money(inv.total_tax)} /> : null}
            <div className="flex justify-between text-[17px] font-extrabold pt-2 border-t border-[var(--border)]"><span>Grand Total</span><span>{fmt.money(inv.grand_total)}</span></div>
            <Row label="Paid" value={fmt.money(inv.paid_amount)} />
            <div className={`flex justify-between font-bold ${outstanding > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"} print:!text-black`}><span>Balance Due</span><span>{fmt.money(inv.outstanding)}</span></div>
          </div>
        </div>
        {printOpts.bank && company?.bank_details ? (
          <div className="mt-4 rounded-lg border border-[var(--border)] p-3 text-[12px] print:text-black">
            <div className="text-[10.5px] uppercase tracking-wider font-bold text-[var(--muted)] mb-1">Bank Details</div>
            <div className="whitespace-pre-line">{company.bank_details}</div>
          </div>
        ) : null}
        {printOpts.warranty ? (
          <div className="mt-4 rounded-lg border-2 border-dashed border-[var(--border)] p-4 print:text-black">
            <div className="text-[13px] font-extrabold tracking-wider text-center">WARRANTY SLIP — {inv.name || `Draft #${inv.id}`}</div>
            <table className="w-full tbl text-[12px] mt-3">
              <thead><tr><th className="!text-right">S#</th><th>Item</th><th className="!text-right">Qty</th><th>Warranty terms</th></tr></thead>
              <tbody>
                {inv.items.map((l, i) => (
                  <tr key={l.id}><td className="!text-right text-[var(--muted)]">{i + 1}</td><td>{l.item_name}</td><td className="!text-right">{fmt.num(l.qty)}</td><td className="text-[var(--muted)]">{l.warranty_terms || "Standard manufacturer warranty — 12 months against manufacturing defects."}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between mt-8 text-[11px] text-[var(--muted)]">
              <span>Customer signature: ____________________</span>
              <span>Authorized stamp: ____________________</span>
            </div>
          </div>
        ) : null}
        <div className="text-[10px] text-[var(--muted)] mt-6 pt-3 border-t border-[var(--border)] print:text-gray-500">
          This is a digitally generated invoice. Verify authenticity by scanning the QR code — no login required.
        </div>
      </Card>

      {/* payments */}
      <Card className="no-print">
        <h3 className="font-bold mb-3">Payments</h3>
        <PaymentsList invoiceId={inv.id} refresh={inv.paid_amount + inv.status} />
      </Card>

      {/* QR modal */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Public QR Code & Verification Link">
        <div className="flex flex-col items-center gap-4 py-2">
            {qr ? <img src={qr.qr_data_uri} className="w-56 h-56 rounded-xl border border-[var(--border)] p-3 bg-white" /> : <Spinner />}
            <Btn variant="outline" size="sm" onClick={() => { setQrOpen(false); setTimeout(() => window.print(), 250); }} title="Print or save as PDF via the browser dialog"><Printer size={14} /> Download PDF</Btn>
          <p className="text-sm text-[var(--muted)] text-center">Anyone can scan this code to verify the invoice online — <b>no login required</b>. Perfect for printing on receipts.</p>
          {qr ? (
            <div className="flex items-center gap-2 w-full">
              <Input readOnly value={qr.public_url} className="!text-[12px]" />
              <Btn variant="outline" size="sm" onClick={() => copy(qr.public_url)}><Copy size={14} /></Btn>
            </div>
          ) : null}
          {bc ? (
            <div className="flex flex-col items-center gap-1 pt-1 border-t border-[var(--border)] w-full">
              <img src={bc.data_uri} alt={bc.value} className="rounded border border-[var(--border)] bg-white p-1 max-w-[240px]" />
              <span className="text-[11px] text-[var(--muted)] font-mono">{bc.value}</span>
            </div>
          ) : null}
        </div>
      </Modal>

      {/* payment modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Payment">
        <div className="space-y-4">
          <Field label="Posting date"><Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
          <Field label="Mode">
            <Select value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>
              <option value="cash">Cash</option><option value="card">Card</option>
              <option value="bank">Bank Transfer</option><option value="wallet">Mobile Wallet</option>
              <option value="online">Online</option><option value="cheque">Cheque</option>
            </Select>
          </Field>
          <Field label="Amount" hint={`Outstanding: ${fmt.money(inv.outstanding)}`}>
            <Input type="number" step="any" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setPayOpen(false)}>Cancel</Btn>
            <Btn onClick={makePayment} loading={busy === "pay"} disabled={!Number(pay.amount) || Number(pay.amount) > outstanding + 0.01}>Post payment</Btn>
          </div>
        </div>
      </Modal>

      {/* FBR response viewer */}
      <Modal open={respOpen} onClose={() => setRespOpen(false)} title="FBR request/response (debug)" wide>
        <pre className="text-[11.5px] bg-[var(--bg-soft)] border border-[var(--border)] rounded-[10px] p-3 overflow-auto max-h-[50vh]">{JSON.stringify(inv.fbr_response, null, 2)}</pre>
      </Modal>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex justify-between"><span className="text-[var(--muted)] print:text-gray-600">{label}</span><span className="font-semibold">{value}</span></div>;
}

function PaymentsList({ invoiceId, refresh }: { invoiceId: number; refresh: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api.get(`/payments/`).then((all) => setRows(all.filter((p: any) => p.invoice === invoiceId)));
  useEffect(() => { load().catch(() => {}); }, [refresh]);
  if (rows.length === 0) return <p className="text-sm text-[var(--muted)]">No payments recorded yet.</p>;
  return (
    <table className="w-full tbl text-sm">
      <thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th className="!text-right">Amount</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>{fmt.date(p.posting_date)}</td>
            <td><Badge>{p.mode_display}</Badge></td>
            <td className="text-[var(--muted)]">{p.reference || "-"}</td>
            <td className="!text-right font-bold">{fmt.money(p.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
