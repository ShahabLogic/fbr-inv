"use client";
import { createContext, useContext, useEffect, useState } from "react";

export const THEMES = [
  { id: "indigo", label: "Indigo Night", swatch: ["#6366f1", "#8b5cf6", "#22d3ee"], dark: true },
  { id: "emerald", label: "Emerald Deep", swatch: ["#10b981", "#22d3ee", "#a3e635"], dark: true },
  { id: "amber", label: "Amber Sand (Light)", swatch: ["#d97706", "#ea580c", "#0d9488"], dark: false },
  { id: "rose", label: "Rose Noir", swatch: ["#f43f5e", "#d946ef", "#fb923c"], dark: true },
];

const ThemeCtx = createContext<{ theme: string; setTheme: (t: string) => void }>({ theme: "indigo", setTheme: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState("indigo");
  useEffect(() => {
    const saved = localStorage.getItem("fbrs_theme") || "indigo";
    setThemeState(saved);
    document.documentElement.className = document.documentElement.className.replace(/theme-\w+/g, "").trim() + ` theme-${saved}`;
  }, []);
  const setTheme = (t: string) => {
    setThemeState(t);
    localStorage.setItem("fbrs_theme", t);
    document.documentElement.className = document.documentElement.className.replace(/theme-\w+/g, "").trim() + ` theme-${t}`;
  };
  return <ThemeCtx.Provider value={{ theme, setTheme }}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);
