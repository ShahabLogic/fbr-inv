"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "lucide-react";

const DESTS: { label: string; hint?: string; href: string }[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "POS Terminal", hint: "sell · sessions · orders", href: "/pos" },
  { label: "Invoices", hint: "list · bulk send", href: "/invoices" },
  { label: "New Invoice", hint: "create · scenario picker", href: "/invoices/new" },
  { label: "Customers", href: "/customers" },
  { label: "Purchases", hint: "receive stock · AP", href: "/purchases" },
  { label: "New Purchase", href: "/purchases/new" },
  { label: "Suppliers", href: "/suppliers" },
  { label: "Items & Catalog", hint: "HS · UoM · MRP · profiles", href: "/items" },
  { label: "Stock", hint: "levels · movements", href: "/stock" },
  { label: "FBR Center", hint: "send queue · settings · masters", href: "/fbr" },
  { label: "Ledger & Accounts", href: "/accounting" },
  { label: "Reports", hint: "22 tabs · TB · closing · trends", href: "/reports" },
  { label: "Integrations", href: "/integrations" },
  { label: "Settings", hint: "company · roles · tax profiles", href: "/settings" },
  { label: "Usage Guide", hint: "setup flow · PRAL docs", href: "/guide" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); setQ(""); setIdx(0); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 30); }, [open]);

  const results = useMemo(() => {
    const s = q.toLowerCase();
    return DESTS.filter((d) => !s || `${d.label} ${d.hint || ""} ${d.href}`.toLowerCase().includes(s));
  }, [q]);

  const go = (href: string) => { setOpen(false); router.push(href); };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-start justify-center pt-[14vh] bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="w-full max-w-lg card !p-0 overflow-hidden anim-in shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
          <Command size={16} className="text-[var(--primary)]" />
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIdx(Math.min(idx + 1, results.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIdx(Math.max(idx - 1, 0)); }
              if (e.key === "Enter" && results[idx]) go(results[idx].href);
            }}
            placeholder="Jump to a page… (type to filter, ↑↓ navigate, ↵ open)"
            className="flex-1 bg-transparent outline-none text-[14.5px] font-semibold placeholder:text-[var(--muted)] placeholder:font-normal" />
          <kbd className="text-[10px] font-bold text-[var(--muted)] border border-[var(--border)] rounded px-1.5 py-0.5">ESC</kbd>
        </div>
        <div className="max-h-[46vh] overflow-auto py-1.5">
          {results.length === 0 ? <div className="px-4 py-6 text-center text-[13px] text-[var(--muted)]">No matches</div> : results.map((d, i) => (
            <button key={d.href} onMouseEnter={() => setIdx(i)} onClick={() => go(d.href)}
              className={`w-full flex items-baseline gap-2.5 px-4 py-2.5 text-left ${i === idx ? "bg-[var(--primary)]/10" : ""}`}>
              <span className={`font-bold text-[14px] ${i === idx ? "text-[var(--primary)]" : ""}`}>{d.label}</span>
              {d.hint ? <span className="text-[11.5px] text-[var(--muted)]">{d.hint}</span> : null}
              <span className="ml-auto text-[10.5px] font-mono text-[var(--muted)]">{d.href}</span>
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-[var(--border)] text-[10.5px] text-[var(--muted)]">⌘K / Ctrl-K to toggle · Enter to open</div>
      </div>
    </div>
  );
}
