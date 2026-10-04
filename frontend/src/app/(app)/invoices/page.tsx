"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, FileText, Plus, Printer, Send } from "lucide-react";
import { api, downloadCsv, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Spinner } from "@/components/ui";
import { DataTable, type Col } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, filtersToParams } from "@/components/Filters";
import { statusColor, STATUS_LABEL, type Invoice } from "@/lib/types";

export default function InvoicesPage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Invoice[] | null>(null);
  const [sel, setSel] = useState<Set<number | string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  const [customers, setCustomers] = useState<any[]>([]);

  useEffect(() => { if (company) api.get("/customers/").then((d) => setCustomers(d.results || d || [])).catch(() => {}); }, [company]);

  const bulkSend = async () => {
    const targets = (rows || []).filter((r) => sel.has(r.id) && !r.fbr_invoice_number && ["submitted", "paid", "partly_paid"].includes(r.status));
    if (!targets.length) return toast("Selected rows have nothing sendable (already sent or not submitted)", "err");
    setBulkBusy(true);
    let ok = 0, fail = 0;
    for (const inv of targets) {
      try { const r = await api.post(`/invoices/${inv.id}/send_to_fbr/`); r.ok ? ok++ : fail++; } catch { fail++; }
    }
    setBulkBusy(false);
    toast(`Bulk send finished — accepted: ${ok}, faulted/skipped: ${fail}`, ok && !fail ? "ok" : "err");
    setSel(new Set()); load();
  };

  const quickSend = async (r: Invoice, e: React.MouseEvent) => {
    e.stopPropagation();
    try { const res = await api.post(`/invoices/${r.id}/send_to_fbr/`); toast(res.ok ? `FBR accepted — # ${res.fbr?.invoiceNumber || ""}` : "FBR responded with a fault — open invoice for details", res.ok ? "ok" : "err"); load(); }
    catch (err: any) { toast(err.message, "err"); }
  };
  const quickClone = async (r: Invoice, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Clone ${r.name || `draft #${r.id}`} into a new draft?`)) return;
    try { const res = await api.post(`/invoices/${r.id}/clone/`); toast("Cloned to draft"); router.push(`/invoices/${res.id}`); }
    catch (err: any) { toast(err.message, "err"); }
  };

  const q = filtersToParams(filters);
  const load = () => { setRows(null); api.get(`/invoices/${q}`).then((d) => setRows(d.results || d || [])).catch(() => setRows([])); };
  useEffect(() => { if (company) load(); }, [company, q]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const selIds = [...sel].filter((x) => typeof x === "number" || /^\d+$/.test(String(x)));
  const bulkCsv = () => downloadCsv(`/export/invoices/?ids=${selIds.join(",")}`, "invoices-selected");
  const bulkPdf = () => window.open(`/print/invoices?ids=${selIds.join(",")}`, "_blank");

  if (!rows) return <Spinner />;

  const cols: Col<Invoice>[] = [
    { key: "name", label: "Invoice #", render: (r) => <span className="font-bold">{r.name || `Draft #${r.id}`}{r.is_pos ? <> <Badge color="text-[var(--accent)]">POS</Badge></> : null}</span> },
    { key: "customer_name", label: "Customer" },
    { key: "posting_date", label: "Date", render: (r) => <span className="text-[var(--muted)]">{fmt.date(r.posting_date)}</span> },
    { key: "status", label: "Status", render: (r) => <Badge color={statusColor[r.status]}>{STATUS_LABEL[r.status]}</Badge> },
    { key: "fbr_invoice_number", label: "FBR #", render: (r) => r.fbr_invoice_number ? <Badge color="text-[var(--ok)]">{r.fbr_invoice_number}</Badge> : <span className="text-[var(--muted)] text-[12px]">—</span> },
    { key: "total_tax", label: "Tax", render: (r) => <span className="text-[var(--muted)]">{fmt.money(r.total_tax)}</span> },
    { key: "grand_total", label: <div className="text-right w-full">Total</div>, render: (r) => <div className="text-right font-bold">{fmt.money(r.grand_total)}</div> },
    { key: "outstanding", label: <div className="text-right">Due</div>, render: (r) => <div className={`text-right font-semibold ${Number(r.outstanding) > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{fmt.money(r.outstanding)}</div> },
    { key: "id", label: <div className="text-right">Actions</div>, render: (r) => (
      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        {!r.fbr_invoice_number && (r.status === "submitted" || r.status === "paid" || r.status === "partly_paid") ? (
          <Btn variant="ghost" size="sm" title="Send to FBR" onClick={(e) => quickSend(r, e as any)}><Send size={13} /></Btn>
        ) : null}
        <Btn variant="ghost" size="sm" title="Open / print" onClick={(e) => { e.stopPropagation(); router.push(`/invoices/${r.id}`); }}><Printer size={13} /></Btn>
        <Btn variant="ghost" size="sm" title="Clone to draft" onClick={(e) => quickClone(r, e as any)}><Copy size={13} /></Btn>
      </div>
    ) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">{rows.length} invoices in this workspace · click a row for details, FBR send, payments & QR</p>
        <div className="flex gap-2 items-center">
          <button onClick={() => downloadCsv(`/export/invoices/${q}`)} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--primary)] hover:underline"><Download size={14} /> CSV (filtered)</button>
          <Link href="/invoices/new"><Btn><Plus size={16} /> New Invoice</Btn></Link>
        </div>
      </div>
      <Filters value={filters} onChange={setFilters} showSearch={false}
        partyOptions={(customers || []).map((c) => ({ id: c.id, label: c.name, hint: c.tax_id || undefined }))}
        partyLabel="Any customer…" />
      <DataTable cols={cols} rows={rows} onRow={(r) => router.push(`/invoices/${r.id}`)} searchKeys={["name", "customer_name", "fbr_invoice_number"]} exportUrl={`/export/invoices/${q}`} emptyTitle="No invoices match these filters"
        selectable selection={sel} onSelectionChange={setSel}
        bulkBar={<>
          <span className="text-[12.5px] font-bold text-[var(--muted)]">{sel.size} invoice(s) selected:</span>
          <Btn size="sm" onClick={bulkSend} loading={bulkBusy}><Send size={13} /> Send selected to FBR</Btn>
          <Btn size="sm" variant="outline" onClick={bulkCsv}><Download size={13} /> Export CSV</Btn>
          <Btn size="sm" variant="outline" onClick={bulkPdf}><FileText size={13} /> Print / PDF</Btn>
          <Btn size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Btn>
        </>} />
    </div>
  );
}
