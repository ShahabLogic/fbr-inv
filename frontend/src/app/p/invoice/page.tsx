"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, ShieldAlert, Search } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_BASE || (process.env.NEXT_PUBLIC_API_URL ? `${process.env.NEXT_PUBLIC_API_URL}/api` : "/api");

export default function PublicFbrStatusPage() {
  const [num, setNum] = useState("");
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const lookup = async (n: string) => {
    if (!n.trim()) return;
    setBusy(true); setTried(true); setRes(null);
    try {
      const r = await fetch(`${API}/public/fbr-status/${encodeURIComponent(n.trim())}/`);
      setRes(await r.json());
    } catch { setRes({ found: false, status: "Lookup failed — try again" }); }
    setBusy(false);
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("fbr_no");
    if (q) { setNum(q); lookup(q); }
  }, []);

  return (
    <div className="min-h-screen grid place-items-center bg-[#0b1020] text-white p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="text-[22px] font-extrabold tracking-tight">FBR Invoice Status Check</div>
          <p className="text-[13px] text-white/60 mt-1">Bare status-only verification by FBR invoice number — no login, no amounts, no buyer data.</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); lookup(num); }} className="flex gap-2 mb-5">
          <input value={num} onChange={(e) => setNum(e.target.value)} placeholder="FBR invoice number e.g. 12345678901234"
            className="flex-1 bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-[14px] outline-none focus:border-violet-400 placeholder:text-white/40" />
          <button disabled={busy || !num.trim()} className="bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-xl px-4 py-3 font-bold text-[14px] inline-flex items-center gap-1.5">
            <Search size={15} /> {busy ? "Checking…" : "Check"}
          </button>
        </form>
        {res ? (
          <div className={`rounded-2xl border p-5 text-center ${res.found ? "border-emerald-500/40 bg-emerald-500/10" : "border-rose-500/40 bg-rose-500/10"}`}>
            <div className="flex justify-center mb-3">{res.found ? <BadgeCheck size={36} className="text-emerald-400" /> : <ShieldAlert size={36} className="text-rose-400" />}</div>
            <div className={`text-[15px] font-extrabold ${res.found ? "text-emerald-300" : "text-rose-300"}`}>{res.status}</div>
            <div className="text-[13px] font-mono text-white/80 mt-1.5">{res.invoice_number}</div>
            {res.found ? (
              <div className="text-[12.5px] text-white/60 mt-3 space-y-0.5">
                <div>Seller: <b className="text-white/80">{res.seller}</b></div>
                <div>Registered: <b className="text-white/80">{res.dated}</b></div>
                <div>Our reference: <b className="text-white/80">{res.our_ref}</b></div>
              </div>
            ) : null}
          </div>
        ) : tried && busy ? null : (
          <div className="text-center text-[12px] text-white/40">Status mode only — scan a printed invoice QR for the full public view.</div>
        )}
        <div className="text-center text-[11px] text-white/30 mt-6">FBR Suite · Digital Invoicing verification</div>
      </div>
    </div>
  );
}
