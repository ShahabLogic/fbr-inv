"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Menu, Palette, Plus, RefreshCw } from "lucide-react";
import { useApp } from "./AppContext";
import { THEMES, useTheme } from "./ThemeProvider";
import { auth } from "@/lib/api";
import { Field, Input, Modal, Btn } from "./ui";
import { api } from "@/lib/api";

const TITLES: [string, string][] = [
  ["/dashboard", "Dashboard"], ["/pos", "POS Terminal"], ["/invoices", "Invoices"],
  ["/customers", "Customers"], ["/items", "Items & Catalog"], ["/stock", "Stock Management"],
  ["/fbr", "FBR Center"], ["/ledger", "Party Ledger"], ["/accounting", "GL & Accounts"], ["/reports", "Reports & Analytics"],
  ["/purchases", "Purchases"], ["/suppliers", "Suppliers"], ["/admin", "Hosting Admin"],
  ["/integrations", "Gateway Integrations"], ["/settings", "Settings"], ["/guide", "Usage Guide"],
];

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, company, setCompany, refreshMe, toast } = useApp();
  const { theme, setTheme } = useTheme();
  const [menu, setMenu] = useState<"" | "company" | "theme" | "user">("");
  const [newOpen, setNewOpen] = useState(false);
  const [coName, setCoName] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const title = TITLES.find(([p]) => pathname.startsWith(p))?.[1] || "FBR Suite";

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(""); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const createCompany = async () => {
    setBusy(true);
    try {
      await api.post("/companies/", { name: coName, abbr: coName.slice(0, 3).toUpperCase() });
      await refreshMe();
      setNewOpen(false);
      setCoName("");
      toast("Workspace created with default chart of accounts");
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  };

  const Drop = "absolute right-0 top-full mt-2 card p-2 z-50 min-w-[220px] anim-in";
  const Item = "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-[var(--card-2)]";

  return (
    <header className="sticky top-0 z-30 h-16 flex items-center gap-3 px-4 lg:px-6 border-b border-[var(--border)] backdrop-blur" style={{ background: "color-mix(in srgb, var(--bg) 82%, transparent)" }}>
      <button className="lg:hidden text-[var(--muted)]" onClick={onMenu}><Menu size={20} /></button>
      <h1 className="text-[17px] font-extrabold tracking-tight">{title}</h1>

      <div className="ml-auto flex items-center gap-1.5" ref={ref}>
        {/* theme */}
        <div className="relative">
          <Btn variant="ghost" size="sm" onClick={() => setMenu(menu === "theme" ? "" : "theme")} title="Change theme">
            <Palette size={17} />
          </Btn>
          {menu === "theme" ? (
            <div className={Drop}>
              <div className="px-3 py-1.5 text-[11px] uppercase tracking-wider font-bold text-[var(--muted)]">Theme</div>
              {THEMES.map((t) => (
                <button key={t.id} className={Item} onClick={() => { setTheme(t.id); setMenu(""); }}>
                  <span className="flex gap-1">{t.swatch.map((c) => <span key={c} className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: c }} />)}</span>
                  <span className={theme === t.id ? "font-bold text-[var(--primary)]" : ""}>{t.label}</span>
                  {theme === t.id ? <span className="ml-auto text-[var(--primary)]">✓</span> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* company switcher */}
        {me?.user?.is_superuser ? (
          <span className="hidden md:inline-flex items-center gap-1 text-[10.5px] font-extrabold tracking-wider text-[var(--primary)] border border-[var(--primary)]/40 bg-[var(--primary)]/10 rounded-full px-2.5 py-1" title="Superuser — open any workspace from /admin">
            SU
          </span>
        ) : null}
        <div className="relative">
          <Btn variant="outline" size="sm" onClick={() => setMenu(menu === "company" ? "" : "company")}>
            <span className="w-5 h-5 rounded-md grad-primary text-white grid place-items-center text-[10px] font-extrabold">{company?.abbr?.slice(0, 2)}</span>
            <span className="max-w-[140px] truncate hidden sm:inline">{company?.name}</span>
            <ChevronDown size={13} />
          </Btn>
          {menu === "company" ? (
            <div className={Drop}>
              <div className="px-3 py-1.5 text-[11px] uppercase tracking-wider font-bold text-[var(--muted)]">{me?.user?.is_superuser ? "All workspaces (superuser)" : "Workspaces"}</div>
              {(me?.companies || []).map((c) => (
                <button key={c.id} className={Item} onClick={() => { setCompany(c); setMenu(""); }}>
                  <span className="w-6 h-6 rounded-lg grad-primary text-white grid place-items-center text-[10px] font-bold">{c.abbr?.slice(0, 2)}</span>
                  <span className="truncate">{c.name}</span>
                  {company?.id === c.id ? <span className="ml-auto text-[var(--primary)] font-bold">✓</span> : null}
                </button>
              ))}
              <button className={`${Item} text-[var(--accent)]`} onClick={() => { setMenu(""); setNewOpen(true); }}>
                <Plus size={15} /> New workspace
              </button>
            </div>
          ) : null}
        </div>

        {/* user */}
        <div className="relative">
          <Btn variant="ghost" size="sm" onClick={() => setMenu(menu === "user" ? "" : "user")}>
            <span className="w-6 h-6 rounded-full bg-[var(--card-2)] border border-[var(--border)] grid place-items-center text-[11px] font-bold">
              {(me?.user.username || "?").slice(0, 2).toUpperCase()}
            </span>
          </Btn>
          {menu === "user" ? (
            <div className={Drop}>
              <div className="px-3 py-2 text-[13px]">
                <div className="font-bold">{me?.user.username}</div>
                <div className="text-[var(--muted)] text-[11px]">{company?.role || "member"} · {company?.name}</div>
              </div>
              <button className={`${Item} text-[var(--danger)]`} onClick={() => { auth.clear(); router.push("/login"); }}>
                <LogOut size={15} /> Sign out
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Create new workspace">
        <Field label="Company / business name"><Input value={coName} onChange={(e) => setCoName(e.target.value)} placeholder="e.g. Karachi Distributors (Pvt) Ltd" /></Field>
        <p className="text-[12px] text-[var(--muted)] mt-3">A fresh tenant is created with its own chart of accounts, warehouse, tax profiles and FBR settings — fully isolated from your other workspaces.</p>
        <div className="flex justify-end gap-2 mt-5">
          <Btn variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Btn>
          <Btn onClick={createCompany} loading={busy} disabled={!coName.trim()}>Create workspace</Btn>
        </div>
      </Modal>
    </header>
  );
}
