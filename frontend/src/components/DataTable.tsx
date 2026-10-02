"use client";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Empty, Input } from "./ui";
import { auth } from "@/lib/api";

async function downloadCsv(path: string) {
  const headers: Record<string, string> = {};
  if (auth.access) headers["Authorization"] = `Bearer ${auth.access}`;
  if (auth.companyId) headers["X-Company-Id"] = auth.companyId;
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";
  const res = await fetch(`${BASE_URL}/api${path}`, { headers });
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = path.split("/").filter(Boolean).join("-") + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

export type Col<T> = { key: string; label: React.ReactNode; render?: (row: T) => React.ReactNode; width?: string };

export function DataTable<T extends { id: number | string }>({ cols, rows, onRow, searchKeys = [], exportUrl, emptyTitle, pageSize = 12, selectable = false, selection, onSelectionChange, bulkBar }: {
  cols: Col<T>[]; rows: T[]; onRow?: (r: T) => void; searchKeys?: string[];
  exportUrl?: string; emptyTitle?: string; pageSize?: number;
  selectable?: boolean; selection?: Set<number | string>; onSelectionChange?: (s: Set<number | string>) => void;
  bulkBar?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const sel = selection || new Set<number | string>();
  const setSel = (s: Set<number | string>) => onSelectionChange?.(s);
  const filtered = useMemo(() => {
    if (!q) return rows;
    const s = q.toLowerCase();
    return rows.filter((r: any) => searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(s)) || JSON.stringify(r).toLowerCase().includes(s));
  }, [q, rows]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const slice = filtered.slice(page * pageSize, page * pageSize + pageSize);
  const allVisibleSel = slice.length > 0 && slice.every((r) => sel.has(r.id));
  const toggleAll = () => { const s = new Set(sel); if (allVisibleSel) slice.forEach((r) => s.delete(r.id)); else slice.forEach((r) => s.add(r.id)); setSel(s); };

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-[var(--border)]">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search…" className="pl-9 !py-2" />
        </div>
        <div className="text-[12px] text-[var(--muted)]">{filtered.length} rows</div>
        {selectable && sel.size > 0 ? <span className="text-[12px] font-bold text-[var(--primary)]">{sel.size} selected</span> : null}
        {exportUrl ? (
          <button onClick={() => downloadCsv(exportUrl)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)] hover:underline">
            <Download size={14} /> CSV
          </button>
        ) : null}
      </div>
      {selectable && sel.size > 0 && bulkBar ? (
        <div className="flex items-center gap-2.5 px-3 py-2.5 border-b border-[var(--border)] bg-[var(--primary)]/5 anim-in">{bulkBar}</div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full tbl text-sm">
          <thead><tr>
            {selectable ? <th style={{ width: 34 }}><input type="checkbox" checked={allVisibleSel} onChange={toggleAll} className="accent-[var(--primary)]" /></th> : null}
            {cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}
          </tr></thead>
          <tbody>
            {slice.map((r) => (
              <tr key={r.id} onClick={() => onRow?.(r)} className={sel.has(r.id) ? "bg-[var(--primary)]/6" : ""}>
                {selectable ? (
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={sel.has(r.id)} onChange={() => { const s = new Set(sel); s.has(r.id) ? s.delete(r.id) : s.add(r.id); setSel(s); }} className="accent-[var(--primary)]" />
                  </td>
                ) : null}
                {cols.map((c) => <td key={c.key}>{c.render ? c.render(r) : (r as any)[c.key] ?? "-"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 ? <Empty title={emptyTitle || "No records"} /> : null}
      </div>
      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2 p-3 text-[12px] text-[var(--muted)]">
          <button disabled={page === 0} onClick={() => setPage(page - 1)} className="px-3 py-1 rounded-lg border border-[var(--border)] disabled:opacity-40">‹ Prev</button>
          <span>Page {page + 1} / {pages}</span>
          <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="px-3 py-1 rounded-lg border border-[var(--border)] disabled:opacity-40">Next ›</button>
        </div>
      ) : null}
    </div>
  );
}
