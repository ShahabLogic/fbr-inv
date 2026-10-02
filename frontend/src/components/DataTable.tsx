"use client";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Empty, Input } from "./ui";
import { auth } from "@/lib/api";

async function downloadCsv(path: string) {
  const headers: Record<string, string> = {};
  if (auth.access) headers["Authorization"] = `Bearer ${auth.access}`;
  if (auth.companyId) headers["X-Company-Id"] = auth.companyId;
  const res = await fetch(`/api${path}`, { headers });
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = path.split("/").filter(Boolean).join("-") + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

export type Col<T> = { key: string; label: React.ReactNode; render?: (row: T) => React.ReactNode; width?: string };

export function DataTable<T extends { id: number | string }>({ cols, rows, onRow, searchKeys = [], exportUrl, emptyTitle, pageSize = 12 }: {
  cols: Col<T>[]; rows: T[]; onRow?: (r: T) => void; searchKeys?: string[];
  exportUrl?: string; emptyTitle?: string; pageSize?: number;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    if (!q) return rows;
    const s = q.toLowerCase();
    return rows.filter((r: any) => searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(s)) || JSON.stringify(r).toLowerCase().includes(s));
  }, [q, rows]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const slice = filtered.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-[var(--border)]">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search…" className="pl-9 !py-2" />
        </div>
        <div className="text-[12px] text-[var(--muted)]">{filtered.length} rows</div>
        {exportUrl ? (
          <button onClick={() => downloadCsv(exportUrl)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)] hover:underline">
            <Download size={14} /> CSV
          </button>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full tbl text-sm">
          <thead><tr>{cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}</tr></thead>
          <tbody>
            {slice.map((r) => (
              <tr key={r.id} onClick={() => onRow?.(r)}>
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
