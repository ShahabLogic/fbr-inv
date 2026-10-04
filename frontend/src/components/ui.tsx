"use client";
import React from "react";
import { Loader2, X } from "lucide-react";

export function Btn({ children, onClick, variant = "primary", size = "md", disabled, loading, className = "", type = "button", title }: {
  children: React.ReactNode; onClick?: (e?: any) => void; variant?: "primary" | "ghost" | "outline" | "danger" | "ok";
  size?: "sm" | "md" | "lg"; disabled?: boolean; loading?: boolean; className?: string; type?: "button" | "submit"; title?: string;
}) {
  const base = "inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] transition-all select-none disabled:opacity-50 disabled:cursor-not-allowed active:scale-[.98]";
  const sizes = { sm: "text-[13px] px-3 py-1.5", md: "text-sm px-4 py-2.5", lg: "text-[15px] px-6 py-3" }[size];
  const variants: Record<string, string> = {
    primary: "grad-primary text-white shadow-[0_10px_24px_-10px_var(--primary)] hover:shadow-[0_14px_28px_-10px_var(--primary)] hover:brightness-110",
    ok: "bg-[var(--ok)] text-black/80 font-bold hover:brightness-110",
    ghost: "text-[var(--text)] hover:bg-[var(--card-2)]",
    outline: "border border-[var(--border)] text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)]",
    danger: "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger)] border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger)_25%,transparent)]",
  };
  return (
    <button type={type} title={title} disabled={disabled || loading} onClick={onClick} className={`${base} ${sizes} ${variants[variant]} ${className}`}>
      {loading ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Card({ children, className = "", hover = false, onClick }: { children: React.ReactNode; className?: string; hover?: boolean; onClick?: () => void }) {
  return <div onClick={onClick} className={`card p-5 ${hover ? "card-hover cursor-pointer" : ""} ${className}`}>{children}</div>;
}

export function Field({ label, children, hint, className = "" }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={`field ${className}`}>
      <label>{label}</label>
      {children}
      {hint ? <p className="text-[11px] text-[var(--muted)] mt-1">{hint}</p> : null}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(props, ref) {
  return <input ref={ref} {...props} className={`input ${props.className || ""}`} />;
});

export function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`input appearance-none ${props.className || ""}`}>{children}</select>;
}

export function Switch({ checked, onChange, label, disabled, className = "" }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; className?: string }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className={`inline-flex items-center gap-2.5 ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}>
      <span className={`relative w-11 h-6 rounded-full transition-all duration-200 ${checked ? "grad-primary" : "bg-[var(--border)]"}`}>
        <span className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white shadow transition-all duration-200 ${checked ? "left-[23px]" : "left-[3px]"}`} />
      </span>
      {label ? <span className="text-sm font-medium">{label}</span> : null}
    </button>
  );
}

export function Badge({ children, color, className = "", variant }: { children: React.ReactNode; color?: string; className?: string; variant?: "ok" | "warn" | "danger" | "info" | string }) {
  const map: Record<string, string> = { ok: "text-[var(--ok)]", warn: "text-[var(--warn)]", danger: "text-[var(--danger)]", info: "text-[var(--accent)]" };
  const vColor = variant ? map[variant] || color : color;
  return <span className={`badge ${vColor || "text-[var(--muted)] border-[var(--border)] bg-[var(--bg-soft)]"} ${className}`}>{children}</span>;
}

export function Stat({ label, value, sub, icon, accent = false }: { label: string; value: React.ReactNode; sub?: string; icon?: React.ReactNode; accent?: boolean }) {
  return (
    <Card className={`relative overflow-hidden ${accent ? "grad-soft" : ""}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[12px] font-semibold text-[var(--muted)] uppercase tracking-wide">{label}</div>
          <div className={`mt-1.5 text-[26px] font-extrabold tracking-tight ${accent ? "text-grad" : ""}`}>{value}</div>
          {sub ? <div className="text-[12px] text-[var(--muted)] mt-1">{sub}</div> : null}
        </div>
        {icon ? <div className="w-10 h-10 rounded-xl grad-primary text-white grid place-items-center opacity-90">{icon}</div> : null}
      </div>
    </Card>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,.55)", backdropFilter: "blur(3px)" }} onClick={onClose}>
      <div className={`card anim-in w-full ${wide ? "max-w-3xl" : "max-w-lg"} max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--border)]">
          <h3 className="font-bold text-[17px]">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--card-2)] text-[var(--muted)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-[var(--muted)]">
      <Loader2 className="animate-spin" size={28} />
      {label ? <div className="text-sm">{label}</div> : null}
    </div>
  );
}

export function Empty({ title = "Nothing here yet", sub, action }: { title?: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-14 text-[var(--muted)]">
      <div className="text-4xl mb-3 opacity-60">🗂️</div>
      <div className="font-semibold text-[var(--text)]">{title}</div>
      {sub ? <div className="text-sm mt-1">{sub}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (t: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 bg-[var(--bg-soft)] border border-[var(--border)] rounded-[12px] p-1 max-w-full mb-5">
      {tabs.map((t) => (
        <button key={t} onClick={() => onChange(t)}
          className={`px-4 py-2 rounded-[9px] text-[13px] font-semibold transition-all ${t === active ? "grad-primary text-white shadow" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
          {t}
        </button>
      ))}
    </div>
  );
}

export function Banner({ kind = "info", children, className = "" }: { kind?: "info" | "ok" | "warn" | "danger"; children: React.ReactNode; className?: string }) {
  const map = { info: "var(--accent)", ok: "var(--ok)", warn: "var(--warn)", danger: "var(--danger)" }[kind];
  return (
    <div className={`rounded-[10px] px-4 py-3 text-sm border mb-4 ${className}`}
      style={{ color: map, borderColor: `color-mix(in srgb, ${map} 40%, transparent)`, background: `color-mix(in srgb, ${map} 10%, transparent)` }}>
      {children}
    </div>
  );
}
