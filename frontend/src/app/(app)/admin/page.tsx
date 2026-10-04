"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Building2, Check, ExternalLink, KeyRound, Plus, ShieldCheck, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import { api, fmt } from "@/lib/api";
import { useApp } from "@/components/AppContext";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, Spinner, Tabs } from "@/components/ui";

export default function AdminPage() {
  const { me, company, setCompany, refreshMe, toast } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState("Users");
  const [users, setUsers] = useState<any[] | null>(null);
  const [companies, setCompanies] = useState<any[] | null>(null);
  const [busy, setBusy] = useState("");
  const [newUser, setNewUser] = useState({ username: "", password: "", email: "" });
  const [newUserOpen, setNewUserOpen] = useState(false);
  const [resetFor, setResetFor] = useState<any>(null);
  const [resetPass, setResetPass] = useState("");
  const [memberFor, setMemberFor] = useState<any>(null);
  const [memberForm, setMemberForm] = useState({ username: "", role: "staff" });

  const isSuper = !!me?.user?.is_superuser;

  const load = async () => {
    try {
      const [u, c] = await Promise.all([api.get("/admin-panel/users/"), api.get("/admin-panel/companies/")]);
      setUsers(u.users || []); setCompanies(c.companies || []);
    } catch (e: any) { toast(e.message, "err"); setUsers([]); setCompanies([]); }
  };
  useEffect(() => { if (me && isSuper) load(); }, [me, isSuper]);

  if (me && !isSuper) {
    return <Card className="max-w-xl mx-auto mt-8"><Empty title="Hosting admin only" sub="You need a superuser account to manage all users & workspaces." /></Card>;
  }
  if (!users || !companies) return <Spinner label="Loading admin panel…" />;

  const createUser = async () => {
    setBusy("user");
    try { await api.post("/admin-panel/users/", newUser); toast(`User "${newUser.username}" created`); setNewUserOpen(false); setNewUser({ username: "", password: "", email: "" }); await load(); }
    catch (e: any) { toast(e.message, "err"); }
    setBusy("");
  };
  const toggleActive = async (u: any) => {
    try { await api.patch(`/admin-panel/users/${u.id}/`, { is_active: !u.is_active }); toast(`${u.username} ${u.is_active ? "disabled" : "enabled"}`); await load(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const doReset = async () => {
    try { await api.patch(`/admin-panel/users/${resetFor.id}/`, { password: resetPass }); toast(`Password for ${resetFor.username} changed`); setResetFor(null); setResetPass(""); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const deleteUser = async (u: any) => {
    if (!confirm(`Delete user "${u.username}" across ALL workspaces?`)) return;
    try { await api.del(`/admin-panel/users/${u.id}/`); toast("User deleted"); await load(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const addMember = async () => {
    try { await api.post(`/admin-panel/companies/${memberFor.id}/members/`, memberForm); toast(`${memberForm.username} added to ${memberFor.name}`); setMemberFor(null); setMemberForm({ username: "", role: "staff" }); await load(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const removeMember = async (co: any, username: string) => {
    if (!confirm(`Remove ${username} from ${co.name}?`)) return;
    try { await api.del(`/admin-panel/companies/${co.id}/members/?username=${encodeURIComponent(username)}`); toast(`${username} removed from ${co.name}`); await load(); }
    catch (e: any) { toast(e.message, "err"); }
  };
  const openWorkspace = async (co: any) => {
    setCompany({ id: co.id, name: co.name, abbr: co.abbr, currency: "PKR", logo_text: co.abbr, role: "owner" } as any);
    await refreshMe().catch(() => {});
    toast(`Switched into workspace "${co.name}"`, "ok");
  };

  const totalRevenue = companies.reduce((a, c) => a + (c.counts?.revenue || 0), 0);
  const totalInvoices = companies.reduce((a, c) => a + (c.counts?.invoices || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight flex items-center gap-2"><ShieldCheck size={20} className="text-[var(--primary)]" /> Hosting Admin</h2>
          <p className="text-sm text-[var(--muted)]">Cross-tenant control — users, workspaces, memberships. Visible to superusers only.</p>
        </div>
        <Btn variant="outline" onClick={() => setNewUserOpen(true)}><UserPlus size={15} /> New User</Btn>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Users</div><div className="text-[26px] font-extrabold mt-1">{users.length}</div></Card>
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Workspaces</div><div className="text-[26px] font-extrabold mt-1">{companies.length}</div></Card>
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Invoices (all)</div><div className="text-[26px] font-extrabold mt-1">{totalInvoices}</div></Card>
        <Card><div className="text-[12px] uppercase font-bold text-[var(--muted)]">Revenue (all)</div><div className="text-[26px] font-extrabold mt-1 text-grad">{fmt.money(totalRevenue)}</div></Card>
      </div>

      <Tabs tabs={["Users", "Workspaces"]} active={tab} onChange={setTab} />

      {tab === "Users" ? (
        <Card className="!p-0 overflow-hidden">
          <table className="w-full tbl text-sm">
            <thead><tr><th>User</th><th>Active</th><th>Superuser</th><th>Workspaces</th><th>Last Login</th><th className="!text-right">Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><div className="font-bold">{u.username}</div><div className="text-[11px] text-[var(--muted)]">{u.email || "—"}</div></td>
                  <td>{u.is_active ? <Badge color="text-[var(--ok)]"><Check size={11} /> active</Badge> : <Badge color="text-[var(--danger)]"><Ban size={11} /> disabled</Badge>}</td>
                  <td>{u.is_superuser ? <Badge color="text-[var(--primary)]">★ super</Badge> : null}</td>
                  <td className="max-w-[280px]"><div className="flex flex-wrap gap-1">{(u.companies || []).map((c: any) => <Badge key={c.id}>{c.name}{c.role !== "staff" ? ` · ${c.role}` : ""}</Badge>)}{!(u.companies || []).length ? <span className="text-[var(--muted)] text-[12px]">no workspace</span> : null}</div></td>
                  <td className="text-[var(--muted)] text-[12px]">{u.last_login ? new Date(u.last_login).toLocaleDateString() : "never"}</td>
                  <td className="!text-right whitespace-nowrap space-x-1">
                    <Btn size="sm" variant="ghost" title="Set password" onClick={() => setResetFor(u)}><KeyRound size={13} /></Btn>
                    <Btn size="sm" variant="ghost" title={u.is_active ? "Disable" : "Enable"} onClick={() => toggleActive(u)}>{u.is_active ? <Ban size={13} /> : <Check size={13} />}</Btn>
                    <Btn size="sm" variant="ghost" className="!text-[var(--danger)]" title="Delete user" onClick={() => deleteUser(u)}><Trash2 size={13} /></Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="!p-0 overflow-hidden">
          <table className="w-full tbl text-sm">
            <thead><tr><th>Workspace</th><th>Members</th><th className="!text-right">Invoices</th><th className="!text-right">Revenue</th><th className="!text-right">Items/Customers/Suppliers</th><th>Mode</th><th className="!text-right">Actions</th></tr></thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id}>
                  <td><div className="font-bold">{c.name}</div><div className="text-[11px] text-[var(--muted)]">#{c.id} · {c.abbr} · created {fmt.date(c.created_at)}</div></td>
                  <td className="max-w-[240px]">
                    <div className="flex flex-wrap gap-1 items-center">
                      {(c.users || []).map((mu: any) => (
                        <span key={mu.username} className="inline-flex items-center gap-1"><Badge>{mu.username}{mu.role !== "staff" ? `·${mu.role}` : ""}</Badge>
                          <button className="text-[var(--muted)] hover:text-[var(--danger)]" title="Remove member" onClick={() => removeMember(c, mu.username)}><UserMinus size={11} /></button></span>
                      ))}
                      <Btn size="sm" variant="ghost" title="Add member" onClick={() => { setMemberFor(c); setMemberForm({ username: "", role: "staff" }); }}><UserPlus size={13} /></Btn>
                    </div>
                  </td>
                  <td className="!text-right font-bold">{c.counts?.invoices ?? 0}</td>
                  <td className="!text-right font-bold text-[var(--accent)]">{fmt.money(c.counts?.revenue || 0)}</td>
                  <td className="!text-right text-[12px] text-[var(--muted)]">{c.counts?.items ?? 0} / {c.counts?.customers ?? 0} / {c.counts?.suppliers ?? 0}</td>
                  <td>{c.plain_invoice_default ? <Badge>plain invoices</Badge> : <Badge color="text-[var(--accent)]">tax + FBR</Badge>}</td>
                  <td className="!text-right">
                    {company?.id === c.id ? <Badge color="text-[var(--ok)]"><Check size={11} /> current</Badge> : (
                      <Btn size="sm" variant="outline" onClick={() => openWorkspace(c)}><ExternalLink size={13} /> Open workspace</Btn>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* new user */}
      <Modal open={newUserOpen} onClose={() => setNewUserOpen(false)} title="Create user (any workspace)">
        <div className="space-y-4">
          <Field label="Username *"><Input autoFocus value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} /></Field>
          <Field label="Password *"><Input type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} /></Field>
          <p className="text-[12px] text-[var(--muted)]">After creation, assign the user to workspaces from the Workspaces tab or ask them to sign up their own company.</p>
          <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setNewUserOpen(false)}>Cancel</Btn><Btn onClick={createUser} loading={busy === "user"} disabled={!newUser.username || !newUser.password}><UserPlus size={14} /> Create</Btn></div>
        </div>
      </Modal>

      {/* reset password */}
      <Modal open={!!resetFor} onClose={() => setResetFor(null)} title={`Set password — ${resetFor?.username}`}>
        <div className="space-y-4">
          <Field label="New password"><Input type="password" autoFocus value={resetPass} onChange={(e) => setResetPass(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setResetFor(null)}>Cancel</Btn><Btn onClick={doReset} disabled={!resetPass}><KeyRound size={14} /> Save password</Btn></div>
        </div>
      </Modal>

      {/* add member */}
      <Modal open={!!memberFor} onClose={() => setMemberFor(null)} title={`Add member — ${memberFor?.name}`}>
        <div className="space-y-4">
          <Field label="User" hint="Existing users in this deployment">
            <Select value={memberForm.username} onChange={(e) => setMemberForm({ ...memberForm, username: e.target.value })}>
              <option value="">— Select user —</option>
              {(users || []).map((u) => <option key={u.id} value={u.username}>{u.username}</option>)}
            </Select>
          </Field>
          <Field label="Role">
            <Select value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}>
              <option value="staff">Staff / POS</option><option value="manager">Manager</option><option value="owner">Owner</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setMemberFor(null)}>Cancel</Btn><Btn onClick={addMember} disabled={!memberForm.username}><UserPlus size={14} /> Add to workspace</Btn></div>
        </div>
      </Modal>
    </div>
  );
}
