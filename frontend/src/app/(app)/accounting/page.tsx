"use client";
import { useEffect, useState } from "react";
import { Scale } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Card, Spinner, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import type { Account, GLEntry } from "@/lib/types";

function PaymentsTab() {
  const { company } = useApp();
  const [rows, setRows] = useState<any[] | null>(null);
  const [invoices, setInvoices] = useState<Record<number, string>>({});
  const load = async () => {
    const [p, inv] = await Promise.all([api.get("/payments/"), api.get("/invoices/")]);
    const map: Record<number, string> = {};
    inv.forEach((i: any) => { map[i.id] = `${i.name} — ${i.customer_name}`; });
    setInvoices(map); setRows(p);
  };
  useEffect(() => { if (company) { setRows(null); load().catch(() => setRows([])); } }, [company]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);
  if (!rows) return <Spinner />;
  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-w-3xl">
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Payments</div><div className="text-[24px] font-extrabold mt-1">{rows.length}</div></Card>
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Total Collected</div><div className="text-[24px] font-extrabold mt-1 text-grad">{fmt.money(total)}</div></Card>
      </div>
      <DataTable cols={[
        { key: "posting_date", label: "Date", render: (r) => <span className="text-[var(--muted)]">{fmt.date(r.posting_date)}</span> },
        { key: "invoice", label: "Invoice", render: (r) => <span className="font-semibold">{invoices[r.invoice] || `#${r.invoice}`}</span> },
        { key: "mode_display", label: "Mode", render: (r) => <Badge>{r.mode_display || r.mode}</Badge> },
        { key: "reference", label: "Reference", render: (r) => <span className="text-[var(--muted)]">{r.reference || "—"}</span> },
        { key: "amount", label: <div className="text-right">Amount</div>, render: (r) => <div className="text-right font-extrabold text-[var(--ok)]">{fmt.money(r.amount)}</div> },
      ]} rows={rows} searchKeys={["mode", "reference"]} exportUrl="/export/payments/" />
    </div>
  );
}

export default function AccountingPage() {
  const { company } = useApp();
  const [tab, setTab] = useState("General Ledger");
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [gl, setGl] = useState<GLEntry[] | null>(null);
  const [tb, setTb] = useState<any>(null);
  const [pnl, setPnl] = useState<any>(null);

  const load = async () => {
    const [a, g, t, p] = await Promise.all([
      api.get("/accounts/"), api.get("/gl-entries/"),
      api.get("/reports/trial-balance/"), api.get("/reports/pnl/"),
    ]);
    setAccounts(a); setGl(g); setTb(t); setPnl(p);
  };
  useEffect(() => { if (company) { setAccounts(null); load().catch(() => {}); } }, [company]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  if (!accounts || !gl || !tb || !pnl) return <Spinner label="Loading the books…" />;

  const TYPES: Record<string, string> = { asset: "Assets", liability: "Liabilities", equity: "Equity", income: "Income", expense: "Expenses" };

  return (
    <div className="space-y-5">
      <Tabs tabs={["General Ledger", "Chart of Accounts", "Trial Balance", "Profit & Loss", "Payments"]} active={tab} onChange={setTab} />

      {tab === "Payments" ? <PaymentsTab /> : null}

      {tab === "General Ledger" ? (
        <>
          <p className="text-sm text-[var(--muted)]">{gl.length} entries — append-only; every invoice/payment/stock entry posts here automatically.</p>
          <DataTable cols={[
            { key: "posting_date", label: "Date", render: (r) => <span className="text-[var(--muted)] whitespace-nowrap">{fmt.date(r.posting_date)}</span> },
            { key: "account_name", label: "Account", render: (r) => <span className="font-semibold">{r.account_name}</span> },
            { key: "voucher_type", label: "Voucher", render: (r) => <Badge className="capitalize">{String(r.voucher_type).replace(/_/g, " ")} #{r.voucher_id}</Badge> },
            { key: "party", label: "Party", render: (r) => <span className="text-[12.5px]">{r.party || "—"}</span> },
            { key: "debit", label: <div className="text-right">Debit</div>, render: (r) => <div className="text-right font-semibold text-[var(--ok)]">{Number(r.debit) ? fmt.money(r.debit) : ""}</div> },
            { key: "credit", label: <div className="text-right">Credit</div>, render: (r) => <div className="text-right font-semibold text-[var(--danger)]">{Number(r.credit) ? fmt.money(r.credit) : ""}</div> },
          ]} rows={gl} searchKeys={["account_name", "party", "voucher_type"]} exportUrl="/export/ledger/" />
        </>
      ) : null}

      {tab === "Chart of Accounts" ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Object.entries(TYPES).map(([t, label]) => (
            <Card key={t} className="!p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border)] font-bold grad-soft flex justify-between">
                <span>{label}</span>
                <span className="text-[12px] text-[var(--muted)] font-semibold">
                  {fmt.money(accounts.filter((a) => a.account_type === t && !a.is_group).reduce((s, a) => s + Math.abs(a.balance), 0))}
                </span>
              </div>
              {accounts.filter((a) => a.account_type === t && !a.is_group).map((a) => (
                <div key={a.id} className="px-4 py-2.5 flex justify-between items-center border-b border-[var(--border)] last:border-0">
                  <span className="text-[13.5px] font-semibold">{a.name}</span>
                  <span className={`text-[13px] font-bold ${a.balance < 0 && t !== "liability" && t !== "income" ? "text-[var(--danger)]" : ""}`}>{fmt.money(Math.abs(a.balance))}</span>
                </div>
              ))}
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "Trial Balance" ? (
        <Card className="!p-0 overflow-hidden max-w-3xl">
          <div className="px-5 py-4 border-b border-[var(--border)] flex items-center gap-3">
            <Scale size={18} className="text-[var(--primary)]" />
            <h3 className="font-bold">Trial Balance</h3>
            <Badge color={tb.balanced ? "text-[var(--ok)] border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--ok)_10%,transparent)]" : "text-[var(--danger)]"}>
              {tb.balanced ? "✓ Balanced" : "✗ Out of balance"}
            </Badge>
          </div>
          <table className="w-full tbl text-sm">
            <thead><tr><th>Account</th><th className="!text-right">Debit</th><th className="!text-right">Credit</th></tr></thead>
            <tbody>
              {tb.rows.map((r: any, i: number) => (
                <tr key={i}>
                  <td className="font-semibold">{r.account}</td>
                  <td className="!text-right text-[var(--ok)] font-semibold">{r.debit ? fmt.money(r.debit) : ""}</td>
                  <td className="!text-right text-[var(--danger)] font-semibold">{r.credit ? fmt.money(r.credit) : ""}</td>
                </tr>
              ))}
              <tr className="font-extrabold bg-[var(--bg-soft)]">
                <td>Total</td>
                <td className="!text-right">{fmt.money(tb.total_debit)}</td>
                <td className="!text-right">{fmt.money(tb.total_credit)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === "Profit & Loss" ? (
        <div className="grid md:grid-cols-3 gap-4 max-w-4xl">
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Income</div><div className="text-[26px] font-extrabold text-[var(--ok)] mt-1">{fmt.money(pnl.income)}</div></Card>
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Expenses / COGS</div><div className="text-[26px] font-extrabold text-[var(--danger)] mt-1">{fmt.money(pnl.expenses)}</div></Card>
          <Card className="grad-soft">
            <div className="text-[12px] uppercase font-bold text-[var(--muted)]">Net Profit</div>
            <div className={`text-[26px] font-extrabold mt-1 ${pnl.net_profit >= 0 ? "text-grad" : "text-[var(--danger)]"}`}>{fmt.money(pnl.net_profit)}</div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
