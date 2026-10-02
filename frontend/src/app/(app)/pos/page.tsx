"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CheckCircle2, Minus, Plus, Receipt, Search, ShoppingCart, Trash2 } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, Spinner } from "@/components/ui";
import type { Item } from "@/lib/types";

type Cart = { item: Item; qty: number }[];

function line(item: Item, qty: number) {
  const net = qty * Number(item.sale_price);
  const base = item.basis === "retail_price" ? qty * Number(item.retail_price || item.sale_price)
    : item.basis === "fixed_notified" ? Number(item.retail_price || net) : net;
  const st = base * (item.st_rate || 0) / 100;
  const ft = base * (item.ft_rate || 0) / 100;
  const et = base * (item.et_rate || 0) / 100;
  return { net, base, tax: st + ft + et, gross: base + st + ft + et };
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
  const searchRef = useRef<HTMLInputElement>(null);

  const load = () => api.get("/items/?active=true").then(setItems).catch(() => setItems([]));
  useEffect(() => { if (company) { setItems(null); load(); } }, [company]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);

  const visible = useMemo(() => (items || []).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()) || i.code.toLowerCase().includes(q.toLowerCase()) || (i.barcode || "").includes(q)), [items, q]);

  const totals = useMemo(() => cart.reduce((a, c) => { const l = line(c.item, c.qty); return { net: a.net + l.net, tax: a.tax + l.tax, grand: a.grand + l.gross }; }, { net: 0, tax: 0, grand: 0 }), [cart]);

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
    try {
      const r = await api.post("/pos/checkout/", {
        items: cart.map((c) => ({ item: c.item.id, qty: c.qty })), mode,
        amount: String(Number(tendered) >= totals.grand ? tendersTotal(tendered, totals.grand) : totals.grand.toFixed(2)),
      });
      setDone(r);
      setCart([]);
      setTendered("");
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };
  const tendersTotal = (t: string, g: number) => Math.max(Number(t) || 0, g).toFixed(2);
  const change = Number(tendered) - totals.grand;

  if (!items) return <Spinner label="Loading catalog…" />;

  return (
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
          <div className="flex justify-between"><span className="text-[var(--muted)]">Net</span><span className="font-semibold">{fmt.money(totals.net)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--muted)]">Sales/Further/Extra tax</span><span className="font-semibold">{fmt.money(totals.tax)}</span></div>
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
    </div>
  );
}
