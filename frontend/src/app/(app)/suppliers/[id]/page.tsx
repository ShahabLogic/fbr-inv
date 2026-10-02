"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Spinner, Stat } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { SupplierModal } from "@/components/SupplierModal";
import type { PurchaseInvoice, Supplier } from "@/lib/types";

const statusColor: Record<string, string> = {
  draft: "", submitted: "text-[var(--accent)] border-[var(--accent)]",
  partly_paid: "text-[var(--warn)] border-[var(--warn)]", paid: "text-[var(--ok)] border-[var(--ok)]",
  cancelled: "text-[var(--danger)] border-[var(--danger)]",
};

export default function SupplierDetailPage() {
  const { id } = useParams() as { id: string };
  const { company, toast } = useApp();
  const router = useRouter();
  const [sup, setSup] = useState<Supplier | null>(null);
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [open, setOpen] = useState(false);

  const load = async () => {
    const [s, p] = await Promise.all([api.get(`/suppliers/${id}/`), api.get(`/purchases/?supplier=${id}`)]);
    setSup(s); setPurchases(p);
  };
  useEffect(() => { if (company) load().catch((e) => toast(e.message, "err")); }, [company, id]);

  if (!sup) return <Spinner />;

  const spent = purchases.filter((p) => p.status !== "cancelled" && p.status !== "draft").reduce((a, p) => a + Number(p.grand_total), 0);
  const paid = purchases.reduce((a, p) => a + Number(p.paid_amount), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Btn variant="ghost" size="sm" onClick={() => router.push("/suppliers")}><ArrowLeft size={16} /> Suppliers</Btn>
          <h1 className="text-xl font-extrabold tracking-tight">{sup.name}</h1>
          {!sup.is_active ? <Badge>Inactive</Badge> : null}
        </div>
        <Btn variant="outline" onClick={() => setOpen(true)}><Pencil size={15} /> Edit</Btn>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Stat label="AP Balance (we owe)" value={fmt.money(sup.outstanding)} sub="auto from purchases − payments" />
        <Stat label="Total purchased" value={fmt.money(spent)} sub={`${purchases.length} purchase invoices`} />
        <Stat label="Total paid" value={fmt.money(paid)} sub="all time" />
      </div>

      <Card>
        <div className="grid md:grid-cols-4 gap-4 text-sm">
          <div><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Contact</div><div className="font-semibold mt-1">{sup.contact_person || "—"}</div></div>
          <div><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Phone</div><div className="font-semibold mt-1">{sup.phone || "—"}</div></div>
          <div><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Email</div><div className="font-semibold mt-1">{sup.email || "—"}</div></div>
          <div><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">NTN / CNIC</div><div className="font-mono font-semibold mt-1">{sup.ntn || "—"}</div></div>
          <div className="md:col-span-4"><div className="text-[11px] text-[var(--muted)] uppercase font-semibold">Address</div><div className="font-semibold mt-1">{sup.address || "—"}</div></div>
        </div>
      </Card>

      <div>
        <h2 className="font-bold text-[15px] mb-3">Purchase history</h2>
        <DataTable cols={[
          { key: "name", label: "Purchase", render: (r) => <span className="font-bold">{r.name || `#${r.id}`}</span> },
          { key: "supplier_invoice_no", label: "Bill No", render: (r) => r.supplier_invoice_no || "—" },
          { key: "posting_date", label: "Date" },
          { key: "status", label: "Status", render: (r) => <Badge color={statusColor[r.status]}>{r.status_display}</Badge> },
          { key: "grand_total", label: "Total", render: (r) => <span className="font-bold">{fmt.money(r.grand_total)}</span> },
          { key: "outstanding", label: "Outstanding", render: (r) => fmt.money(r.outstanding) },
        ]} rows={purchases} onRow={(r) => router.push(`/purchases/${r.id}`)} searchKeys={["name", "supplier_invoice_no"]} emptyTitle="No purchases from this supplier yet" />
      </div>

      <SupplierModal open={open} onClose={() => setOpen(false)} editing={sup} onSaved={() => { toast("Supplier updated"); load().catch(() => {}); }} />
    </div>
  );
}
