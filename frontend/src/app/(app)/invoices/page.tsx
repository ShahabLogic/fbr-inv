"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Spinner } from "@/components/ui";
import { DataTable, type Col } from "@/components/DataTable";
import { statusColor, STATUS_LABEL, type Invoice } from "@/lib/types";

export default function InvoicesPage() {
  const { company } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Invoice[] | null>(null);

  const load = () => { setRows(null); api.get("/invoices/").then(setRows).catch(() => setRows([])); };
  useEffect(() => { if (company) load(); }, [company]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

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
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">{rows.length} invoices in this workspace · click a row for details, FBR send, payments & QR</p>
        <Link href="/invoices/new"><Btn><Plus size={16} /> New Invoice</Btn></Link>
      </div>
      <DataTable cols={cols} rows={rows} onRow={(r) => router.push(`/invoices/${r.id}`)} searchKeys={["name", "customer_name", "fbr_invoice_number"]} exportUrl="/export/invoices/" emptyTitle="No invoices yet" />
    </div>
  );
}
