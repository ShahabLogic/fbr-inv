"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CheckCircle2, DoorClosed, DoorOpen, ListChecks, Minus, Pencil, Plus, Receipt, RefreshCw, Search, Send, ShoppingCart, SlidersHorizontal, Trash2, User } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, Spinner } from "@/components/ui";
import { Combobox } from "@/components/Combobox";
import type { Item } from "@/lib/types";

type Cart = { item: Item; qty: number }[];
type TaxAdj = { open: boolean; st: string; ft: string; et: string; fed: string; customLabel: string; customRate: string; plain: boolean };
const blankAdj: TaxAdj = { open: false, st: "", ft: "", et: "", fed: "", customLabel: "", customRate: "", plain: false };

function line(item: Item, qty: number, adj?: TaxAdj) {
  const net = qty * Number(item.sale_price);
  const base = item.basis === "retail_price" ? qty * Number(item.retail_price || item.sale_price)
    : item.basis === "fixed_notified" ? Number(item.retail_price || net) : net;
  const r = (ov: string, dft: number) => (ov !== "" ? Number(ov) : dft);
  let st = base * r(adj?.st ?? "", item.st_rate || 0) / 100;
  let ft = base * r(adj?.ft ?? "", item.ft_rate || 0) / 100;
  let et = base * r(adj?.et ?? "", item.et_rate || 0) / 100;
  let custom = base * r(adj?.customRate ?? "", 0) / 100;
  if (adj?.plain) { st = ft = et = custom = 0; }
  return { net, base, tax: st + ft + et, custom, gross: base + st + ft + et + custom };
}

export default function POSPage() {
  const { company, toast } = useApp();
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<Cart>([]);
  const [mode, setMode] = useState("cash");
  const [tendered, setTendered] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<any>(null);
  const [session, setSession] = useState<any>(null);
  const [openModal, setOpenModal] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const [openingCash, setOpeningCash] = useState("0");
  const [countedCash, setCountedCash] = useState("");
  const [closingNote, setClosingNote] = useState("");
  const [summary, setSummary] = useState<any>(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [corrId, setCorrId] = useState<number | null>(null);
  const [corrNtn, setCorrNtn] = useState("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [custId, setCustId] = useState<string>("");
  const [adj, setAdj] = useState<TaxAdj>(blankAdj);

  const loadOrders = async () => {
    try { const all = await api.get("/invoices/?is_pos=1"); setOrders((all || []).slice().reverse().slice(0, 40)); } catch { setOrders([]); }
  };
  const openOrders = () => { setOrdersOpen(true); loadOrders(); };
  const resendOrder = async (id: number) => {
    try { const r = await api.post(`/invoices/${id}/send_to_fbr/`); toast(r.ok ? "Accepted by FBR" : "FBR responded — see status", r.ok ? "ok" : "err"); loadOrders(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const correctResend = async (id: number) => {
    try {
      const r = await api.post(`/invoices/${id}/update_fbr_fields/`, { buyer_ntn_cnic: corrNtn, send: 1 });
      toast(r.ok ? "Corrected & accepted by FBR" : "Saved — FBR responded with a fault", r.ok ? "ok" : "err");
      setCorrId(null); loadOrders();
    } catch (e: any) { toast(e.message, "err"); }
  };
  const searchRef = useRef<HTMLInputElement>(null);

  const loadSession = () => api.get("/pos-sessions/current/").then((s) => {
    setSession(s);
    if (!s) setOpenModal(true);
  }).catch(() => {});
  const load = () => api.get("/items/?active=true").then(setItems).catch(() => setItems([]));
  const loadCustomers = () => api.get("/customers/").then((d) => setCustomers(d.results || d || [])).catch(() => setCustomers([]));
  useEffect(() => { if (company) { setItems(null); setSession(null); load(); loadSession(); loadCustomers(); } }, [company]);

  const openSession = async () => {
    setBusy(true);
    try {
      const s = await api.post("/pos-sessions/", { opening_cash: openingCash || "0" });
      setSession(s); setOpenModal(false); toast(`POS session #${s.id} opened`);
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  const closeSession = async () => {
    setBusy(true);
    try {
      const s = await api.post(`/pos-sessions/${session.id}/close/`, { counted_cash: countedCash || "0", closing_note: closingNote });
      setSummary(s); setSession(null); setCloseModal(false); setClosingNote(""); toast("Session closed");
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const visible = useMemo(() => (items || []).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()) || i.code.toLowerCase().includes(q.toLowerCase()) || (i.barcode || "").includes(q)), [items, q]);

  const totals = useMemo(() => cart.reduce((a, c) => { const l = line(c.item, c.qty, adj); return { net: a.net + l.net, tax: a.tax + l.tax, custom: a.custom + l.custom, grand: a.grand + l.gross }; }, { net: 0, tax: 0, custom: 0, grand: 0 }), [cart, adj]);

  const add = (item: Item) => {
    setCart((c) => {
      const found = c.find((x) => x.item.id === item.id);
      if (found) return c.map((x) => x.item.id === item.id ? { ...x, qty: x.qty + 1 } : x);
      return [...c, { item, qty: 1 }];
    });
    setQ("");
    searchRef.current?.focus();
  };
  const setQty = (id: number, qty: number) => setCart((c) => qty <= 0 ? c.filter((x) => x.item.id !== id) : c.map((x) => x.item.id === id ? { ...x, qty } : x));

  const checkout = async () => {
    if (!cart.length) return;
    setBusy(true);
    const ov = (ovKey: string, dft: number) => (adj[ovKey as keyof TaxAdj] !== "" ? String(adj[ovKey as keyof TaxAdj]) : String(dft));
    try {
      const r = await api.post("/pos/checkout/", {
        items: cart.map((c) => ({
          item: c.item.id, qty: c.qty,
          sales_tax_rate: ov("st", c.item.st_rate || 0), further_tax_rate: ov("ft", c.item.ft_rate || 0),
          extra_tax_rate: ov("et", c.item.et_rate || 0), fed_rate: ov("fed", (c.item as any).fed_rate || 0),
          ...(adj.customLabel && adj.customRate !== "" ? { custom_tax_label: adj.customLabel, custom_tax_rate: adj.customRate } : {}),
        })), mode,
        ...(custId ? { customer: Number(custId) } : {}),
        ...(adj.plain ? { tax_mode: "plain" } : {}),
        amount: String(Number(tendered) >= totals.grand ? tendersTotal(tendered, totals.grand) : totals.grand.toFixed(2)),
      });
      setDone(r);
      setCart([]);
      setTendered("");
    } catch (e: any) {
      toast(e.message, "err");
      if ((e.message || "").includes("No open POS session")) setOpenModal(true);
    }
    setBusy(false);
  };
  const tendersTotal = (t: string, g: number) => Math.max(Number(t) || 0, g).toFixed(2);
  const change = Number(tendered) - totals.grand;

  if (!items) return <Spinner label="Loading catalog…" />;

  return (
    <div className="space-y-4">
      {/* session bar */}
      <div className="flex items-center justify-between flex-wrap gap-2 card px-4 py-2.5">
        <div className="text-[13px] text-[var(--muted)]">
          {session ? (
            <>Session <b className="text-[var(--text)]">#{session.id}</b> · opened {new Date(session.opened_at).toLocaleTimeString()} by {session.user_name} · drawer start <b className="text-[var(--text)]">{fmt.money(session.opening_cash)}</b> · expected <b className="text-[var(--ok)]">{fmt.money(session.expected_cash)}</b></>
          ) : <span className="text-[var(--warn)] font-semibold">No open POS session — open one to sell</span>}
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="ghost" size="sm" onClick={openOrders}><ListChecks size={14} /> Orders</Btn>
          {session ? (
            <Btn variant="outline" size="sm" onClick={() => { setCountedCash(String(session.expected_cash ?? "")); setCloseModal(true); }}><DoorClosed size={14} /> Close session</Btn>
          ) : (
            <Btn size="sm" onClick={() => setOpenModal(true)}><DoorOpen size={14} /> Open session</Btn>
          )}
        </div>
      </div>
      <div className="grid lg:grid-cols-[1fr_390px] gap-5 items-start">
      {/* products */}
      <div className="space-y-4">
        <div className="relative">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <Input ref={searchRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search item by name, code or scan barcode…" className="!pl-10 !py-3 !text-[15px]" />
        </div>
        {visible.length === 0 ? <Card><Empty title="No items found" sub="Add items from the Items page to sell here." /></Card> : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {visible.map((i) => {
              const inCart = cart.find((x) => x.item.id === i.id);
              return (
                <button key={i.id} onClick={() => add(i)}
                  className="card card-hover p-4 text-left relative group">
                  <div className="text-[30px] leading-none">{i.image_emoji || "📦"}</div>
                  <div className="mt-2.5 font-bold text-[13.5px] leading-tight line-clamp-2">{i.name}</div>
                  <div className="text-[11px] text-[var(--muted)] mt-0.5">{i.code} · {i.uom_name || "pc"}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-extrabold text-[var(--accent)]">{fmt.money(i.sale_price)}</span>
                    {i.is_stock ? (
                      <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${i.stock_qty > 0 ? "bg-[color-mix(in_srgb,var(--ok)_15%,transparent)] text-[var(--ok)]" : "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger)]"}`}>
                        {fmt.num(i.stock_qty)} in stock
                      </span>
                    ) : <span className="text-[10.5px] text-[var(--muted)]">service</span>}
                  </div>
                  {inCart ? <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full grad-primary text-white text-[12px] font-bold grid place-items-center shadow">{inCart.qty}</span> : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* cart */}
      <Card className="sticky top-[84px] !p-0 overflow-hidden">
        <div className="grad-primary text-white px-5 py-4 flex items-center gap-2.5">
          <ShoppingCart size={18} />
          <div className="font-extrabold">Current Sale</div>
          <Badge color="bg-white/20 text-white border-white/30 ml-auto">{cart.reduce((a, c) => a + c.qty, 0)} items</Badge>
        </div>

        <div className="max-h-[330px] overflow-y-auto px-4 py-2 divide-y divide-[var(--border)]">
          {cart.length === 0 ? <div className="py-10 text-center text-[var(--muted)] text-sm">Tap products to add to the sale 🛒</div> :
            cart.map((c) => {
              const l = line(c.item, c.qty);
              return (
                <div key={c.item.id} className="py-3 flex items-center gap-3">
                  <div className="text-xl">{c.item.image_emoji || "📦"}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-bold truncate">{c.item.name}</div>
                    <div className="text-[11px] text-[var(--muted)]">{fmt.money(c.item.sale_price)} {c.item.st_rate ? `+ ${c.item.st_rate}% ST` : ""}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button className="w-6 h-6 rounded-md bg-[var(--card-2)] hover:bg-[var(--border)] grid place-items-center" onClick={() => setQty(c.item.id, c.qty - 1)}><Minus size={12} /></button>
                    <span className="w-7 text-center text-[13px] font-bold">{c.qty}</span>
                    <button className="w-6 h-6 rounded-md bg-[var(--card-2)] hover:bg-[var(--border)] grid place-items-center" onClick={() => setQty(c.item.id, c.qty + 1)}><Plus size={12} /></button>
                  </div>
                  <div className="w-[76px] text-right text-[13px] font-extrabold">{fmt.money(l.gross)}</div>
                  <button className="text-[var(--muted)] hover:text-[var(--danger)]" onClick={() => setQty(c.item.id, 0)}><Trash2 size={14} /></button>
                </div>
              );
            })}
        </div>

        <div className="border-t border-[var(--border)] p-4 space-y-2 text-sm bg-[var(--bg-soft)]">
          {/* customer + tax controls */}
          <div className="flex items-center gap-2">
            <User size={14} className="text-[var(--primary)]" />
            <div className="flex-1"><Combobox
              value={custId || null}
              onChange={(v) => setCustId(v == null ? "" : String(v))}
              options={[{ id: "", label: "Walk-in Customer", hint: "no account" }, ...(customers || []).map((c: any) => ({ id: c.id, label: c.name, hint: c.tax_id || undefined }))]}
              placeholder="Walk-in Customer" allowClear /></div>
            <button onClick={() => setAdj({ ...adj, open: !adj.open })}
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 py-2 rounded-[8px] border transition-colors ${adj.open || adj.plain || adj.customRate !== "" || adj.st !== "" || adj.ft !== "" || adj.et !== "" || adj.fed !== "" ? "border-[var(--primary)] text-[var(--primary)] bg-[var(--primary)]/10" : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--primary)]/50"}`}>
              <SlidersHorizontal size={13} /> Taxes
            </button>
          </div>
          {adj.open ? (
            <div className="rounded-[10px] border border-[var(--border)] bg-[var(--card)] p-2.5 space-y-2">
              <label className={`flex items-center gap-2 text-[12px] font-semibold cursor-pointer ${adj.plain ? "text-[var(--warn)]" : "text-[var(--muted)]"}`}>
                <input type="checkbox" checked={adj.plain} onChange={(e) => setAdj({ ...adj, plain: e.target.checked })} />
                Plain sale — no sales tax, not sent to FBR (tax-exempt service / unregistered)
              </label>
              {!adj.plain ? (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([["st", "ST %"], ["ft", "Further %"], ["et", "Extra %"], ["fed", "FED %"]] as const).map(([k, l]) => (
                      <Field key={k} label={l}><Input type="number" step="any" placeholder="auto" value={adj[k as keyof TaxAdj] as string} onChange={(e) => setAdj({ ...adj, [k]: e.target.value })} /></Field>
                    ))}
                  </div>
                  <div className="grid grid-cols-[1fr_88px] gap-1.5">
                    <Field label="Custom tax label"><Input placeholder="e.g. Municipal Service Tax" value={adj.customLabel} onChange={(e) => setAdj({ ...adj, customLabel: e.target.value })} /></Field>
                    <Field label="Rate %"><Input type="number" step="any" value={adj.customRate} onChange={(e) => setAdj({ ...adj, customRate: e.target.value })} /></Field>
                  </div>
                  <div className="flex justify-between">
                    <button className="text-[11px] font-bold text-[var(--muted)] hover:text-[var(--text)]" onClick={() => setAdj(blankAdj)}>Reset taxes</button>
                    <span className="text-[10.5px] text-[var(--muted)]">blank = item profile defaults · applies to every line</span>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-between"><span className="text-[var(--muted)]">Net</span><span className="font-semibold">{fmt.money(totals.net)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--muted)]">Sales/Further/Extra tax</span><span className="font-semibold">{fmt.money(totals.tax)}</span></div>
          {totals.custom > 0 ? <div className="flex justify-between"><span className="text-[var(--muted)]">{adj.customLabel || "Custom Tax"}</span><span className="font-semibold">{fmt.money(totals.custom)}</span></div> : null}
          {adj.plain && totals.net + totals.tax + totals.custom !== 0 ? <div className="text-[11px] font-bold text-[var(--warn)]">Taxes suppressed — plain invoice</div> : null}
          <div className="flex justify-between text-[19px] font-extrabold pt-1.5 border-t border-[var(--border)]"><span>Total</span><span className="text-grad">{fmt.money(totals.grand)}</span></div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <Field label="Payment mode">
              <Select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="cash">Cash</option><option value="card">Card</option>
                <option value="bank">Bank</option><option value="wallet">Mobile Wallet</option>
              </Select>
            </Field>
            <Field label="Tendered (cash)">
              <Input type="number" step="any" placeholder={fmt.num(totals.grand)} value={tendered} onChange={(e) => setTendered(e.target.value)} />
            </Field>
          </div>
          {Number(tendered) > 0 ? (
            <div className={`flex justify-between text-[13px] font-bold ${change < 0 ? "text-[var(--danger)]" : "text-[var(--ok)]"}`}>
              <span>{change < 0 ? "Short by" : "Change to return"}</span>
              <span>{fmt.money(Math.abs(change))}</span>
            </div>
          ) : null}
          <Btn className="w-full" size="lg" onClick={checkout} loading={busy} disabled={cart.length === 0 || (Number(tendered) > 0 && change < 0)}>
            <Banknote size={17} /> Complete Sale · {fmt.money(totals.grand)}
          </Btn>
        </div>
      </Card>

      {/* success modal */}
      <Modal open={!!done} onClose={() => setDone(null)} title={
        <span className="flex items-center gap-2"><CheckCircle2 size={20} className="text-[var(--ok)]" /> Sale completed!</span>
      }>
        {done ? (
          <div className="text-center space-y-4">
            <div>
              <div className="text-[13px] text-[var(--muted)]">Invoice</div>
              <div className="text-[22px] font-extrabold">{done.invoice.name}</div>
              <div className="text-[14px] font-bold text-[var(--primary)] mt-1">{fmt.money(done.invoice.grand_total)} · {done.invoice.status_display}</div>
            </div>
            {done.qr ? <>
              <img src={done.qr.qr_data_uri} className="w-44 h-44 mx-auto rounded-xl border border-[var(--border)] bg-white p-2.5" />
              <p className="text-[12px] text-[var(--muted)]">Customer can scan to verify this invoice online</p>
            </> : null}
            <div className="flex gap-2 justify-center">
              <Btn variant="outline" onClick={() => router.push(`/invoices/${done.invoice.id}`)}><Receipt size={15} /> View / Print</Btn>
              <Btn onClick={() => setDone(null)}>New Sale</Btn>
            </div>
          </div>
        ) : null}
      </Modal>
      {/* open session modal */}
      <Modal open={openModal} onClose={() => (session ? setOpenModal(false) : null)} title={<span className="flex items-center gap-2"><DoorOpen size={19} className="text-[var(--primary)]" /> Open POS session</span>}>
        <div className="space-y-4">
          <p className="text-[13px] text-[var(--muted)]">Count the cash in your drawer before selling. The till is tracked from this amount.</p>
          <Field label="Opening cash in drawer">
            <Input type="number" step="any" autoFocus value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />
          </Field>
          <Btn className="w-full" size="lg" onClick={openSession} loading={busy}><DoorOpen size={16} /> Start selling</Btn>
        </div>
      </Modal>

      {/* close session modal */}
      <Modal open={closeModal} onClose={() => setCloseModal(false)} title={<span className="flex items-center gap-2"><DoorClosed size={19} className="text-[var(--warn)]" /> Close session #{session?.id}</span>}>
        <div className="space-y-4">
          {session ? (
            <div className="rounded-[10px] bg-[var(--bg-soft)] border border-[var(--border)] p-3.5 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-[var(--muted)]">Opening cash</span><b>{fmt.money(session.opening_cash)}</b></div>
              <div className="flex justify-between"><span className="text-[var(--muted)]">Cash sales ({session.payments_by_mode?.cash ? "" : "0"})</span><b>{fmt.money(session.payments_by_mode?.cash || 0)}</b></div>
              <div className="flex justify-between border-t border-[var(--border)] pt-1.5 mt-1"><span className="text-[var(--muted)]">System cash expected</span><b className="text-[var(--ok)]">{fmt.money(session.expected_cash)}</b></div>
              <div className="flex justify-between text-[12px]"><span className="text-[var(--muted)]">Invoices · FBR not sent</span><span>{session.invoice_count} · {session.fbr_not_sent}</span></div>
            </div>
          ) : null}
          <Field label="Counted cash in drawer *" hint="We'll compute the variance against the system amount">
            <Input type="number" step="any" autoFocus value={countedCash} onChange={(e) => setCountedCash(e.target.value)} />
          </Field>
          <Field label="Closing note"><Input value={closingNote} onChange={(e) => setClosingNote(e.target.value)} placeholder="Optional — handover note" /></Field>
          <Btn className="w-full" size="lg" variant="ok" onClick={closeSession} loading={busy} disabled={countedCash === ""}><DoorClosed size={16} /> Close session</Btn>
        </div>
      </Modal>

      {/* closing summary modal */}
      <Modal open={!!summary} onClose={() => setSummary(null)} title={<span className="flex items-center gap-2"><CheckCircle2 size={19} className="text-[var(--ok)]" /> Session #{summary?.id} closed</span>} wide>
        {summary ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3"><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Invoices</div><div className="text-[20px] font-extrabold">{summary.invoice_count}</div></div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3"><div className="text-[11px] uppercase font-bold text-[var(--muted)]">Sales total</div><div className="text-[20px] font-extrabold text-grad">{fmt.money(summary.sales_total)}</div></div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3"><div className="text-[11px] uppercase font-bold text-[var(--muted)]">FBR pending</div><div className={`text-[20px] font-extrabold ${summary.fbr_not_sent ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{summary.fbr_not_sent}</div></div>
            </div>
            <div className="rounded-[10px] border border-[var(--border)] overflow-hidden">
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b border-[var(--border)]"><td className="px-4 py-2.5 text-[var(--muted)]">Opening cash</td><td className="px-4 py-2.5 text-right font-bold">{fmt.money(summary.opening_cash)}</td></tr>
                  {Object.entries(summary.payments_by_mode || {}).map(([m, v]: any) => (
                    <tr key={m} className="border-b border-[var(--border)]"><td className="px-4 py-2.5 text-[var(--muted)] capitalize">{m} sales</td><td className="px-4 py-2.5 text-right font-bold">{fmt.money(v)}</td></tr>
                  ))}
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-soft)]"><td className="px-4 py-2.5 font-bold">System cash expected</td><td className="px-4 py-2.5 text-right font-extrabold">{fmt.money(summary.expected_cash)}</td></tr>
                  <tr className="border-b border-[var(--border)]"><td className="px-4 py-2.5 text-[var(--muted)]">Counted cash</td><td className="px-4 py-2.5 text-right font-bold">{fmt.money(summary.counted_cash)}</td></tr>
                  <tr><td className="px-4 py-2.5 text-[var(--muted)]">Variance</td>
                    <td className={`px-4 py-2.5 text-right font-extrabold ${summary.variance === 0 ? "text-[var(--ok)]" : (summary.variance || 0) > 0 ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}>
                      {fmt.money(summary.variance || 0)}{(summary.variance || 0) !== 0 ? ((summary.variance || 0) > 0 ? " over" : " short") : " ✓"}
                    </td></tr>
                </tbody>
              </table>
            </div>
            {summary.closing_note ? <p className="text-[12.5px] text-[var(--muted)]">Note: {summary.closing_note}</p> : null}
            <Btn className="w-full" onClick={() => setSummary(null)}>Done — ready for next session</Btn>
          </div>
        ) : null}
      </Modal>

      {/* Orders history — FBR status, refresh, resend, correct & resend */}
      <Modal open={ordersOpen} onClose={() => setOrdersOpen(false)} title={<span className="flex items-center gap-2"><ListChecks size={19} className="text-[var(--primary)]" /> POS Orders & FBR status</span>} wide>
        <div className="flex justify-between items-center mb-3">
          <div className="text-[12px] text-[var(--muted)]">{orders.length} recent POS orders</div>
          <Btn variant="ghost" size="sm" onClick={loadOrders}><RefreshCw size={14} /> Refresh</Btn>
        </div>
        <div className="space-y-2 max-h-[58vh] overflow-auto pr-1">
          {orders.length === 0 ? <Empty title="No POS orders yet" sub="Checkout a sale to see it here." /> : orders.map((o: any) => (
            <div key={o.id} className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-soft)] px-3.5 py-2.5">
              <div className="flex items-center gap-3 flex-wrap">
                <div>
                  <div className="font-bold text-[13.5px]">{o.name || `Draft #${o.id}`}</div>
                  <div className="text-[11px] text-[var(--muted)]">{o.customer_name} · {fmt.date(o.posting_date)} · <b className="text-[var(--text)]">{fmt.money(o.grand_total)}</b></div>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  {o.fbr_invoice_number
                    ? <Badge color="text-[var(--ok)]">FBR #{o.fbr_invoice_number}</Badge>
                    : o.fbr_error ? <Badge color="text-[var(--danger)]">FBR fault</Badge> : <Badge>not sent</Badge>}
                  <Btn variant="ghost" size="sm" onClick={() => router.push(`/invoices/${o.id}`)} title="Open / print"><Receipt size={13} /></Btn>
                  <Btn variant="ghost" size="sm" onClick={() => { setCorrId(corrId === o.id ? null : o.id); setCorrNtn(o.buyer_ntn_cnic || ""); }} title="Correct FBR fields"><Pencil size={13} /></Btn>
                  {!o.fbr_invoice_number ? <Btn variant="outline" size="sm" onClick={() => resendOrder(o.id)} title="Resend to FBR"><Send size={13} /> Resend</Btn> : null}
                </div>
              </div>
              {corrId === o.id ? (
                <div className="flex items-end gap-2 mt-2.5 pt-2.5 border-t border-[var(--border)]">
                  <Field label="Buyer NTN / CNIC (FBR field)" className="flex-1">
                    <Input value={corrNtn} onChange={(e) => setCorrNtn(e.target.value)} placeholder="13-digit NTN/CNIC or 0000000000000" />
                  </Field>
                  <Btn size="sm" onClick={() => correctResend(o.id)}><Send size={13} /> Save & Resend</Btn>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Modal>
      </div>
    </div>
  );
}
