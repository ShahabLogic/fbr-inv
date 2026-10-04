"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { SupplierModal } from "@/components/SupplierModal";
import { Filters, FilterState, emptyFilters, applyAmountFilter, applyActiveFilter } from "@/components/Filters";
import type { Supplier } from "@/lib/types";

export default function SuppliersPage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Supplier[] | null>(null);
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });

  const load = async () => setRows(await api.get("/suppliers/"));
  useEffect(() => { if (company) { setRows(null); load().catch(() => setRows([])); } }, [company]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    let r: any[] = [...rows];
    if (filters.search) {
      const q = filters.search.toLowerCase();
      r = r.filter((s) => [s.name, s.contact_person, s.phone, s.ntn, s.email].some((v) => v?.toLowerCase().includes(q)));
    }
    r = applyAmountFilter(r, filters.amountMin, filters.amountMax, "outstanding");
    r = applyActiveFilter(r, filters.isActive);
    return r;
  }, [rows, filters]);

  if (!rows) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">{filtered.length} of {rows.length} suppliers · AP balances update on purchases & payments</p>
        <Btn onClick={() => setOpen(true)}><Plus size={16} /> New Supplier</Btn>
      </div>

      <Filters value={filters} onChange={setFilters} showSearch showAmount showActive showStatus={false}
        showGroup={false} className="" />

      <DataTable cols={[
        { key: "name", label: "Supplier", render: (r) => <div><div className="font-bold">{r.name}</div><div className="text-[11px] text-[var(--muted)]">{r.contact_person || r.phone || "—"}</div></div> },
        { key: "ntn", label: "NTN / CNIC", render: (r) => <span className="font-mono text-[12.5px]">{r.ntn || "—"}</span> },
        { key: "email", label: "Email", render: (r) => <span className="text-[12.5px] text-[var(--muted)]">{r.email || "—"}</span> },
        { key: "address", label: "Address", render: (r) => <span className="text-[12.5px] text-[var(--muted)]">{r.address || "—"}</span> },
        { key: "outstanding", label: "AP Balance", render: (r) => <span className={`font-bold ${r.outstanding > 0 ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{fmt.money(r.outstanding)}</span> },
        { key: "is_active", label: "Status", render: (r) => r.is_active ? <Badge color="text-[var(--ok)] border-[var(--ok)]">Active</Badge> : <Badge>Inactive</Badge> },
        { key: "id", label: <div className="text-right">Ledger</div>, render: (r) => (
          <div className="text-right" onClick={(e) => e.stopPropagation()}>
            <Link href={`/ledger?party=supplier:${r.id}`}><Btn variant="ghost" size="sm" title="Party ledger"><BookOpen size={14} /></Btn></Link>
          </div>
        ) },
      ]} rows={filtered} onRow={(r) => router.push(`/suppliers/${r.id}`)} searchKeys={[]} exportUrl="/export/suppliers/" emptyTitle="No suppliers match" />

      <SupplierModal open={open} onClose={() => setOpen(false)} onSaved={(s) => { toast("Supplier created"); load().catch(() => {}); router.push(`/suppliers/${s.id}`); }} />
    </div>
  );
}

