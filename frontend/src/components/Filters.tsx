"use client";
import { useState } from "react";
import { Filter, RotateCcw } from "lucide-react";
import { Combobox, Opt } from "./Combobox";

export type FilterState = {
  period: string;          // "" | today | week | month | quarter | year | date | month | year(single) | range
  date: string; month: string; year: string; from: string; to: string;
  due: string;             // "" | pending | paid | overdue
  party: string;           // entity id (customer/supplier) when supplied
  search: string;
};

export const emptyFilters: FilterState = { period: "", date: "", month: "", year: "", from: "", to: "", due: "", party: "", search: "" };

const PERIODS: [string, string][] = [
  ["", "All time"], ["today", "Today"], ["week", "This week"], ["month", "This month"],
  ["quarter", "This quarter"], ["year", "This year"], ["date", "Single date…"],
  ["month-pick", "Month…"], ["year-pick", "Year…"], ["range", "Date range…"],
];
const DUES: [string, string][] = [["", "Any status"], ["pending", "Pending"], ["paid", "Paid"], ["overdue", "Overdue"]];

/** Serialize to the shared backend query params. */
export function filtersToParams(f: FilterState): string {
  const q = new URLSearchParams();
  if (["today", "week", "month", "quarter", "year"].includes(f.period)) q.set("period", f.period);
  if (f.period === "date" && f.date) q.set("date", f.date);
  if (f.period === "month-pick" && f.month) q.set("month", f.month);
  if (f.period === "year-pick" && f.year) q.set("year", f.year);
  if (f.period === "range") { if (f.from) q.set("from", f.from); if (f.to) q.set("to", f.to); }
  if (f.due) q.set("due", f.due);
  if (f.party) q.set("customer", f.party); // caller may re-key for supplier
  if (f.search) q.set("search", f.search);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function isFiltering(f: FilterState) {
  return !!(f.period || f.due || f.party || f.search || f.from || f.to || f.date || f.month || f.year);
}

/** Resolve to a concrete from/to date span (ISO) — for report endpoints that talk ranges. */
export function filtersToRange(f: FilterState): { from: string; to: string } {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const y = today.getFullYear(), m = today.getMonth();
  switch (f.period) {
    case "today": return { from: iso(today), to: iso(today) };
    case "week": { const d = new Date(today); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return { from: iso(d), to: iso(today) }; }
    case "month": return { from: iso(new Date(y, m, 1)), to: iso(today) };
    case "quarter": return { from: iso(new Date(y, Math.floor(m / 3) * 3, 1)), to: iso(today) };
    case "year": return { from: `${y}-01-01`, to: iso(today) };
    case "date": return f.date ? { from: f.date, to: f.date } : { from: "2000-01-01", to: iso(today) };
    case "month-pick": if (f.month) { const [yy, mm] = f.month.split("-").map(Number); return { from: `${f.month}-01`, to: iso(new Date(yy, mm, 0)) }; }
      return { from: "2000-01-01", to: iso(today) };
    case "year-pick": if (f.year) return { from: `${f.year}-01-01`, to: `${f.year}-12-31` };
      return { from: "2000-01-01", to: iso(today) };
    case "range": return { from: f.from || "2000-01-01", to: f.to || iso(today) };
    default: return { from: iso(new Date(Date.now() - 29 * 86400000)), to: iso(today) };
  }
}

/** Comprehensive, reusable filter bar (dates/period/range/status/entity/search). */
export function Filters({ value, onChange, partyOptions, partyLabel, showSearch, className }: {
  value: FilterState;
  onChange: (f: FilterState) => void;
  partyOptions?: Opt[];
  partyLabel?: string;
  showSearch?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(true);
  const set = (k: keyof FilterState, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className={`card px-3.5 py-2.5 ${className || ""}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <Filter size={14} className="text-[var(--primary)]" />
        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--muted)]">Filters</span>
        <select className="input !w-auto !py-1.5 !text-[12.5px]" value={value.period} onChange={(e) => set("period", e.target.value)}>
          {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="input !w-auto !py-1.5 !text-[12.5px]" value={value.due} onChange={(e) => set("due", e.target.value)}>
          {DUES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {partyOptions ? (
          <div className="w-52"><Combobox value={value.party} onChange={(v) => set("party", v == null ? "" : String(v))}
            options={partyOptions} placeholder={partyLabel || "Any party…"} allowClear /></div>
        ) : null}
        {showSearch !== false ? (
          <input className="input !py-1.5 !text-[12.5px] !w-48" placeholder="Search…" value={value.search} onChange={(e) => set("search", e.target.value)} />
        ) : null}
        <button className="text-[11.5px] text-[var(--muted)] hover:text-[var(--text)] font-semibold" onClick={() => setExpanded(!expanded)}>
          {expanded ? "▴ less" : "▾ more"}
        </button>
        {isFiltering(value) ? (
          <button className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--danger)]" onClick={() => onChange({ ...emptyFilters })}>
            <RotateCcw size={12} /> Reset
          </button>
        ) : null}
      </div>
      {expanded && ["date", "month-pick", "year-pick", "range"].includes(value.period) ? (
        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[var(--border)]">
          {value.period === "date" ? <input type="date" className="input !w-44 !py-1.5 !text-[12.5px]" value={value.date} onChange={(e) => set("date", e.target.value)} /> : null}
          {value.period === "month-pick" ? <input type="month" className="input !w-44 !py-1.5 !text-[12.5px]" value={value.month} onChange={(e) => set("month", e.target.value)} /> : null}
          {value.period === "year-pick" ? <input type="number" min="2000" max="2100" placeholder="Year (YYYY)" className="input !w-32 !py-1.5 !text-[12.5px]" value={value.year} onChange={(e) => set("year", e.target.value)} /> : null}
          {value.period === "range" ? (
            <>
              <input type="date" className="input !w-40 !py-1.5 !text-[12.5px]" value={value.from} onChange={(e) => set("from", e.target.value)} />
              <span className="text-[var(--muted)] text-[12px]">→</span>
              <input type="date" className="input !w-40 !py-1.5 !text-[12.5px]" value={value.to} onChange={(e) => set("to", e.target.value)} />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
