"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Field, Input, Spinner, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, filtersToRange } from "@/components/Filters";

/** Upstream fixture parity: "FBR Sales Summary" report — every submitted
    invoice with its FBR number + per-component tax columns. */
function FBRSalesSummary({ from, to, due }: { from: string; to: string; due: string }) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api.get(`/invoices/?from=${from}&to=${to}${due ? `&due=${due}` : ""}`)
    .then((d: any) => setRows((d.results || d || []).filter((i: any) => i.status !== "draft" && i.status !== "cancelled")))
    .catch(() => setRows([]));
  useEffect(() => { if (company) load(); }, [company, from, to, due]);
  const comp = (inv: any, label: string) => (inv.tax_breakdown || []).find((b: any) => b.label === label)?.amount || 0;
  const T = rows.reduce((a, r) => ({
    net: a.net + Number(r.net_total), st: a.st + comp(r, "Sales Tax"), ft: a.ft + comp(r, "Further Tax"),
    et: a.et + comp(r, "Extra Tax"), grand: a.grand + Number(r.grand_total),
  }), { net: 0, st: 0, ft: 0, et: 0, grand: 0 });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[["Invoices", rows.length], ["Net", fmt.money(T.net)], ["Sales Tax", fmt.money(T.st)], ["Further+Extra", fmt.money(T.ft + T.et)], ["Grand", fmt.money(T.grand)]].map(([k, v]) => (
          <Card key={k as string}><div className="text-[11px] uppercase font-bold text-[var(--muted)]">{k}</div><div className="text-[18px] font-extrabold mt-1">{v}</div></Card>
        ))}
      </div>
      <DataTable cols={[
        { key: "name", label: "Invoice #", render: (r: any) => <span className="font-bold">{r.name}</span> },
        { key: "posting_date", label: "Date", render: (r: any) => <span className="text-[var(--muted)]">{fmt.date(r.posting_date)}</span> },
        { key: "customer_name", label: "Customer" },
        { key: "fbr_invoice_number", label: "FBR Inv No", render: (r: any) => r.fbr_invoice_number ? <Badge color="text-[var(--ok)]">{r.fbr_invoice_number}</Badge> : <span className="text-[var(--muted)]">—</span> },
        { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{fmt.num(r.net_total)}</div> },
        { key: "st", label: <div className="text-right">Sales Tax</div>, render: (r: any) => <div className="text-right">{fmt.num(comp(r, "Sales Tax"))}</div> },
        { key: "ft", label: <div className="text-right">Further</div>, render: (r: any) => <div className="text-right">{fmt.num(comp(r, "Further Tax"))}</div> },
        { key: "et", label: <div className="text-right">Extra</div>, render: (r: any) => <div className="text-right">{fmt.num(comp(r, "Extra Tax"))}</div> },
        { key: "grand", label: <div className="text-right">Grand</div>, render: (r: any) => <div className="text-right font-bold">{fmt.num(r.grand_total)}</div> },
      ]} rows={rows} searchKeys={["name", "customer_name", "fbr_invoice_number"]} exportUrl="/export/invoices/" />
    </div>
  );
}

/** Upstream fixture parity: "FBR Item Wise" report — invoice-item grain with
    UoM + tax components, like the ERPNext report/FBR return view. */
function FBRItemWise({ from, to, due }: { from: string; to: string; due: string }) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api.get(`/invoices/?from=${from}&to=${to}${due ? `&due=${due}` : ""}`).then((d: any) => {
    const all = d.results || d || [];
    const flat: any[] = [];
    all.filter((i: any) => !["draft", "cancelled"].includes(i.status))
      .forEach((i: any) => i.items.forEach((l: any) => flat.push({
        id: `${i.id}-${l.id}`, invoice: i.name, date: i.posting_date,
        item_code: l.item_code, item_name: l.item_name, uom: l.uom_name || "",
        qty: Number(l.qty), rate: Number(l.rate), net: Number(l.net_amount || 0),
        st: Number(l.sales_tax || 0), ft: Number(l.further_tax || 0), et: Number(l.extra_tax || 0),
        total: Number(l.total_tax || 0), gross: Number(l.gross_amount || 0),
      })));
    setRows(flat);
  }).catch(() => setRows([]));
  useEffect(() => { if (company) load(); }, [company, from, to]);
  const T = rows.reduce((a, r) => ({ qty: a.qty + r.qty, net: a.net + r.net, tax: a.tax + r.total, gross: a.gross + r.gross }), { qty: 0, net: 0, tax: 0, gross: 0 });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Line rows", rows.length], ["Total Qty", fmt.num(T.qty)], ["Total Tax", fmt.money(T.tax)], ["Gross", fmt.money(T.gross)]].map(([k, v]) => (
          <Card key={k as string}><div className="text-[11px] uppercase font-bold text-[var(--muted)]">{k}</div><div className="text-[18px] font-extrabold mt-1">{v}</div></Card>
        ))}
      </div>
      <DataTable cols={[
        { key: "date", label: "Date", render: (r: any) => <span className="text-[var(--muted)] whitespace-nowrap">{fmt.date(r.date)}</span> },
        { key: "invoice", label: "Invoice", render: (r: any) => <span className="font-semibold">{r.invoice}</span> },
        { key: "item_name", label: "Item", render: (r: any) => <div><div className="font-bold">{r.item_name}</div><div className="text-[11px] text-[var(--muted)]">{r.item_code}{r.uom ? ` · ${r.uom}` : ""}</div></div> },
        { key: "qty", label: <div className="text-right">Qty</div>, render: (r: any) => <div className="text-right">{fmt.num(r.qty)}</div> },
        { key: "rate", label: <div className="text-right">Rate</div>, render: (r: any) => <div className="text-right">{fmt.num(r.rate)}</div> },
        { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{fmt.num(r.net)}</div> },
        { key: "st", label: <div className="text-right">ST</div>, render: (r: any) => <div className="text-right">{fmt.num(r.st)}</div> },
        { key: "fte", label: <div className="text-right">Further+Extra</div>, render: (r: any) => <div className="text-right">{fmt.num(r.ft + r.et)}</div> },
        { key: "gross", label: <div className="text-right">Gross</div>, render: (r: any) => <div className="text-right font-bold">{fmt.num(r.gross)}</div> },
      ]} rows={rows} searchKeys={["item_name", "item_code", "invoice"]} />
    </div>
  );
}

export default function ReportsPage() {
  const { company } = useApp();
  const [tab, setTab] = useState("Sales");
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  const range = filtersToRange(filters);
  const [sales, setSales] = useState<any[] | null>(null);
  const [totals, setTotals] = useState<any>(null);
  const [itemWise, setItemWise] = useState<any[]>([]);

  const rangeKey = `${filters.period}|${filters.date}|${filters.month}|${filters.year}|${filters.from}|${filters.to}|${filters.due}`;
  const load = async () => {
    const s = await api.get(`/reports/sales/?from=${range.from}&to=${range.to}${filters.due ? `&due=${filters.due}` : ""}`);
    setSales(s.rows); setTotals(s.totals); setItemWise(s.items);
  };
  useEffect(() => { if (company) { setSales(null); load().catch(() => setSales([])); } }, [company, rangeKey]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const chart = (sales || []).map((r) => ({ ...r, day: r.day?.slice(8, 10) + "/" + r.day?.slice(5, 7), total: Number(r.total) }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">Reports & Analytics</h2>
          <p className="text-sm text-[var(--muted)]">FBR-ready sales analytics with exports.</p>
        </div>
        <div className="ml-auto flex items-end gap-2">
          <Btn variant="outline" onClick={() => window.print()} className="mb-px">Print</Btn>
        </div>
      </div>

      {totals ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Invoices</div><div className="text-[24px] font-extrabold mt-1">{fmt.num(totals.count)}</div></Card>
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Sales</div><div className="text-[24px] font-extrabold mt-1 text-grad">{fmt.money(totals.total)}</div></Card>
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Tax Collected</div><div className="text-[24px] font-extrabold mt-1 text-[var(--accent)]">{fmt.money(totals.tax)}</div></Card>
          <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Avg / Invoice</div><div className="text-[24px] font-extrabold mt-1">{fmt.money(totals.count ? totals.total / totals.count : 0)}</div></Card>
        </div>
      ) : null}

      <Tabs tabs={[
        "Sales", "Item-wise Sales", "FBR Sales Summary", "FBR Item Wise", "FBR Sales Detail", "Sales Invoices Detail",
        "Sales by Group", "Purchases Detail", "Supplier Purchases", "Expenses Detail", "Expense GL", "Stock Consumption",
        "POS Closing", "POS Summary", "POS Item Wise", "POS Orders", "Sales Trend",
        "Sales Summary Cards", "Purchase Summary Cards", "Purchase Receipts", "Trial Balance", "Party TB",
      ]} active={tab} onChange={setTab} />

      <Filters value={filters} onChange={setFilters} showSearch={false} />
      {tab === "FBR Sales Summary" ? <FBRSalesSummary from={range.from} to={range.to} due={filters.due} /> : null}
      {tab === "FBR Item Wise" ? <FBRItemWise from={range.from} to={range.to} due={filters.due} /> : null}
      {tab === "POS Closing" ? <POSClosing from={range.from} to={range.to} /> : null}
      {tab === "Trial Balance" ? <TrialBalance from={range.from} to={range.to} /> : null}
      {tab === "Party TB" ? <PartyTB from={range.from} to={range.to} /> : null}
      {tab === "FBR Sales Detail" ? <FbrSalesDetail from={range.from} to={range.to} /> : null}
      {tab === "Sales Invoices Detail" ? <SalesInvoicesDetail from={range.from} to={range.to} /> : null}
      {tab === "Sales by Group" ? <SalesByGroup from={range.from} to={range.to} /> : null}
      {tab === "Purchases Detail" ? <PurchasesDetail from={range.from} to={range.to} /> : null}
      {tab === "Supplier Purchases" ? <SupplierWisePurchases from={range.from} to={range.to} /> : null}
      {tab === "Expenses Detail" ? <ExpensesDetail from={range.from} to={range.to} /> : null}
      {tab === "Expense GL" ? <ExpenseGL from={range.from} to={range.to} /> : null}
      {tab === "Stock Consumption" ? <StockConsumption from={range.from} to={range.to} /> : null}
      {tab === "POS Summary" ? <POSSalesSummary from={range.from} to={range.to} /> : null}
      {tab === "POS Item Wise" ? <POSItemWise from={range.from} to={range.to} /> : null}
      {tab === "POS Orders" ? <POSOrdersHistory from={range.from} to={range.to} /> : null}
      {tab === "Sales Trend" ? <SalesTrend from={range.from} to={range.to} /> : null}
      {tab === "Sales Summary Cards" ? <SalesInvoiceSummary from={range.from} to={range.to} /> : null}
      {tab === "Purchase Summary Cards" ? <PurchaseInvoiceSummary from={range.from} to={range.to} /> : null}
      {tab === "Purchase Receipts" ? <PurchaseReceiptsSummary from={range.from} to={range.to} /> : null}

      {tab === "Sales" ? (
        <Card>
          {!sales ? <Spinner /> : (
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={60} tickFormatter={(v) => fmt.num(v)} />
                  <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13 }} formatter={(v: any) => [fmt.money(v), "Total"]} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} fill="var(--primary)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      ) : null}

      {tab === "Item-wise Sales" ? (
        <DataTable cols={[
          { key: "items__item__code", label: "Code" },
          { key: "items__item__name", label: "Item", render: (r) => <span className="font-bold">{r.items__item__name}</span> },
          { key: "qty", label: <div className="text-right">Qty Sold</div>, render: (r) => <div className="text-right">{fmt.num(r.qty)}</div> },
          { key: "amount", label: <div className="text-right">Net Amount</div>, render: (r) => <div className="text-right font-bold">{fmt.money(r.amount)}</div> },
          { key: "share", label: <div className="text-right">Share</div>, render: (r) => {
            const total = itemWise.reduce((s, x) => s + Number(x.amount), 0);
            return <div className="text-right"><Badge>{total ? (Number(r.amount) / total * 100).toFixed(1) : 0}%</Badge></div>;
          } },
        ]} rows={itemWise.map((r, i) => ({ ...r, id: i }))} searchKeys={["items__item__name", "items__item__code"]} exportUrl="/export/invoices/" />
      ) : null}
    </div>
  );
}

/** Upstream parity: "POS Closing Summary" — one row per closed POS session. */
function POSClosing({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api.get("/pos-sessions/?status=closed").then((all: any[]) =>
    setRows(all.filter((s) => (s.closed_at || "").slice(0, 10) >= from && (s.closed_at || "").slice(0, 10) <= to))).catch(() => setRows([]));
  useEffect(() => { if (company) load(); }, [company, from, to]);
  const T = rows.reduce((a, s) => ({ inv: a.inv + s.invoice_count, sales: a.sales + s.sales_total, sent: a.sent + s.fbr_sent, pend: a.pend + s.fbr_not_sent, var_: a.var_ + (s.variance || 0) }), { inv: 0, sales: 0, sent: 0, pend: 0, var_: 0 });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[[ "Sessions", rows.length], ["Invoices", T.inv], ["Sales", fmt.money(T.sales)], ["FBR sent / pending", `${T.sent} / ${T.pend}`], ["Net variance", fmt.money(T.var_)]].map(([k, v]) => (
          <Card key={k as string}><div className="text-[11px] uppercase font-bold text-[var(--muted)]">{k}</div><div className="text-[18px] font-extrabold mt-1">{v}</div></Card>
        ))}
      </div>
      <DataTable cols={[
        { key: "id", label: "Session", render: (s: any) => <span className="font-bold">#{s.id}</span> },
        { key: "user_name", label: "User" },
        { key: "opened_at", label: "Opened", render: (s: any) => <span className="text-[var(--muted)]">{new Date(s.opened_at).toLocaleString()}</span> },
        { key: "closed_at", label: "Closed", render: (s: any) => <span className="text-[var(--muted)]">{new Date(s.closed_at).toLocaleString()}</span> },
        { key: "invoice_count", label: <div className="text-right">Invoices</div>, render: (s: any) => <div className="text-right">{s.invoice_count}</div> },
        { key: "sales_total", label: <div className="text-right">Sales</div>, render: (s: any) => <div className="text-right font-bold">{fmt.money(s.sales_total)}</div> },
        { key: "fbr", label: <div className="text-right">FBR sent/not</div>, render: (s: any) => <div className="text-right">{s.fbr_sent} / {s.fbr_not_sent}</div> },
        { key: "expected_cash", label: <div className="text-right">Expected cash</div>, render: (s: any) => <div className="text-right">{fmt.money(s.expected_cash)}</div> },
        { key: "counted_cash", label: <div className="text-right">Counted</div>, render: (s: any) => <div className="text-right">{fmt.money(s.counted_cash)}</div> },
        { key: "variance", label: <div className="text-right">Variance</div>, render: (s: any) => <div className={`text-right font-bold ${s.variance === 0 ? "text-[var(--ok)]" : (s.variance || 0) > 0 ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}>{fmt.money(s.variance || 0)}</div> },
      ]} rows={rows} searchKeys={["user_name"]} emptyTitle="No closed POS sessions in range" />
    </div>
  );
}

/** Account-wise Trial Balance (Account Details TB). */
function TrialBalance({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [data, setData] = useState<any>({ rows: [], totals: { debit: 0, credit: 0 }, balanced: true });
  useEffect(() => { if (company) api.get(`/reports/trial-balance/?from=${from}&to=${to}`).then(setData).catch(() => {}); }, [company, from, to]);
  const typeColor: Record<string, string> = { asset: "text-sky-400", liability: "text-amber-400", equity: "text-violet-400", income: "text-emerald-400", expense: "text-rose-400" };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Total Debit</div><div className="text-[18px] font-extrabold mt-1">{fmt.money(data.totals.debit)}</div></Card>
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Total Credit</div><div className="text-[18px] font-extrabold mt-1">{fmt.money(data.totals.credit)}</div></Card>
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Status</div>
          <div className={`text-[18px] font-extrabold mt-1 ${data.balanced ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}>{data.balanced ? "✓ Balanced" : "✗ Out of balance"}</div></Card>
      </div>
      <DataTable cols={[
        { key: "account", label: "Account", render: (r: any) => <span className="font-bold">{r.account}</span> },
        { key: "code", label: "Code", render: (r: any) => <span className="text-[var(--muted)] font-mono text-[12px]">{r.code || "—"}</span> },
        { key: "type", label: "Type", render: (r: any) => <span className={`capitalize font-bold ${typeColor[r.type] || ""}`}>{r.type}</span> },
        { key: "debit", label: <div className="text-right">Debit</div>, render: (r: any) => <div className="text-right font-bold">{r.debit ? fmt.money(r.debit) : "—"}</div> },
        { key: "credit", label: <div className="text-right">Credit</div>, render: (r: any) => <div className="text-right font-bold">{r.credit ? fmt.money(r.credit) : "—"}</div> },
      ]} rows={data.rows.map((r: any, i: number) => ({ ...r, id: i }))} searchKeys={["account", "code"]} emptyTitle="No GL activity in range" />
    </div>
  );
}

/** Customer & Supplier Trial Balance (party-wise receivable / payable). */
function PartyTB({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [data, setData] = useState<any>({ rows: [], totals: { receivable: 0, payable: 0 } });
  useEffect(() => { if (company) api.get(`/reports/party-trial-balance/?from=${from}&to=${to}`).then(setData).catch(() => {}); }, [company, from, to]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Total Receivable (customers)</div><div className="text-[18px] font-extrabold mt-1 text-[var(--ok)]">{fmt.money(data.totals.receivable)}</div></Card>
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Total Payable (suppliers)</div><div className="text-[18px] font-extrabold mt-1 text-[var(--danger)]">{fmt.money(data.totals.payable)}</div></Card>
      </div>
      <DataTable cols={[
        { key: "party", label: "Party", render: (r: any) => <span className="font-bold">{r.party}</span> },
        { key: "party_type", label: "Type", render: (r: any) => <Badge variant={r.party_type === "customer" ? "ok" : "warn"}>{r.party_type}</Badge> },
        { key: "receivable", label: <div className="text-right">Receivable (Dr)</div>, render: (r: any) => <div className="text-right font-bold text-[var(--ok)]">{r.receivable ? fmt.money(r.receivable) : "—"}</div> },
        { key: "payable", label: <div className="text-right">Payable (Cr)</div>, render: (r: any) => <div className="text-right font-bold text-[var(--danger)]">{r.payable ? fmt.money(r.payable) : "—"}</div> },
        { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right font-bold">{fmt.money(r.net)}</div> },
      ]} rows={data.rows.map((r: any, i: number) => ({ ...r, id: i }))} searchKeys={["party"]} emptyTitle="No party balances in range" />
    </div>
  );
}

/* ============================== Wave-2 report tabs ============================== */

function useFetchRows(url: string, deps: any[]) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { if (company) api.get(url).then((r: any) => setRows(Array.isArray(r) ? r : (r.rows || r.results || []))).catch(() => setRows([])); }, deps);
  return rows;
}
const inRange = (d: string, from: string, to: string) => (!d || (d >= from && d <= to));
const money = (v: any) => fmt.money(Number(v) || 0);

function FbrSalesDetail({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/invoices/", [from, to]).filter((r: any) => r.kind === "sale" && inRange(r.posting_date, from, to));
  return <DataTable cols={[
    { key: "name", label: "Invoice #", render: (r: any) => <span className="font-bold">{r.name || `Draft #${r.id}`}</span> },
    { key: "customer_name", label: "Customer" },
    { key: "posting_date", label: "Date", render: (r: any) => fmt.date(r.posting_date) },
    { key: "net_total", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{money(r.net_total)}</div> },
    { key: "total_tax", label: <div className="text-right">Tax</div>, render: (r: any) => <div className="text-right">{money(r.total_tax)}</div> },
    { key: "grand_total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.grand_total)}</div> },
    { key: "fbr_status", label: "FBR status", render: (r: any) => r.fbr_invoice_number ? <Badge color="text-[var(--ok)]">sent · {r.fbr_invoice_number}</Badge> : r.fbr_error ? <Badge color="text-[var(--danger)]">fault · {r.fbr_status_code || "-"}</Badge> : <Badge>not sent</Badge> },
  ]} rows={rows} searchKeys={["name", "customer_name", "fbr_invoice_number"]} emptyTitle="No sale invoices in range" />;
}

function SalesInvoicesDetail({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/invoices/", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  return <DataTable cols={[
    { key: "name", label: "Invoice #", render: (r: any) => <span className="font-bold">{r.name || `Draft #${r.id}`}{r.is_pos ? <> <Badge color="text-[var(--accent)]">POS</Badge></> : null}</span> },
    { key: "kind", label: "Kind", render: (r: any) => <Badge color={r.kind === "return" ? "text-[var(--warn)]" : ""}>{r.kind}</Badge> },
    { key: "customer_name", label: "Customer" },
    { key: "posting_date", label: "Date", render: (r: any) => fmt.date(r.posting_date) },
    { key: "status", label: "Status" },
    { key: "paid_amount", label: <div className="text-right">Paid</div>, render: (r: any) => <div className="text-right">{money(r.paid_amount)}</div> },
    { key: "outstanding", label: <div className="text-right">Due</div>, render: (r: any) => <div className="text-right">{money(r.outstanding)}</div> },
    { key: "grand_total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.grand_total)}</div> },
  ]} rows={rows} searchKeys={["name", "customer_name"]} emptyTitle="No invoices in range" />;
}

function SalesByGroup({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { if (!company) return;
    Promise.all([api.get("/reports/items/"), api.get("/items/")]).then(([rep, items]: any[]) => {
      const gmap: Record<string, string> = {};
      (items || []).forEach((i: any) => { gmap[i.code] = i.group_name || "(Ungrouped)"; });
      const agg: Record<string, { group: string; qty: number; net: number; tax: number; gross: number }> = {};
      (rep.rows || []).forEach((r: any) => {
        const g = gmap[r.items__item__code] || "(Ungrouped)";
        const a = agg[g] = agg[g] || { group: g, qty: 0, net: 0, tax: 0, gross: 0 };
        a.qty += Number(r.qty || 0); a.net += Number(r.net || 0); a.tax += Number(r.tax || 0); a.gross += Number(r.gross || 0);
      });
      setRows(Object.values(agg).sort((a, b) => b.gross - a.gross));
    }).catch(() => setRows([]));
  }, [company, from, to]);
  return <DataTable cols={[
    { key: "group", label: "Item group", render: (r: any) => <span className="font-bold">{r.group}</span> },
    { key: "qty", label: <div className="text-right">Qty</div>, render: (r: any) => <div className="text-right">{fmt.num(r.qty)}</div> },
    { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{money(r.net)}</div> },
    { key: "tax", label: <div className="text-right">Tax</div>, render: (r: any) => <div className="text-right">{money(r.tax)}</div> },
    { key: "gross", label: <div className="text-right">Gross</div>, render: (r: any) => <div className="text-right font-bold">{money(r.gross)}</div> },
  ]} rows={rows} searchKeys={["group"]} emptyTitle="No sales in range" />;
}

function PurchasesDetail({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/purchases/", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  return <DataTable cols={[
    { key: "name", label: "Purchase #", render: (r: any) => <span className="font-bold">{r.name || `Draft #${r.id}`}</span> },
    { key: "supplier_name", label: "Supplier" },
    { key: "supplier_invoice_no", label: "Bill no", render: (r: any) => <span className="text-[var(--muted)]">{r.supplier_invoice_no || "—"}</span> },
    { key: "posting_date", label: "Date", render: (r: any) => fmt.date(r.posting_date) },
    { key: "status_display", label: "Status" },
    { key: "tax_amount", label: <div className="text-right">Tax</div>, render: (r: any) => <div className="text-right">{money(r.tax_amount)}</div> },
    { key: "grand_total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.grand_total)}</div> },
    { key: "outstanding", label: <div className="text-right">AP due</div>, render: (r: any) => <div className="text-right">{money(r.outstanding)}</div> },
  ]} rows={rows} searchKeys={["name", "supplier_name"]} emptyTitle="No purchases in range" />;
}

function SupplierWisePurchases({ from, to }: { from: string; to: string }) {
  const raw = useFetchRows("/purchases/", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  const agg: Record<string, any> = {};
  raw.forEach((r: any) => {
    const a = agg[r.supplier_name] = agg[r.supplier_name] || { supplier: r.supplier_name, count: 0, total: 0, paid: 0, due: 0 };
    a.count += 1; a.total += Number(r.grand_total || 0); a.paid += Number(r.paid_amount || 0); a.due += Number(r.outstanding || 0);
  });
  const rows = Object.values(agg).sort((a: any, b: any) => b.total - a.total);
  return <DataTable cols={[
    { key: "supplier", label: "Supplier", render: (r: any) => <span className="font-bold">{r.supplier}</span> },
    { key: "count", label: <div className="text-right">Invoices</div>, render: (r: any) => <div className="text-right">{r.count}</div> },
    { key: "total", label: <div className="text-right">Purchased</div>, render: (r: any) => <div className="text-right">{money(r.total)}</div> },
    { key: "paid", label: <div className="text-right">Paid</div>, render: (r: any) => <div className="text-right">{money(r.paid)}</div> },
    { key: "due", label: <div className="text-right">AP due</div>, render: (r: any) => <div className={`text-right font-bold ${r.due > 0 ? "text-[var(--warn)]" : ""}`}>{money(r.due)}</div> },
  ]} rows={rows} searchKeys={["supplier"]} emptyTitle="No purchases in range" />;
}

function ExpensesDetail({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/gl-entries/", [from, to])
    .filter((g: any) => g.account_type === "expense" && inRange(g.posting_date, from, to) && Number(g.debit) > 0);
  return <DataTable cols={[
    { key: "posting_date", label: "Date", render: (g: any) => fmt.date(g.posting_date) },
    { key: "account_name", label: "Expense account", render: (g: any) => <span className="font-bold">{g.account_name}</span> },
    { key: "voucher_type", label: "Voucher", render: (g: any) => <Badge>{g.voucher_type} #{g.voucher_id}</Badge> },
    { key: "party", label: "Party", render: (g: any) => <span className="text-[var(--muted)]">{g.party || "—"}</span> },
    { key: "remarks", label: "Remarks", render: (g: any) => <span className="text-[var(--muted)] text-[12px]">{g.remarks}</span> },
    { key: "debit", label: <div className="text-right">Amount</div>, render: (g: any) => <div className="text-right font-bold">{money(g.debit)}</div> },
  ]} rows={rows} searchKeys={["account_name", "party", "remarks"]} emptyTitle="No expense postings in range" />;
}

function ExpenseGL({ from, to }: { from: string; to: string }) {
  const raw = useFetchRows("/gl-entries/", [from, to])
    .filter((g: any) => g.account_type === "expense" && inRange(g.posting_date, from, to) && Number(g.debit) > 0);
  const types = [...new Set(raw.map((g: any) => g.voucher_type))];
  const accs: Record<string, any> = {};
  raw.forEach((g: any) => {
    const a = accs[g.account_name] = accs[g.account_name] || { account: g.account_name, total: 0 };
    a[g.voucher_type] = (a[g.voucher_type] || 0) + Number(g.debit || 0); a.total += Number(g.debit || 0);
  });
  return <DataTable cols={[
    { key: "account", label: "Expense account", render: (r: any) => <span className="font-bold">{r.account}</span> },
    ...types.map((t) => ({ key: t, label: <div className="text-right">{t}</div>, render: (r: any) => <div className="text-right">{r[t] ? money(r[t]) : "—"}</div> })),
    { key: "total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.total)}</div> },
  ]} rows={Object.values(accs).sort((a: any, b: any) => b.total - a.total)} searchKeys={["account"]} emptyTitle="No expense postings in range" />;
}

function StockConsumption({ from, to }: { from: string; to: string }) {
  const entries = useFetchRows("/stock-entries/", [from, to])
    .filter((e: any) => e.entry_type !== "receive" && inRange(e.posting_date, from, to));
  const agg: Record<string, any> = {};
  entries.forEach((e: any) => (e.items || []).forEach((it: any) => {
    const a = agg[it.item_code] = agg[it.item_code] || { code: it.item_code, name: it.item_name, qty: 0, value: 0, txns: 0 };
    a.qty += Number(it.qty || 0); a.value += Number(it.qty || 0) * Number(it.rate || 0); a.txns += 1;
  }));
  return <DataTable cols={[
    { key: "code", label: "Code" },
    { key: "name", label: "Item", render: (r: any) => <span className="font-bold">{r.name}</span> },
    { key: "qty", label: <div className="text-right">Qty consumed/issued</div>, render: (r: any) => <div className="text-right">{fmt.num(r.qty)}</div> },
    { key: "value", label: <div className="text-right">Value at cost</div>, render: (r: any) => <div className="text-right">{money(r.value)}</div> },
    { key: "txns", label: <div className="text-right">Movements</div>, render: (r: any) => <div className="text-right">{r.txns}</div> },
  ]} rows={Object.values(agg).sort((a: any, b: any) => b.qty - a.qty)} searchKeys={["code", "name"]} emptyTitle="No outward stock movements in range" />;
}

function POSSalesSummary({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/invoices/?is_pos=1", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  const agg: Record<string, any> = {};
  rows.forEach((r: any) => {
    const a = agg[r.posting_date] = agg[r.posting_date] || { date: r.posting_date, count: 0, net: 0, tax: 0, total: 0 };
    a.count += 1; a.net += Number(r.net_total || 0); a.tax += Number(r.total_tax || 0); a.total += Number(r.grand_total || 0);
  });
  const days = Object.values(agg).sort((a: any, b: any) => a.date.localeCompare(b.date));
  const T = days.reduce((s: any, d: any) => ({ c: s.c + d.count, t: s.t + d.total }), { c: 0, t: 0 });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">POS invoices</div><div className="text-[18px] font-extrabold mt-1">{T.c}</div></Card>
        <Card><div className="text-[11px] uppercase font-bold text-[var(--muted)]">POS sales</div><div className="text-[18px] font-extrabold mt-1">{money(T.t)}</div></Card>
      </div>
      <DataTable cols={[
        { key: "date", label: "Date", render: (r: any) => <span className="font-bold">{fmt.date(r.date)}</span> },
        { key: "count", label: <div className="text-right">Invoices</div>, render: (r: any) => <div className="text-right">{r.count}</div> },
        { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{money(r.net)}</div> },
        { key: "tax", label: <div className="text-right">Tax</div>, render: (r: any) => <div className="text-right">{money(r.tax)}</div> },
        { key: "total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.total)}</div> },
      ]} rows={days} searchKeys={["date"]} emptyTitle="No POS sales in range" />
    </div>
  );
}

function POSItemWise({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { if (company) api.get("/reports/items/?pos=1").then((r: any) => setRows(r.rows || [])).catch(() => setRows([])); }, [company, from, to]);
  return <DataTable cols={[
    { key: "items__item__code", label: "Code" },
    { key: "items__item__name", label: "Item", render: (r: any) => <span className="font-bold">{r.items__item__name}</span> },
    { key: "qty", label: <div className="text-right">Qty sold</div>, render: (r: any) => <div className="text-right">{fmt.num(r.qty)}</div> },
    { key: "net", label: <div className="text-right">Net</div>, render: (r: any) => <div className="text-right">{money(r.net)}</div> },
    { key: "tax", label: <div className="text-right">Tax</div>, render: (r: any) => <div className="text-right">{money(r.tax)}</div> },
    { key: "gross", label: <div className="text-right">Gross</div>, render: (r: any) => <div className="text-right font-bold">{money(r.gross)}</div> },
  ]} rows={rows} searchKeys={["items__item__name", "items__item__code"]} emptyTitle="No POS items sold in range" />;
}

function POSOrdersHistory({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/invoices/?is_pos=1", [from, to]).filter((r: any) => inRange(r.posting_date, from, to)).slice().reverse();
  return <DataTable cols={[
    { key: "name", label: "Order #", render: (r: any) => <span className="font-bold">{r.name || `#${r.id}`}</span> },
    { key: "posting_date", label: "Date", render: (r: any) => fmt.date(r.posting_date) },
    { key: "customer_name", label: "Customer" },
    { key: "grand_total", label: <div className="text-right">Total</div>, render: (r: any) => <div className="text-right font-bold">{money(r.grand_total)}</div> },
    { key: "fbr", label: "FBR status", render: (r: any) => r.fbr_invoice_number ? <Badge color="text-[var(--ok)]">{r.fbr_invoice_number}</Badge> : r.fbr_error ? <Badge color="text-[var(--danger)]">fault</Badge> : <Badge>not sent</Badge> },
    { key: "id", label: "", render: (r: any) => <a className="text-[var(--primary)] text-[12px] font-bold" href={`/invoices/${r.id}`}>open →</a> },
  ]} rows={rows} searchKeys={["name", "customer_name"]} emptyTitle="No POS orders in range" />;
}

function SalesTrend({ from, to }: { from: string; to: string }) {
  const { company } = useApp();
  const [days, setDays] = useState<any[]>([]);
  useEffect(() => { if (!company) return;
    api.get(`/reports/sales/?from=${from}&to=${to}`).then((r: any) => {
      const agg: Record<string, number> = {};
      (r.rows || []).forEach((x: any) => { agg[x.posting_date] = (agg[x.posting_date] || 0) + Number(x.total || 0); });
      setDays(Object.entries(agg).sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ day: date.slice(8, 10) + "/" + date.slice(5, 7), date, total })));
    }).catch(() => setDays([]));
  }, [company, from, to]);
  return (
    <div className="space-y-4">
      <Card>
        <div className="text-[12px] uppercase tracking-wider font-bold text-[var(--muted)] mb-3">Daily sales — {from} → {to}</div>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={60} tickFormatter={(v) => fmt.num(v)} />
              <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13 }} formatter={(v: any) => [money(v), "Sales"]} />
              <Bar dataKey="total" fill="var(--primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <DataTable cols={[
        { key: "date", label: "Date", render: (r: any) => <span className="font-bold">{fmt.date(r.date)}</span> },
        { key: "total", label: <div className="text-right">Sales</div>, render: (r: any) => <div className="text-right font-bold">{money(r.total)}</div> },
      ]} rows={days} emptyTitle="No sales in range" />
    </div>
  );
}

function statusCards(rows: any[], totalKey: string) {
  const order = ["draft", "submitted", "partly_paid", "paid", "cancelled"];
  const m: Record<string, { count: number; total: number }> = {};
  rows.forEach((r) => { const a = m[r.status] = m[r.status] || { count: 0, total: 0 }; a.count += 1; a.total += Number(r[totalKey] || 0); });
  return order.filter((s) => m[s]).map((s) => ({ status: s.replace("_", " "), ...m[s] }));
}

function SalesInvoiceSummary({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/invoices/", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {statusCards(rows, "grand_total").map((c: any) => (
        <Card key={c.status}><div className="text-[11px] uppercase font-bold text-[var(--muted)] capitalize">{c.status}</div>
        <div className="text-[20px] font-extrabold mt-1">{c.count}</div><div className="text-[12px] text-[var(--muted)]">{money(c.total)}</div></Card>
      ))}
    </div>
  );
}

function PurchaseInvoiceSummary({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/purchases/", [from, to]).filter((r: any) => inRange(r.posting_date, from, to));
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {statusCards(rows, "grand_total").map((c: any) => (
        <Card key={c.status}><div className="text-[11px] uppercase font-bold text-[var(--muted)] capitalize">{c.status}</div>
        <div className="text-[20px] font-extrabold mt-1">{c.count}</div><div className="text-[12px] text-[var(--muted)]">{money(c.total)}</div></Card>
      ))}
    </div>
  );
}

function PurchaseReceiptsSummary({ from, to }: { from: string; to: string }) {
  const rows = useFetchRows("/stock-entries/", [from, to])
    .filter((e: any) => e.entry_type === "receive" && inRange(e.posting_date, from, to))
    .map((e: any) => ({
      id: e.id, date: e.posting_date, remarks: e.remarks,
      lines: (e.items || []).length,
      qty: (e.items || []).reduce((s: number, i: any) => s + Number(i.qty || 0), 0),
      value: (e.items || []).reduce((s: number, i: any) => s + Number(i.qty || 0) * Number(i.rate || 0), 0),
    }));
  return <DataTable cols={[
    { key: "id", label: "Receipt", render: (r: any) => <span className="font-bold">SE-#{r.id}</span> },
    { key: "date", label: "Date", render: (r: any) => fmt.date(r.date) },
    { key: "remarks", label: "Note", render: (r: any) => <span className="text-[var(--muted)]">{r.remarks || "—"}</span> },
    { key: "lines", label: <div className="text-right">Lines</div>, render: (r: any) => <div className="text-right">{r.lines}</div> },
    { key: "qty", label: <div className="text-right">Qty received</div>, render: (r: any) => <div className="text-right">{fmt.num(r.qty)}</div> },
    { key: "value", label: <div className="text-right">Value received</div>, render: (r: any) => <div className="text-right font-bold">{money(r.value)}</div> },
  ]} rows={rows} searchKeys={["remarks"]} emptyTitle="No stock receipts in range" />;
}
