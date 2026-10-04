"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Boxes, CircleDollarSign, FileText, HandCoins, Package, Plus, ShoppingCart, Users } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Spinner, Stat } from "@/components/ui";
import { statusColor, STATUS_LABEL, type Dashboard } from "@/lib/types";

export default function DashboardPage() {
  const { company } = useApp();
  const [data, setData] = useState<Dashboard | null>(null);

  const load = () => { setData(null); api.get("/dashboard/").then(setData).catch(() => setData(null)); };
  useEffect(() => { if (company) load(); }, [company]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  if (!data) return <Spinner label="Building your dashboard…" />;
  const k = data.kpis;
  const series = (data.sales_series || []).map((s) => ({ ...s, day: s.date.slice(8, 10) + "/" + s.date.slice(5, 7) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-[24px] font-extrabold tracking-tight">Assalam o Alaikum 👋</h2>
          <p className="text-sm text-[var(--muted)]">Here&apos;s what&apos;s happening at {data.company.name} today.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/pos"><Btn><ShoppingCart size={16} /> Open POS</Btn></Link>
          <Link href="/invoices/new"><Btn variant="outline"><Plus size={16} /> New Invoice</Btn></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Link href="/reports" title="Open Sales report"><Stat accent label="Sales Today" value={fmt.money(k.sales_today, data.company.currency)} sub={`${k.invoices_today} invoice(s)`} icon={<ShoppingCart size={17} />} /></Link>
        <Link href="/reports" title="Open Sales report"><Stat label="Sales This Month" value={fmt.money(k.sales_month, data.company.currency)} sub={`${k.invoices_month} invoice(s)`} icon={<CircleDollarSign size={17} />} /></Link>
        <Link href="/customers" title="Open Customers — receivables"><Stat label="Receivables" value={fmt.money(k.receivables, data.company.currency)} sub="Customer ledger balance" icon={<HandCoins size={17} />} /></Link>
        <Link href="/fbr" title="Open FBR Center — send queue"><Stat label="FBR Sent" value={`${k.fbr_sent} invoices`} sub={`${k.customers} customers · ${k.items} items`} icon={<FileText size={17} />} /></Link>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold">Sales — last 14 days</h3>
            <Badge>{data.company.currency}</Badge>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => fmt.num(v)} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13 }} formatter={(v: any) => [fmt.money(v), "Sales"]} />
                <Area type="monotone" dataKey="total" stroke="var(--primary)" strokeWidth={2.5} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold mb-4">Top selling items</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data.top_items || []).map((t) => ({ name: String(t.items__item__name).slice(0, 14), qty: Number(t.qty), amount: Number(t.amount) }))} layout="vertical">
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={110} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13 }} />
                <Bar dataKey="amount" fill="var(--accent)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 !p-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)]">
            <h3 className="font-bold">Recent invoices</h3>
            <Link href="/invoices" className="text-[13px] font-bold text-[var(--primary)] hover:underline">View all →</Link>
          </div>
          <table className="w-full tbl text-sm">
            <thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Status</th><th className="!text-right">Total</th></tr></thead>
            <tbody>
              {(data.recent_invoices || []).map((iv) => (
                <tr key={iv.id} onClick={() => location.assign(`/invoices/${iv.id}`)}>
                  <td className="font-semibold">{iv.name || `Draft #${iv.id}`} {iv.is_pos ? <Badge color="text-[var(--accent)]">POS</Badge> : null}</td>
                  <td>{iv.customer_name}</td>
                  <td className="text-[var(--muted)]">{fmt.date(iv.posting_date)}</td>
                  <td><Badge color={statusColor[iv.status]}>{STATUS_LABEL[iv.status]}</Badge></td>
                  <td className="!text-right font-bold">{fmt.money(iv.grand_total)}</td>
                </tr>
              ))}
              {data.recent_invoices.length === 0 ? <tr><td colSpan={5} className="text-center text-[var(--muted)] py-8">No invoices yet — create your first one!</td></tr> : null}
            </tbody>
          </table>
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-4"><Package size={16} className="text-[var(--warn)]" /><h3 className="font-bold">Low stock alerts</h3></div>
          {data.low_stock.length === 0 ? <p className="text-sm text-[var(--muted)]">All stocked up 🎉</p> : (
            <div className="space-y-2.5">
              {(data.low_stock || []).map((s, i) => (
                <div key={i} className="flex items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-3 py-2.5">
                  <div>
                    <div className="text-[13px] font-bold">{s.item__name}</div>
                    <div className="text-[11px] text-[var(--muted)]">{s.item__code}</div>
                  </div>
                  <Badge color="text-[var(--warn)] border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--warn)_10%,transparent)]">{fmt.num(s.qty)} left</Badge>
                </div>
              ))}
            </div>
          )}
          <Link href="/stock" className="block mt-4 text-[13px] font-bold text-[var(--primary)] hover:underline">Manage stock →</Link>
        </Card>
      </div>
    </div>
  );
}
