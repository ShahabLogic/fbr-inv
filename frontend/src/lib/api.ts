"use client";

const A = "fbrs_access";
const R = "fbrs_refresh";
const C = "fbrs_company";

/** Authenticated CSV/blob download for /api<File>Response endpoints. */
export async function downloadCsv(path: string, name?: string) {
  const headers: Record<string, string> = {};
  const access = typeof localStorage !== "undefined" ? localStorage.getItem(A) : null;
  const companyId = typeof localStorage !== "undefined" ? localStorage.getItem(C) : null;
  if (access) headers["Authorization"] = `Bearer ${access}`;
  if (companyId) headers["X-Company-Id"] = companyId;
  const res = await fetch(`/api${path}`, { headers });
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name || path.replace(/[?&=].*$/, "").split("/").filter(Boolean).join("-") + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

export const auth = {
  get access() { return typeof window !== "undefined" ? localStorage.getItem(A) : null; },
  get refresh() { return typeof window !== "undefined" ? localStorage.getItem(R) : null; },
  get companyId() { return typeof window !== "undefined" ? localStorage.getItem(C) : null; },
  set(a: string, r: string) { localStorage.setItem(A, a); localStorage.setItem(R, r); },
  setCompany(id: number | null) { id ? localStorage.setItem(C, String(id)) : localStorage.removeItem(C); },
  clear() { localStorage.removeItem(A); localStorage.removeItem(R); },
};

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    const msg = typeof body === "object" && body
      ? body.detail || body.error || JSON.stringify(body).slice(0, 400)
      : String(body).slice(0, 400);
    super(msg);
    this.status = status;
    this.body = body;
  }
}

async function raw(method: string, path: string, body?: any, extra?: Record<string, string>) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extra || {}),
  };
  if (auth.access) headers["Authorization"] = `Bearer ${auth.access}`;
  if (auth.companyId) headers["X-Company-Id"] = auth.companyId;
  if (typeof window !== "undefined") headers["X-Frontend-Origin"] = window.location.origin;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ctype = res.headers.get("content-type") || "";
  const data = ctype.includes("json") ? await res.json().catch(() => null) : await res.text();
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !path.includes("/auth/")) {
      auth.clear();
      window.location.href = "/login";
    }
    throw new ApiError(res.status, data);
  }
  return data;
}

export const api = {
  get: (p: string, extra?: Record<string, string>) => raw("GET", p, undefined, extra),
  post: (p: string, b?: any) => raw("POST", p, b),
  patch: (p: string, b?: any) => raw("PATCH", p, b),
  put: (p: string, b?: any) => raw("PUT", p, b),
  del: (p: string) => raw("DELETE", p),
};

export const fmt = {
  money(n: number | string | null | undefined, cur = "PKR") {
    const v = Number(n || 0);
    return `${cur} ${v.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  },
  num(n: number | string | null | undefined) {
    return Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 });
  },
  date(d: string | null | undefined) {
    if (!d) return "-";
    return new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" });
  },
};
