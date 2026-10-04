"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, filtersToParams } from "@/components/Filters";
import type { PurchaseInvoice } from "@/lib/types";

const statusColor: Record<string, string> = {
  draft: "", submitted: "text-[var(--accent)] border-[var(--accent)]",
  partly_paid: "text-[var(--warn)] border-[var(--warn)]", paid: "text-[var(--ok)] border-[var(--ok)]",
  cancelled: "text-[var(--danger)] border-[var(--danger)]",
};

export default function PurchasesPage() {
  const { company } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<PurchaseInvoice[] | null>(null);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  const [suppliers, setSuppliers] = useState<any[]>([]);
  useEffect(() => { if (company) api.get("/suppliers/").then((d) => setSuppliers(d.results || d || [])).catch(() => {}); }, [company]);

  const q = filtersToParams(filters).replace("customer=", "supplier=");
  const load = async () => setRows(await api.get(`/purchases/${q}`));
  useEffect(() => { if (company) { load().catch(() => setRows([])); } }, [company, q]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">{rows.length} purchase invoices · submitting receives stock & posts AP</p>
        <Link href="/purchases/new"><Btn><Plus size={16} /> New Purchase</Btn></Link>
      </div>
      <Filters value={filters} onChange={setFilters} showSearch showAmount
        partyOptions={(suppliers || []).map((s) => ({ id: s.id, label: s.name, hint: s.ntn || undefined }))}
        partyLabel="Any supplier…" />

      <DataTable cols={[
        { key: "name", label: "Purchase", render: (r) => <div><div className="font-bold">{r.name || `Draft #${r.id}`}</div><div className="text-[11px] text-[var(--muted)]">{r.posting_date}</div></div> },
        { key: "supplier_name", label: "Supplier", render: (r) => <span className="font-semibold">{r.supplier_name}</span> },
        { key: "supplier_invoice_no", label: "Bill No", render: (r) => r.supplier_invoice_no || "—" },
        { key: "warehouse_name", label: "Warehouse" },
        { key: "status", label: "Status", render: (r) => <Badge color={statusColor[r.status]}>{r.status_display}</Badge> },
        { key: "grand_total", label: "Total", render: (r) => <span className="font-bold">{fmt.money(r.grand_total)}</span> },
        { key: "outstanding", label: "Outstanding", render: (r) => <span className={Number(r.outstanding) > 0 ? "text-[var(--warn)] font-semibold" : "text-[var(--ok)]"}>{fmt.money(r.outstanding)}</span> },
      ]} rows={rows} onRow={(r) => router.push(`/purchases/${r.id}`)} searchKeys={["name", "supplier_name", "supplier_invoice_no"]} exportUrl="/export/purchases/" emptyTitle="No purchases yet" />
    </div>
  );
}
