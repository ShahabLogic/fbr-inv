"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Btn, Field, Input, Modal, Switch } from "@/components/ui";
import type { Supplier } from "@/lib/types";

/** Reusable supplier create/edit modal — used by /suppliers and quick-add on /purchases/new. */
export function SupplierModal({ open, onClose, onSaved, editing }: {
  open: boolean; onClose: () => void; onSaved: (s: Supplier) => void; editing?: Supplier | null;
}) {
  const blank = { name: "", contact_person: "", phone: "", email: "", ntn: "", address: "", opening_balance: "0", is_active: true };
  const [form, setForm] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // reset whenever opened
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErr("");
      setForm(editing ? {
        name: editing.name, contact_person: editing.contact_person || "", phone: editing.phone || "",
        email: editing.email || "", ntn: editing.ntn || "", address: editing.address || "", is_active: editing.is_active,
      } : blank);
    }
  }

  const save = async () => {
    setBusy(true); setErr("");
    try {
      const s = editing
        ? await api.patch(`/suppliers/${editing.id}/`, form)
        : await api.post("/suppliers/", form);
      onSaved(s);
      onClose();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit Supplier" : "New Supplier"} wide>
      {err ? <div className="text-[12.5px] text-[var(--danger)] mb-3">{err}</div> : null}
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Supplier name *"><Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Contact person"><Input value={form.contact_person || ""} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></Field>
        <Field label="Phone"><Input value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="NTN / CNIC" hint="7 or 13 digits"><Input value={form.ntn || ""} onChange={(e) => setForm({ ...form, ntn: e.target.value })} /></Field>
        {!editing ? <Field label="Opening AP balance"><Input type="number" step="any" value={form.opening_balance || ""} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} /></Field> : null}
        <Field label="Address" className="md:col-span-2"><Input value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <div className="flex items-end pb-1"><Switch checked={!!form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Active" /></div>
      </div>
      <div className="flex justify-end gap-2 mt-6">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn onClick={save} loading={busy} disabled={!form.name}>{editing ? "Save changes" : "Create supplier"}</Btn>
      </div>
    </Modal>
  );
}
