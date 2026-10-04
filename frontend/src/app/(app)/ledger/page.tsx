"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, Download, ExternalLink, Printer } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Empty, Spinner } from "@/components/ui";
import { Combobox } from "@/components/Combobox";
import { Filters, FilterState, emptyFilters, filtersToParams } from "@/components/Filters";
import { statusColor, STATUS_LABEL } from "@/lib/types";

type Row = {
  date: string; type: string; ref: string; debit: number; credit: number;
  doc_id: number | null; doc_url: string | null; due: string | null;
  status: string | null; outstanding: number | null; balance: number;
};

function LedgerInner() {
  const { company, toast } = useApp();
  const params = useSearchParams();
  const [kind, setKind] = useState<"customer" | "supplier">("customer");
  const [partyId, setPartyId] = useState<string>("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!company) return;
    api.get("/customers/").then((d) => setCustomers(d.results || d || [])).catch(() => setCustomers([]));
    api.get("/suppliers/").then((d) => setSuppliers(d.results || d || [])).catch(() => setSuppliers([]));
  }, [company]);

  // deep-link: /ledger?party=customer:5&period=today
  useEffect(() => {
    const p = params.get("party") || "";
    if (p.startsWith("customer:")) { setKind("customer"); setPartyId(p.split(":")[1]); }
    if (p.startsWith("supplier:")) { setKind("supplier"); setPartyId(p.split(":")[1]); }
    const per = params.get("period"); if (per) setFilters((f) => ({ ...f, period: per }));
  }, [params]);

  const load = async () => {
    if (!partyId) { setData(null); return; }
    setBusy(true);
    try { setData(await api.get(`/party-ledger/?party=${kind}:${partyId}${filtersToParams(filters).replace("?", "&").replace("&customer=", "&x=")}`)); }
    catch (e: any) { toast(e.message, "err"); setData(null); }
    setBusy(false);
  };
  useEffect(() => { load(); }, [company, partyId, filters]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [["Date", "Type", "Reference", "Debit", "Credit", "Balance", "Status", "Outstanding"]];
    rows.push([fmt.date(data.opening.date), "Opening", data.opening.ref, "", "", String(data.opening.balance), "", ""]);
    (data.rows || []).forEach((r: Row) => rows.push([fmt.date(r.date), r.type, r.ref, String(r.debit), String(r.credit), String(r.balance), r.status || "", String(r.outstanding ?? "")]));
    rows.push([], ["", "CLOSING BALANCE", "", String(data.total_debit || ""), String(data.total_credit || ""), String(data.closing_balance), "", ""]);
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replaceAll(`"`, `""`)}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `ledger-${kind}-${data.party?.name || partyId}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  const pos = (n: number) => `money ${n >= 0 ? "" : "!"}`;

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight flex items-center gap-2"><BookOpen size={19} className="text-[var(--primary)]" /> Party Ledger</h2>
          <p className="text-[12px] text-[var(--muted)]">Full debit/credit history with running balance — payments, invoices & purchases per party.</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="outline" size="sm" onClick={exportCsv} disabled={!data}><Download size={14} /> CSV</Btn>
          <Btn variant="outline" size="sm" onClick={() => window.print()} disabled={!data}><Printer size={14} /> Print</Btn>
        </div>
      </div>

      <Card className="!p-3.5 no-print">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex rounded-lg overflow-hidden border border-[var(--border)]">
            {(["customer", "supplier"] as const).map((k) => (
              <button key={k} onClick={() => { setKind(k); setPartyId(""); }}
                className={`px-3.5 py-2 text-[12.5px] font-bold transition-colors ${kind === k ? "bg-[var(--primary)] text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
                {k === "customer" ? "Customers" : "Suppliers"}
              </button>
            ))}
          </div>
          <div className="w-72"><Combobox big value={partyId || null} onChange={(v) => setPartyId(v == null ? "" : String(v))}
            options={(kind === "customer" ? customers : suppliers).map((c) => ({ id: c.id, label: c.name, hint: (c.tax_id || c.ntn || c.phone) || undefined }))}
            placeholder={`Select ${kind}…`} /></div>
          {data ? (
            <div className="ml-auto flex items-center gap-4 text-[12px]">
              <div><div className="text-[10.5px] uppercase font-bold text-[var(--muted)]">Closing balance</div><div className="font-extrabold text-[15px] text-grad">{fmt.money(data.closing_balance)}</div></div>
              <div><div className="text-[10.5px] uppercase font-bold text-[var(--muted)]">{kind === "customer" ? "Receivable" : "Payable"}</div><div className={`font-extrabold text-[15px] ${data.receivables > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{fmt.money(data.receivables)}</div></div>
            </div>
          ) : null}
        </div>
      </Card>
      <div className="no-print"><Filters value={filters} onChange={setFilters} showSearch={false} /></div>

      {!partyId ? <Card><Empty title="Pick a party to view the ledger" sub={`Choose a ${kind} above — the full account history appears here.`} /></Card> :
        busy && !data ? <Spinner label="Computing ledger…" /> :
        data ? (
          <Card className="!p-0 overflow-hidden print-area">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-extrabold text-[16px]">{data.party.name} <Badge>{kind}</Badge></div>
                <div className="text-[11.5px] text-[var(--muted)]">{data.period.from} → {data.period.to} · {data.rows.length} entries · company {company?.name}</div>
              </div>
              <div className="text-right text-[12px]"><div className="text-[10.5px] uppercase font-bold text-[var(--muted)]">Opening</div><div className="font-extrabold">{fmt.money(data.opening.balance)}</div></div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full tbl text-[12.5px] min-w-[860px]">
                <thead>
                  <tr><th>Date</th><th>Type</th><th>Reference</th><th>Due</th><th>Status</th>
                    <th className="!text-right">Debit</th><th className="!text-right">Credit</th><th className="!text-right">Balance</th><th className="!text-right">Outstanding</th><th /></tr>
                </thead>
                <tbody>
                  <tr className="bg-[var(--bg-soft)]">
                    <td className="text-[var(--muted)]">{fmt.date(data.opening.date)}</td>
                    <td colSpan={4} className="font-bold">{data.opening.ref}</td>
                    <td className="!text-right" /><td className="!text-right" />
                    <td className={`!text-right ${pos(data.opening.balance)}`}>{fmt.money(data.opening.balance)}</td><td /><td />
                  </tr>
                  {(data.rows || []).map((r: Row, i: number) => (
                    <tr key={i}>
                      <td className="text-[var(--muted)] whitespace-nowrap">{fmt.date(r.date)}</td>
                      <td className="text-[var(--muted)]">{r.type}</td>
                      <td className="font-semibold">{r.ref}</td>
                      <td className={`whitespace-nowrap ${r.status === "submitted" && r.due && r.due < new Date().toISOString().slice(0, 10) && (r.outstanding || 0) > 0 ? "text-[var(--danger)] font-bold" : "text-[var(--muted)]"}`}>
                        {r.due ? fmt.date(r.due) : "—"}
                      </td>
                      <td>{r.status ? <Badge color={statusColor[r.status] || ""}>{STATUS_LABEL[r.status] || r.status}</Badge> : null}</td>
                      <td className={`!text-right ${r.debit ? "font-bold" : "text-[var(--muted)]"}`}>{r.debit ? fmt.money(r.debit) : "—"}</td>
                      <td className={`!text-right ${r.credit ? "font-bold" : "text-[var(--muted)]"}`}>{r.credit ? fmt.money(r.credit) : "—"}</td>
                      <td className={`!text-right ${pos(r.balance)}`}>{fmt.money(r.balance)}</td>
                      <td className={`!text-right ${(r.outstanding || 0) > 0 ? "text-[var(--warn)] font-bold" : "text-[var(--muted)]"}`}>{r.outstanding != null ? fmt.money(r.outstanding) : "—"}</td>
                      <td>{r.doc_url ? <Link href={r.doc_url} className="no-print inline-flex text-[var(--primary)] hover:underline"><ExternalLink size={13} /></Link> : null}</td>
                    </tr>
                  ))}
                  <tr className="bg-[var(--bg-soft)] font-extrabold">
                    <td colSpan={5} className="text-[12px] uppercase tracking-wider">Totals ({data.rows.length} entries)</td>
                    <td className="!text-right">{fmt.money(data.total_debit)}</td>
                    <td className="!text-right">{fmt.money(data.total_credit)}</td>
                    <td className={pos(data.closing_balance)}>{fmt.money(data.closing_balance)}</td><td /><td />
                  </tr>
                </tbody>
              </table>
            </div>
            {(data.rows || []).length === 0 ? <div className="p-6"><Empty title="No activity in this period" sub="Widen the date filters above." /></div> : null}
          </Card>
        ) : null}
    </div>
  );
}

export default function LedgerPage() { return <Suspense fallback={<Spinner />}><LedgerInner /></Suspense>; }
