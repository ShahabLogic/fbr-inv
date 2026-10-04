"use client";
import { useState } from "react";
import { Filter, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Combobox, Opt } from "./Combobox";

export type FilterState = {
  period: string;
  date: string; month: string; year: string; from: string; to: string;
  due: string;
  party: string;
  search: string;
  amountMin: string;
  amountMax: string;
  stockAlert: string;
  group: string;
  isActive: string;
};

export const emptyFilters: FilterState = {
  period: "", date: "", month: "", year: "", from: "", to: "",
  due: "", party: "", search: "",
  amountMin: "", amountMax: "", stockAlert: "", group: "", isActive: "",
};

export const INVOICE_STATUSES: [string, string][] = [
  ["", "Any status"], ["pending", "Pending"], ["paid", "Paid"], ["overdue", "Overdue"],
  ["draft", "Draft"], ["submitted", "Submitted"], ["partly_paid", "Partly paid"], ["cancelled", "Cancelled"],
];

export const STOCK_ALERT_OPTS: [string, string][] = [
  ["", "All stock levels"], ["out", "Out of stock (qty = 0)"], ["alert", "Alert — critical (qty ≤ 5)"],
  ["low", "Low stock (qty ≤ 10)"], ["ok", "Healthy (qty > 10)"],
];

const PERIODS: [string, string][] = [
  ["", "All time"], ["today", "Today"], ["week", "This week"], ["month", "This month"],
  ["quarter", "This quarter"], ["year", "This year"], ["date", "Single date…"],
  ["month-pick", "Month…"], ["year-pick", "Year…"], ["range", "Date range…"],
];

export function filtersToParams(f: FilterState): string {
  const q = new URLSearchParams();
  if (["today", "week", "month", "quarter", "year"].includes(f.period)) q.set("period", f.period);
  if (f.period === "date" && f.date) q.set("date", f.date);
  if (f.period === "month-pick" && f.month) q.set("month", f.month);
  if (f.period === "year-pick" && f.year) q.set("year", f.year);
  if (f.period === "range") { if (f.from) q.set("from", f.from); if (f.to) q.set("to", f.to); }
  if (f.due) q.set("due", f.due);
  if (f.party) q.set("customer", f.party);
  if (f.search) q.set("search", f.search);
  if (f.amountMin) q.set("amount_min", f.amountMin);
  if (f.amountMax) q.set("amount_max", f.amountMax);
  if (f.group) q.set("group", f.group);
  if (f.isActive) q.set("is_active", f.isActive);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function isFiltering(f: FilterState) {
  return !!(f.period || f.due || f.party || f.search || f.from || f.to || f.date || f.month || f.year
    || f.amountMin || f.amountMax || f.stockAlert || f.group || f.isActive);
}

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

/** Client-side stock alert filter */
export function applyStockAlert(rows: any[], alert: string, qtyKey = "qty"): any[] {
  if (!alert) return rows;
  return rows.filter((r) => {
    const qty = Number(r[qtyKey] ?? r.stock_qty ?? 0);
    if (alert === "out") return qty <= 0;
    if (alert === "alert") return qty > 0 && qty <= 5;
    if (alert === "low") return qty > 0 && qty <= 10;
    if (alert === "ok") return qty > 10;
    return true;
  });
}

/** Client-side amount filter */
export function applyAmountFilter(rows: any[], minAmt: string, maxAmt: string, key = "grand_total"): any[] {
  let r = [...rows];
  if (minAmt) r = r.filter((x) => Number(x[key] ?? 0) >= Number(minAmt));
  if (maxAmt) r = r.filter((x) => Number(x[key] ?? 0) <= Number(maxAmt));
  return r;
}

/** Client-side active filter */
export function applyActiveFilter(rows: any[], isActive: string, key = "is_active"): any[] {
  if (!isActive) return rows;
  return rows.filter((r) => isActive === "true" ? r[key] : !r[key]);
}

export function Filters({ value, onChange, partyOptions, partyLabel, showSearch, showAmount,
  showStock, showStatus, statusOptions, showGroup, groupOptions, showActive, className }: {
  value: FilterState;
  onChange: (f: FilterState) => void;
  partyOptions?: Opt[];
  partyLabel?: string;
  showSearch?: boolean;
  showAmount?: boolean;
  showStock?: boolean;
  showStatus?: boolean;
  statusOptions?: [string, string][];
  showGroup?: boolean;
  groupOptions?: Opt[];
  showActive?: boolean;
  className?: string;
}) {
  const [advanced, setAdvanced] = useState(false);
  const set = (k: keyof FilterState, v: string) => onChange({ ...value, [k]: v });
  const duopts = statusOptions || INVOICE_STATUSES;
  const hasAdvancedPanel = !!(showAmount || showStock || showGroup || showActive || partyOptions);
  const advCount = [value.amountMin, value.amountMax, value.stockAlert, value.group, value.isActive, value.party].filter(Boolean).length;

  return (
    <div className={`card px-3.5 py-2.5 space-y-2 ${className || ""}`}>
      {/* Row 1: quick filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter size={14} className="text-[var(--primary)] shrink-0" />
        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--muted)]">Filters</span>

        <select className="input !w-auto !py-1.5 !text-[12.5px]" value={value.period} onChange={(e) => set("period", e.target.value)}>
          {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        {showStatus !== false ? (
          <select className="input !w-auto !py-1.5 !text-[12.5px]" value={value.due} onChange={(e) => set("due", e.target.value)}>
            {duopts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : null}

        {showSearch !== false ? (
          <input className="input !py-1.5 !text-[12.5px] !w-44" placeholder="Search…" value={value.search} onChange={(e) => set("search", e.target.value)} />
        ) : null}

        {hasAdvancedPanel ? (
          <button
            onClick={() => setAdvanced(!advanced)}
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${advanced ? "border-[var(--primary)] text-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]" : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"}`}
          >
            <SlidersHorizontal size={12} />
            Advanced
            {advCount > 0 ? (
              <span className="bg-[var(--primary)] text-white rounded-full text-[9px] font-bold w-4 h-4 inline-flex items-center justify-center">{advCount}</span>
            ) : null}
          </button>
        ) : null}

        {isFiltering(value) ? (
          <button className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--danger)]" onClick={() => onChange({ ...emptyFilters })}>
            <RotateCcw size={12} /> Reset
          </button>
        ) : null}
      </div>

      {/* Row 2: date sub-inputs */}
      {["date", "month-pick", "year-pick", "range"].includes(value.period) ? (
        <div className="flex items-center gap-2 pt-1.5 border-t border-[var(--border)]">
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

      {/* Row 3: advanced panel */}
      {advanced && hasAdvancedPanel ? (
        <div className="pt-2.5 border-t border-[var(--border)] grid sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {partyOptions ? (
            <div>
              <div className="text-[10.5px] uppercase font-bold text-[var(--muted)] mb-1">{partyLabel || "Party"}</div>
              <Combobox value={value.party} onChange={(v) => set("party", v == null ? "" : String(v))}
                options={partyOptions} placeholder={`Any ${partyLabel?.toLowerCase() || "party"}…`} allowClear />
            </div>
          ) : null}

          {showAmount ? (
            <div>
              <div className="text-[10.5px] uppercase font-bold text-[var(--muted)] mb-1">Amount Range (PKR)</div>
              <div className="flex items-center gap-1.5">
                <input type="number" min="0" step="any" placeholder="Min" className="input !py-1.5 !text-[12.5px] !w-full" value={value.amountMin} onChange={(e) => set("amountMin", e.target.value)} />
                <span className="text-[var(--muted)] text-xs shrink-0">–</span>
                <input type="number" min="0" step="any" placeholder="Max" className="input !py-1.5 !text-[12.5px] !w-full" value={value.amountMax} onChange={(e) => set("amountMax", e.target.value)} />
              </div>
            </div>
          ) : null}

          {showStock ? (
            <div>
              <div className="text-[10.5px] uppercase font-bold text-[var(--muted)] mb-1">Stock Level</div>
              <select className="input !w-full !py-1.5 !text-[12.5px]" value={value.stockAlert} onChange={(e) => set("stockAlert", e.target.value)}>
                {STOCK_ALERT_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          ) : null}

          {showGroup && groupOptions ? (
            <div>
              <div className="text-[10.5px] uppercase font-bold text-[var(--muted)] mb-1">Item Group</div>
              <Combobox value={value.group} onChange={(v) => set("group", v == null ? "" : String(v))}
                options={groupOptions} placeholder="Any group…" allowClear />
            </div>
          ) : null}

          {showActive ? (
            <div>
              <div className="text-[10.5px] uppercase font-bold text-[var(--muted)] mb-1">Active Status</div>
              <select className="input !w-full !py-1.5 !text-[12.5px]" value={value.isActive} onChange={(e) => set("isActive", e.target.value)}>
                <option value="">All records</option>
                <option value="true">Active only</option>
                <option value="false">Inactive only</option>
              </select>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
