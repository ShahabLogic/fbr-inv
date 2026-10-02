"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, auth } from "@/lib/api";
import type { Company, Me } from "@/lib/types";

type Toast = { id: number; msg: string; kind: "ok" | "err" };

type AppState = {
  me: Me | null;
  loading: boolean;
  company: Company | null;
  setCompany: (c: Company | null) => void;
  refreshMe: () => Promise<void>;
  toast: (msg: string, kind?: "ok" | "err") => void;
  toasts: Toast[];
};

const Ctx = createContext<AppState>(null as any);
let toastId = 0;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [company, setCompanyState] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    const id = ++toastId;
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data: Me = await api.get("/auth/me/");
      setMe(data);
      const saved = auth.companyId;
      const co = data.companies.find((c) => String(c.id) === String(saved)) || data.companies.find((c) => c.is_default) || data.companies[0] || null;
      setCompanyState(co);
      auth.setCompany(co?.id ?? null);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshMe(); }, [refreshMe]);

  const setCompany = useCallback((c: Company | null) => {
    setCompanyState(c);
    auth.setCompany(c?.id ?? null);
    window.dispatchEvent(new Event("company-changed"));
  }, []);

  return (
    <Ctx.Provider value={{ me, loading, company, setCompany, refreshMe, toast, toasts }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className="card anim-in px-4 py-3 text-sm font-semibold flex items-center gap-2 max-w-sm"
            style={{ borderColor: t.kind === "ok" ? "color-mix(in srgb,var(--ok) 50%,transparent)" : "color-mix(in srgb,var(--danger) 50%,transparent)" }}>
            <span>{t.kind === "ok" ? "✅" : "⚠️"}</span>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
export const useApp = () => useContext(Ctx);
