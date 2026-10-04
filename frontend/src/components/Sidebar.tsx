"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpen, Boxes, Building2, ChevronLeft, CircleDollarSign, Factory, FileBarChart2,
  FileText, LayoutDashboard, Landmark, Package, Plug, Settings, ShoppingBag, ShoppingCart, Truck, Users, X,
} from "lucide-react";
import { useApp } from "./AppContext";

const NAV = [
  { group: "Main", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/pos", label: "POS Terminal", icon: ShoppingCart },
  ]},
  { group: "Sales", items: [
    { href: "/invoices", label: "Invoices", icon: FileText },
    { href: "/customers", label: "Customers", icon: Users },
  ]},
  { group: "Buying", items: [
    { href: "/purchases", label: "Purchases", icon: ShoppingBag },
    { href: "/suppliers", label: "Suppliers", icon: Truck },
  ]},
  { group: "Inventory", items: [
    { href: "/items", label: "Items & Catalog", icon: Package },
    { href: "/stock", label: "Stock", icon: Boxes },
  ]},
  { group: "FBR", items: [
    { href: "/fbr", label: "FBR Center", icon: Factory },
  ]},
  { group: "Finance", items: [
    { href: "/ledger", label: "Party Ledger", icon: BookOpen },
    { href: "/accounting", label: "GL & Accounts", icon: Landmark },
    { href: "/reports", label: "Reports", icon: FileBarChart2 },
  ]},
  { group: "System", items: [
    { href: "/integrations", label: "Integrations", icon: Plug },
    { href: "/settings", label: "Settings", icon: Settings },
  ]},
  { group: "Support", items: [
    { href: "/guide", label: "Usage Guide", icon: BookOpen },
  ]},
];

export function Sidebar({ mobileOpen, setMobileOpen }: { mobileOpen: boolean; setMobileOpen: (v: boolean) => void }) {
  const pathname = usePathname();
  const { company, me } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const isSuper = !!me?.user?.is_superuser;
  const nav = isSuper ? [...NAV, { group: "Hosting Admin", items: [{ href: "/admin", label: "Admin Panel", icon: Building2 }] }] : NAV;

  return (
    <>
      {mobileOpen ? <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setMobileOpen(false)} /> : null}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col h-screen transition-all duration-200 border-r border-[var(--border)]
        bg-[var(--bg-soft)] ${collapsed ? "w-[74px]" : "w-[248px]"} ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="flex items-center gap-2.5 px-4 h-16 border-b border-[var(--border)]">
          <div className="w-9 h-9 shrink-0 rounded-xl grad-primary grid place-items-center text-white font-extrabold text-[15px] shadow-[0_8px_20px_-8px_var(--primary)]">
            {company?.logo_text?.slice(0, 2) || company?.abbr?.slice(0, 2) || <Building2 size={17} />}
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="font-extrabold text-[15px] tracking-tight truncate">{company?.name || "FBR Suite"}</div>
              <div className="text-[10px] uppercase tracking-widest text-[var(--muted)] font-bold">Multi-Tenant POS</div>
            </div>
          ) : null}
          <button className="ml-auto lg:hidden text-[var(--muted)]" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {nav.map((g) => (
            <div key={g.group}>
              {!collapsed ? <div className="px-2.5 mb-1.5 text-[10px] uppercase tracking-widest font-bold text-[var(--muted)]">{g.group}</div> : null}
              <div className="space-y-0.5">
                {g.items.map((it) => {
                  const active = pathname.startsWith(it.href);
                  return (
                    <Link key={it.href} href={it.href} title={collapsed ? it.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] font-semibold transition-all
                        ${active ? "grad-primary text-white shadow-[0_8px_20px_-8px_var(--primary)]" : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--card-2)]"}
                        ${collapsed ? "justify-center !px-0" : ""}`}>
                      <it.icon size={17} className="shrink-0" />
                      {!collapsed ? <span>{it.label}</span> : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-2.5 border-t border-[var(--border)] hidden lg:block">
          <button onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-semibold text-[var(--muted)] hover:bg-[var(--card-2)]">
            <ChevronLeft size={16} className={`transition-transform ${collapsed ? "rotate-180" : ""}`} />
            {!collapsed ? "Collapse" : null}
          </button>
        </div>
      </aside>
    </>
  );
}
