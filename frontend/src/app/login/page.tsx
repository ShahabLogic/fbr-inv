"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, auth } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Btn, Card, Field, Input } from "@/components/ui";
import { Lock } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { refreshMe } = useApp();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [form, setForm] = useState({ username: "", password: "", company_name: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      if (mode === "signup") {
        const res = await api.post("/auth/signup/", form);
        auth.set(res.access, res.refresh);
      } else {
        const res = await api.post("/auth/token/", { username: form.username, password: form.password });
        auth.set(res.access, res.refresh);
      }
      await refreshMe();
      router.replace("/dashboard");
    } catch (ex: any) {
      setErr(ex.message || "Login failed");
    } finally { setBusy(false); }
  };

  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 grad-soft border-r border-[var(--border)] relative overflow-hidden">
        <div className="absolute -top-40 -right-40 w-[420px] h-[420px] rounded-full opacity-25 blur-3xl grad-primary" />
        <div className="absolute bottom-0 -left-24 w-[320px] h-[320px] rounded-full opacity-15 blur-3xl grad-primary" />
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl grad-primary grid place-items-center text-white font-extrabold text-lg">FB</div>
            <div>
              <div className="font-extrabold text-xl tracking-tight">FBR Suite</div>
              <div className="text-[11px] uppercase tracking-widest text-[var(--muted)] font-bold">Pakistan Digital Invoicing</div>
            </div>
          </div>
          <h1 className="mt-14 text-[42px] leading-[1.1] font-extrabold tracking-tight max-w-md">
            One workspace for <span className="text-grad">POS, invoicing, inventory & FBR compliance</span>
          </h1>
          <div className="mt-10 grid grid-cols-2 gap-3 max-w-md text-[13px]">
            {["⚡ Lightning POS checkout", "🧾 FBR Digital Invoice gateway", "📦 Inventory & moving-avg costing", "📒 Auto double-entry ledger", "🔍 Public QR invoice verification", "🏢 Multi-tenant data isolation"].map((f) => (
              <div key={f} className="card !rounded-[10px] px-3 py-2.5 font-semibold">{f}</div>
            ))}
          </div>
        </div>
        <div className="relative z-10 text-[12px] text-[var(--muted)]">Multi-tenant SaaS · Django + Next.js · gw.fbr.gov.pk DI v1 pipeline</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-[400px] anim-in">
          <div className="w-12 h-12 rounded-2xl grad-primary grid place-items-center text-white mb-4"><Lock size={20} /></div>
          <h2 className="text-[22px] font-extrabold tracking-tight">{mode === "login" ? "Welcome back" : "Create your workspace"}</h2>
          <p className="text-sm text-[var(--muted)] mt-1 mb-6">{mode === "login" ? "Sign in to your account to continue." : "A new company with its own books is created for you."}</p>
          {err ? <div className="banner rounded-[10px] px-3 py-2.5 text-sm mb-4 border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] text-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">{err}</div> : null}
          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" ? <Field label="Company name"><Input required value={form.company_name} onChange={set("company_name")} placeholder="e.g. Demo Retail Co" /></Field> : null}
            <Field label="Username"><Input required value={form.username} onChange={set("username")} placeholder="admin" autoComplete="username" /></Field>
            <Field label="Password"><Input required type="password" value={form.password} onChange={set("password")} placeholder="••••••" autoComplete="current-password" /></Field>
            <Btn type="submit" className="w-full" size="lg" loading={busy}>{mode === "login" ? "Sign in" : "Create account"}</Btn>
          </form>
          <div className="text-center text-sm text-[var(--muted)] mt-5">
            {mode === "login" ? (
              <>New here? <button className="text-[var(--primary)] font-bold hover:underline" onClick={() => setMode("signup")}>Create account</button></>
            ) : (
              <>Have an account? <button className="text-[var(--primary)] font-bold hover:underline" onClick={() => setMode("login")}>Sign in</button></>
            )}
          </div>
          <div className="mt-6 pt-4 border-t border-[var(--border)] text-[12px] text-[var(--muted)] text-center">
            Demo logins — admin/admin (2 tenants) · tenant2/tenant2 (isolated tenant)
          </div>
        </Card>
      </div>
    </div>
  );
}
