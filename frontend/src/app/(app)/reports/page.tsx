"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Field, Input, Spinner, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";

export default function ReportsPage() {
  const { company } = useApp();
  const [tab, setTab] = useState("Sales");
  const [range, setRange] = useState({ from: new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10) });
  const [sales, setSales] = useState<any[] | null>(null);
  const [totals, setTotals] = useState<any>(null);
  const [itemWise, setItemWise] = useState<any[]>([]);

  const load = async () => {
    const s = await api.get(`/reports/sales/?from=${range.from}&to=${range.to}`);
    setSales(s.rows); setTotals(s.totals); setItemWise(s.items);
  };
  useEffect(() => { if (company) { setSales(null); load().catch(() => setSales([])); } }, [company, range]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company, range]);

  const chart = (sales || []).map((r) => ({ ...r, day: r.day?.slice(8, 10) + "/" + r.day?.slice(5, 7), total: Number(r.total) }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight">Reports & Analytics</h2>
          <p className="text-sm text-[var(--muted)]">FBR-ready sales analytics with exports.</p>
        </div>
        <div className="ml-auto flex items-end gap-2">
          <Field label="From"><Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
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

      <Tabs tabs={["Sales", "Item-wise Sales"]} active={tab} onChange={setTab} />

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
