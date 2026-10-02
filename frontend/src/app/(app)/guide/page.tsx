"use client";
import { BookOpen, Boxes, Factory, FileText, Landmark, Package, Plug, Settings, ShoppingBag, ShoppingCart, Truck, Users } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui";

const FLOW = [
  { href: "/settings", icon: Settings, t: "1 · Configure workspace", d: "Company profile, NTN/CNIC, invoice prefix, letterhead & bank block, team roles, tax profiles (rates, bases, FED, SRO defaults)." },
  { href: "/fbr", icon: Factory, t: "2 · FBR gateway settings", d: "Sandbox vs production URLs, security tokens, SSL flag, POS auto-send, default tax profile & validation rules." },
  { href: "/customers", icon: Users, t: "3 · Add customers", d: "Buyer NTN/CNIC, payer type & province auto-flow into every FBR payload." },
  { href: "/items", icon: Package, t: "4 · Catalogue items", d: "HS code, UoM, retail price (MRP) & default tax profile per item." },
  { href: "/suppliers", icon: Truck, t: "5 · Suppliers & purchases", d: "Purchase invoices receive stock and post Accounts Payable automatically." },
  { href: "/invoices/new", icon: FileText, t: "6 · Create invoices", d: "Scenario picker with guidance, per-line tax math, batch/MFG/EXP, then submit → Send to FBR." },
  { href: "/pos", icon: ShoppingCart, t: "7 · Sell on POS", d: "Open a session with drawer cash, sell, close with counted-vs-expected variance. Orders list resends FBR failures." },
  { href: "/reports", icon: Landmark, t: "8 · Monitor & report", d: "Sales, FBR summaries, POS closing, trial balance, party balances & exports." },
];

const PRAL_DOCS = [
  { t: "Technical Documentation for DI API V1.12", d: "Endpoint specs, request/response schema, auth headers, validation rules." },
  { t: "DI User Manual V1.3 / V1.4 / V1.5", d: "FBR's official onboarding manuals for the Digital Invoicing portal." },
  { t: "DI Scenarios JSON for Sandbox Testing", d: "All SN-scenario payloads accepted by the sandbox gateway." },
  { t: "Error Message Guide — (Sales)", d: "Complete fault-code reference (e.g. 900901 Invalid Credentials) with fixes." },
  { t: "DI FAQs", d: "Official answers on tokens, registration, resubmission and credit notes." },
  { t: "HS Code List", d: "Authoritative HS code directory used by the HSCodes master." },
];

export default function GuidePage() {
  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-[24px] font-extrabold tracking-tight flex items-center gap-2.5"><BookOpen size={24} className="text-[var(--primary)]" /> Usage Guide</h1>
        <p className="text-sm text-[var(--muted)] mt-1">Everything needed to run FBR-compliant digital invoicing — setup flow, feature map and official PRAL documentation.</p>
      </div>

      <Card>
        <div className="text-[12px] uppercase tracking-wider font-bold text-[var(--muted)] mb-4">Setup flow</div>
        <div className="grid md:grid-cols-2 gap-3.5">
          {FLOW.map((f) => (
            <Link key={f.href} href={f.href} className="flex items-start gap-3.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-soft)] p-4 hover:border-[var(--primary)] transition-colors">
              <f.icon size={20} className="text-[var(--primary)] mt-0.5 shrink-0" />
              <div>
                <div className="font-bold text-[14px]">{f.t}</div>
                <div className="text-[12.5px] text-[var(--muted)] mt-0.5 leading-relaxed">{f.d}</div>
              </div>
            </Link>
          ))}
        </div>
      </Card>

      <Card>
        <div className="text-[12px] uppercase tracking-wider font-bold text-[var(--muted)] mb-4">Official PRAL / FBR documentation bundle</div>
        <div className="grid md:grid-cols-2 gap-3.5">
          {PRAL_DOCS.map((p) => (
            <div key={p.t} className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-soft)] p-4">
              <div className="font-bold text-[13.5px]">{p.t}</div>
              <div className="text-[12.5px] text-[var(--muted)] mt-0.5 leading-relaxed">{p.d}</div>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-[var(--muted)] mt-4">PDFs ship with the ERPNEXT-Pakistan FBR kit repository (<b>PRAL Guide</b> folder) and are mirrored in this project's docs for reference.</p>
      </Card>

      <Card>
        <div className="text-[12px] uppercase tracking-wider font-bold text-[var(--muted)] mb-3">Feature map</div>
        <div className="grid sm:grid-cols-3 gap-2 text-[12.5px]">
          {[["POS Terminal", "/pos", ShoppingCart], ["Invoices", "/invoices", FileText], ["Customers", "/customers", Users], ["Purchases", "/purchases", ShoppingBag], ["Suppliers", "/suppliers", Truck], ["Items & Catalog", "/items", Package], ["Stock", "/stock", Boxes], ["FBR Center", "/fbr", Factory], ["Ledger & Accounts", "/accounting", Landmark], ["Reports", "/reports", Landmark], ["Integrations", "/integrations", Plug], ["Settings", "/settings", Settings]].map(([lbl, href, Icon]: any) => (
            <Link key={href} href={href} className="flex items-center gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-3.5 py-2.5 hover:border-[var(--primary)] transition-colors font-bold"><Icon size={15} className="text-[var(--primary)]" /> {lbl}</Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
