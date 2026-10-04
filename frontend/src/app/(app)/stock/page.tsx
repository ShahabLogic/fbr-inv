"use client";
import { useEffect, useState } from "react";
import { PackagePlus, Warehouse as WHIcon } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Banner, Btn, Card, Field, Input, Modal, Select, Spinner, Tabs } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Filters, FilterState, emptyFilters, filtersToParams, applyStockAlert } from "@/components/Filters";
import { Combobox } from "@/components/Combobox";
import type { Item, Warehouse } from "@/lib/types";

export default function StockPage() {
  const { company, toast } = useApp();
  const [tab, setTab] = useState("Levels");
  const [levels, setLevels] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [whOpen, setWhOpen] = useState(false);
  const [whForm, setWhForm] = useState({ name: "", abbr: "" });

  const createWarehouse = async () => {
    try {
      await api.post("/warehouses/", whForm);
      toast(`Warehouse “${whForm.name}” created`);
      setWhOpen(false);
      setWhForm({ name: "", abbr: "" });
      load();
    } catch (e: any) { toast(e.message, "err"); }
  };
  const [entry, setEntry] = useState<any>({ entry_type: "receive", posting_date: new Date().toISOString().slice(0, 10), remarks: "", rows: [] as any[] });
  const [busy, setBusy] = useState(false);
  const [whFilter, setWhFilter] = useState("");
  const [entryTypeFilter, setEntryTypeFilter] = useState("");
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  const [levelFilters, setLevelFilters] = useState<FilterState>({ ...emptyFilters });
  const [levelSearch, setLevelSearch] = useState("");

  const load = async () => {
    const w = await api.get("/warehouses/");
    setWarehouses(w);
    if (!whFilter && w[0]) setWhFilter(String(w[0].id));
    const eq = `${filtersToParams(filters)}${filtersToParams(filters) ? "&" : "?"}${entryTypeFilter ? `entry_type=${entryTypeFilter}&` : ""}`.replace(/[?&]$/, "");
    const [lv, en, it] = await Promise.all([
      api.get(`/stock-levels/?warehouse=${whFilter || w[0]?.id || ""}`),
      api.get(`/stock-entries/${eq}`), api.get("/items/?active=true"),
    ]);
    setLevels(lv.results || lv || []); setEntries(en.results || en || []); setItems((it.results || it || []).filter((i: Item) => i.is_stock));
  };
  useEffect(() => { if (company) load().catch(() => {}); }, [company, whFilter, entryTypeFilter, filters]);
  useEffect(() => { const h = () => load().catch(() => {}); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company, whFilter]);

  const addRow = () => setEntry({ ...entry, rows: [...entry.rows, { item: "", qty: 1, rate: 0, source: "", target: String(warehouses[0]?.id || "") }] });
  const setRow = (i: number, patch: any) => setEntry({ ...entry, rows: entry.rows.map((r: any, j: number) => j === i ? { ...r, ...patch } : r) });

  const save = async () => {
    const rows = entry.rows.filter((r: any) => r.item && r.qty > 0);
    if (!rows.length) return toast("Add at least one row", "err");
    setBusy(true);
    try {
      const created = await api.post("/stock-entries/", {
        entry_type: entry.entry_type, posting_date: entry.posting_date, remarks: entry.remarks,
        items: rows.map((r: any) => ({
          item: Number(r.item), qty: String(r.qty), rate: String(r.rate || 0),
          source_warehouse: r.source || null, target_warehouse: r.target || null,
        })),
      });
      await api.post(`/stock-entries/${created.id}/post_stock/`);
      toast("Stock posted — ledger updated @ moving average");
      setOpen(false);
      setEntry({ ...entry, rows: [] });
      load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusy(false);
  };

  const t = entry.entry_type;

  return (
    <div className="space-y-5">
      <Tabs tabs={["Levels", "Stock Entries", "Ledger Entries"]} active={tab} onChange={setTab} />

      {tab === "Levels" ? (
        <>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <WHIcon size={17} className="text-[var(--muted)]" />
              <Select className="!w-52" value={whFilter} onChange={(e) => setWhFilter(e.target.value)}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </div>
            <div className="flex gap-2">
              <Btn variant="outline" onClick={() => setWhOpen(true)}><WHIcon size={15} /> New Warehouse</Btn>
              <Btn onClick={() => { setEntry({ entry_type: "receive", posting_date: new Date().toISOString().slice(0, 10), remarks: "", rows: [] }); addRow(); setOpen(true); }}><PackagePlus size={16} /> New Stock Entry</Btn>
            </div>
          </div>
          {/* Stock-level filters */}
          <Filters value={levelFilters} onChange={setLevelFilters} showSearch showStock showStatus={false} />
          <DataTable cols={[
            { key: "item__name", label: "Item", render: (r) => <div><div className="font-bold">{r.item__name}</div><div className="text-[11px] text-[var(--muted)]">{r.item__code} · {r.warehouse__name}</div></div> },
            { key: "qty", label: <div className="text-right">On Hand</div>, render: (r) => <div className={`text-right font-extrabold text-[15px] ${r.qty <= 0 ? "text-[var(--danger)]" : r.qty <= 5 ? "text-rose-400" : r.qty <= 10 ? "text-[var(--warn)]" : "text-[var(--ok)]"}`}>{fmt.num(r.qty)}</div> },
            { key: "value", label: <div className="text-right">Stock Value</div>, render: (r) => <div className="text-right font-semibold">{fmt.money(r.value)}</div> },
            { key: "status", label: "Status", render: (r) => r.qty <= 0 ? <Badge color="text-[var(--danger)]">Out of stock</Badge> : r.qty <= 5 ? <Badge color="text-rose-400">Critical</Badge> : r.qty <= 10 ? <Badge color="text-[var(--warn)]">Low</Badge> : <Badge color="text-[var(--ok)]">OK</Badge> },
          ]} rows={applyStockAlert(levels.filter((l: any) => !levelFilters.search || l.item__name?.toLowerCase().includes(levelFilters.search.toLowerCase()) || l.item__code?.toLowerCase().includes(levelFilters.search.toLowerCase())).map((l: any, i: number) => ({ ...l, id: i })), levelFilters.stockAlert)} searchKeys={[]} />
        </>
      ) : null}

      {tab === "Stock Entries" ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Select className="!w-44" value={entryTypeFilter} onChange={(e) => setEntryTypeFilter(e.target.value)}>
              <option value="">Any type</option><option value="receive">Receive</option><option value="issue">Issue</option><option value="transfer">Transfer</option>
            </Select>
            <div className="flex-1"><Filters value={filters} onChange={setFilters} showSearch /></div>
          </div>
          <DataTable cols={[
            { key: "id", label: "Entry", render: (r) => <b>SE-{r.id}</b> },
            { key: "entry_type", label: "Type", render: (r) => {
              const colors: Record<string, string> = { receive: "text-[var(--ok)]", issue: "text-[var(--danger)]", transfer: "text-[var(--accent)]" };
              return <Badge color={colors[r.entry_type]}>{r.entry_type}</Badge>;
            } },
          { key: "posting_date", label: "Date", render: (r) => fmt.date(r.posting_date) },
          { key: "remarks", label: "Remarks", render: (r) => <span className="text-[var(--muted)]">{r.remarks || "—"}</span> },
          { key: "lines", label: <div className="text-right">Lines</div>, render: (r) => <div className="text-right">{r.lines}</div> },
        ]} rows={entries} searchKeys={["remarks", "entry_type"]} />
        </div>
      ) : null}

      {tab === "Ledger Entries" ? <SLETable /> : null}

      {/* new entry modal */}
      <Modal open={open} onClose={() => setOpen(false)} title="New Stock Entry" wide>
        <div className="grid md:grid-cols-3 gap-4 mb-4">
          <Field label="Type">
            <Select value={entry.entry_type} onChange={(e) => setEntry({ ...entry, entry_type: e.target.value })}>
              <option value="receive">Receive (purchase/adjustment +)</option>
              <option value="issue">Issue (adjustment −)</option>
              <option value="transfer">Transfer between warehouses</option>
            </Select>
          </Field>
          <Field label="Posting date"><Input type="date" value={entry.posting_date} onChange={(e) => setEntry({ ...entry, posting_date: e.target.value })} /></Field>
          <Field label="Remarks"><Input value={entry.remarks} onChange={(e) => setEntry({ ...entry, remarks: e.target.value })} /></Field>
        </div>
        {t === "receive" ? <Banner kind="info">Posts: <b>Dr Stock In Hand / Cr Accounts Payable</b>, updates moving-average cost.</Banner> : null}
        {t === "issue" ? <Banner kind="warn">Posts: <b>Dr COGS / Cr Stock In Hand</b> at moving-average rate.</Banner> : null}
        {t === "transfer" ? <Banner kind="info">Moves stock between warehouses — no financial posting.</Banner> : null}
        <Btn variant="outline" size="sm" onClick={addRow}>+ Add row</Btn>
        <div className="mt-3 space-y-2">
          {entry.rows.map((r: any, i: number) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-4">
                <Select value={r.item} onChange={(e) => {
                  const it = items.find((x) => x.id === Number(e.target.value));
                  setRow(i, { item: e.target.value, rate: it ? Number(it.cost_price) : r.rate });
                }}>
                  <option value="">— Item —</option>
                  {items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </div>
              <div className="col-span-2"><Input type="number" step="any" placeholder="Qty" value={r.qty} onChange={(e) => setRow(i, { qty: Number(e.target.value) })} /></div>
              <div className="col-span-2"><Input type="number" step="any" placeholder="Rate" value={r.rate} onChange={(e) => setRow(i, { rate: Number(e.target.value) })} disabled={t === "issue"} /></div>
              <div className="col-span-2">
                {(t === "issue" || t === "transfer") ? (
                  <Select value={r.source} onChange={(e) => setRow(i, { source: e.target.value })}>
                    <option value="">From…</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </Select>
                ) : <div className="text-[11px] text-[var(--muted)] text-center">rate used ↑</div>}
              </div>
              <div className="col-span-2">
                {(t === "receive" || t === "transfer") ? (
                  <Select value={r.target} onChange={(e) => setRow(i, { target: e.target.value })}>
                    <option value="">To…</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </Select>
                ) : <div className="text-[11px] text-[var(--muted)] text-center">AP auto</div>}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
          <Btn onClick={save} loading={busy}>Post entry</Btn>
        </div>
      </Modal>

      <Modal open={whOpen} onClose={() => setWhOpen(false)} title="New Warehouse">
        <div className="space-y-4">
          <Field label="Warehouse name *"><Input value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="e.g. Branch – Johar Town" /></Field>
          <Field label="Abbreviation"><Input value={whForm.abbr} onChange={(e) => setWhForm({ ...whForm, abbr: e.target.value })} placeholder="JT" /></Field>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setWhOpen(false)}>Cancel</Btn>
            <Btn onClick={createWarehouse} disabled={!whForm.name}>Create</Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function SLETable() {
  const { company } = useApp();
  const [rows, setRows] = useState<any[] | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [itemId, setItemId] = useState("");
  const [whId, setWhId] = useState("");
  const [voucher, setVoucher] = useState("");
  const [filters, setFilters] = useState<FilterState>({ ...emptyFilters });
  useEffect(() => {
    if (!company) return;
    api.get("/items/").then((d) => setItems(d.results || d || [])).catch(() => {});
    api.get("/warehouses/").then((d) => setWarehouses(d.results || d || [])).catch(() => {});
  }, [company]);
  const q = `${filtersToParams(filters)}${filtersToParams(filters) ? "&" : "?"}${itemId ? `item=${itemId}&` : ""}${whId ? `warehouse=${whId}&` : ""}${voucher ? `voucher_type=${voucher}` : ""}`.replace(/[?&]$/, "");
  const load = () => api.get(`/stock-ledger/${q}`).then((d) => setRows(d.results || d || [])).catch(() => setRows([]));
  useEffect(() => { if (company) { setRows(null); load(); } }, [company, q]);
  useEffect(() => { const h = () => load(); window.addEventListener("company-changed", h); return () => window.removeEventListener("company-changed", h); }, [company]);
  if (!rows) return <Spinner />;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-64"><Combobox value={itemId || null} onChange={(v) => setItemId(v == null ? "" : String(v))}
          options={(items || []).map((i) => ({ id: i.id, label: i.name, hint: i.code }))} placeholder="Any item…" allowClear /></div>
        <Select className="!w-44" value={whId} onChange={(e) => setWhId(e.target.value)}>
          <option value="">Any warehouse</option>{(warehouses || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </Select>
        <Select className="!w-44" value={voucher} onChange={(e) => setVoucher(e.target.value)}>
          <option value="">Any voucher</option><option value="StockEntry">Stock Entry</option><option value="Invoice">Invoice</option><option value="Purchase">Purchase</option><option value="POS">POS</option>
        </Select>
      </div>
      <Filters value={filters} onChange={setFilters} showSearch={false} />
      <DataTable cols={[
      { key: "date", label: "Date", render: (r: any) => <span className="text-[var(--muted)]">{r.date}</span> },
      { key: "item_name", label: "Item", render: (r: any) => <div><div className="font-bold">{r.item_name}</div><div className="text-[11px] text-[var(--muted)]">{r.item_code} · {r.warehouse}</div></div> },
      { key: "voucher_type", label: "Voucher", render: (r: any) => <Badge className="capitalize">{String(r.voucher_type).replace(/_/g, " ")} #{r.voucher_id}</Badge> },
      { key: "qty_change", label: <div className="text-right">Qty Δ</div>, render: (r: any) => <div className={`text-right font-bold ${r.qty_change > 0 ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}>{r.qty_change > 0 ? "+" : ""}{fmt.num(r.qty_change)}</div> },
      { key: "qty_after", label: <div className="text-right">Balance</div>, render: (r: any) => <div className="text-right font-semibold">{fmt.num(r.qty_after)}</div> },
      { key: "valuation_rate", label: <div className="text-right">Avg. Rate</div>, render: (r: any) => <div className="text-right text-[var(--muted)]">{fmt.num(r.valuation_rate)}</div> },
    ]} rows={rows} searchKeys={["item_name", "item_code", "voucher_type"]} />
    </div>
  );
}
