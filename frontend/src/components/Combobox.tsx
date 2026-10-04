"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export type Opt = { id: number | string; label: string; hint?: string };

/** Search + select combobox: type to filter, click to pick. Used for HS Code,
 * SRO Schedule/Item, UoM, Sale Type, Customers, Items, Parties. */
export function Combobox({ value, onChange, options, placeholder, allowClear, big }: {
  value: number | string | null | undefined;
  onChange: (v: number | string | null, opt?: Opt) => void;
  options: Opt[];
  placeholder?: string;
  allowClear?: boolean;
  big?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => options.find((o) => String(o.id) === String(value)) || null, [options, value]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options.slice(0, 60);
    return options.filter((o) => o.label.toLowerCase().includes(s) || (o.hint || "").toLowerCase().includes(s)).slice(0, 60);
  }, [options, q]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => { setOpen(!open); setQ(""); }}
        className={`input flex items-center justify-between gap-2 text-left ${big ? "!py-3 !text-[15px]" : ""}`}>
        <span className={`truncate ${selected ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
          {selected ? selected.label : placeholder || "Select…"}
        </span>
        <span className="flex items-center gap-1 text-[var(--muted)]">
          {allowClear && selected ? (
            <X size={13} onClick={(e) => { e.stopPropagation(); onChange(null); }} className="hover:text-[var(--danger)]" />
          ) : null}
          <ChevronDown size={14} />
        </span>
      </button>
      {open ? (
        <div className="absolute z-40 left-0 right-0 mt-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--card)] shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--bg-soft)]">
            <Search size={13} className="text-[var(--muted)]" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type to search…"
              className="bg-transparent outline-none flex-1 text-[13px] text-[var(--text)]" />
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {list.length === 0 ? <div className="px-3 py-2.5 text-[12px] text-[var(--muted)]">No matches</div> :
              list.map((o) => (
                <button type="button" key={o.id} onClick={() => { onChange(o.id, o); setOpen(false); }}
                  className={`w-full text-left px-3 py-1.5 text-[12.5px] hover:bg-[var(--bg-soft)] ${String(o.id) === String(value) ? "text-[var(--primary)] font-bold" : "text-[var(--text)]"}`}>
                  <div className="truncate">{o.label}</div>
                  {o.hint ? <div className="text-[10.5px] text-[var(--muted)] truncate">{o.hint}</div> : null}
                </button>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
