import {
  useState,
  useEffect,
  useRef
} from "react";
import Tag from "../components/Tag";
import Sheet from "../components/Sheet";
import Dropdown from "../components/Dropdown";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import Header from "../components/Header";
import {
  UsersSkeleton
} from "../components/skeletons";
import {
  fetchAllRoles,
  roleLabel,
  type Role
} from "../lib/roles";
import type { Me } from "../types";
import UserAvatar from "../components/UserAvatar";

const EMPTY_USER_FORM = { name: "", email: "", phone: "+91 ", password: "", role: "staff" };


export default function Users({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_users");
  const [users, setUsers] = useState<any[]>([]);
  const [cursor, setCursor] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_USER_FORM);
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editUserId, setEditUserId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_USER_FORM);
  const [editError, setEditError] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [rolesList, setRolesList] = useState<Role[]>([]);
  const loadingRef = useRef(false);
  const requestSeq = useRef(0);
  const load = async (reset = false) => {
    if (!reset && loadingRef.current) return;
    const seq = ++requestSeq.current;
    loadingRef.current = true;
    setLoading(true);
    const c = reset ? 0 : (cursor ?? 0);
    try {
      const r = await fetch(`/api/users?limit=10&cursor=${c}&search=${encodeURIComponent(search)}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const data = await r.json().catch(() => ({}));
      if (seq !== requestSeq.current) return;
      if (r.ok && Array.isArray(data.items)) {
        setUsers(prev => reset ? data.items : [...prev, ...data.items]);
        setCursor(data.nextCursor ?? null);
      }
    } catch {
      // keep current view; skeleton clears in finally
    } finally {
      if (seq === requestSeq.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => { setUsers([]); setCursor(0); load(true); }, [search]);
  useEffect(() => {
    let cancelled = false;
    fetchAllRoles(localStorage.getItem("token")).then(list => { if (!cancelled) setRolesList(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const refresh = () => { setUsers([]); setCursor(0); load(true); };
  const openCreate = () => {
    setForm(EMPTY_USER_FORM);
    setFormError("");
    setShowCreate(true);
  };
  const closeCreate = () => {
    if (formLoading) return;
    setShowCreate(false);
    setFormError("");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLoading) return;
    setFormError("");
    setFormLoading(true);
    try {
      const r = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` }, body: JSON.stringify({ name: form.name, email: form.email, phone: form.phone, password: form.password, roleName: form.role }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFormError(d.error || "Something went wrong. Please try again.");
        return;
      }
      setForm(EMPTY_USER_FORM);
      setShowCreate(false);
      refresh();
    } catch (err: any) {
      setFormError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setFormLoading(false);
    }
  };
  const openEdit = (u: any) => {
    setEditUserId(u.id);
    setEditForm({ name: u.name || "", email: u.email || "", phone: u.phone || "", password: "", role: u.role || "staff" });
    setEditError("");
    setShowEdit(true);
  };
  const closeEdit = () => {
    if (editLoading) return;
    setShowEdit(false);
    setEditError("");
  };
  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editLoading || editUserId == null) return;
    setEditError("");
    setEditLoading(true);
    try {
      const body: any = { name: editForm.name, email: editForm.email, phone: editForm.phone, roleName: editForm.role };
      if (editForm.password) body.password = editForm.password;
      const r = await fetch(`/api/users/${editUserId}`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setEditError(d.error || "Something went wrong. Please try again.");
        return;
      }
      setShowEdit(false);
      setEditForm(EMPTY_USER_FORM);
      refresh();
    } catch (err: any) {
      setEditError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setEditLoading(false);
    }
  };
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError("");
    setDeleteLoading(true);
    try {
      const r = await fetch(`/api/users/${deleteTarget.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setDeleteError(d.error || "Failed to delete user.");
        return;
      }
      setDeleteTarget(null);
      refresh();
    } catch {
      setDeleteError("Unable to connect. Please check your connection and try again.");
    } finally {
      setDeleteLoading(false);
    }
  };
  const roleOptions = rolesList.map(r => ({ value: r.name, label: roleLabel(r.name) }));
  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Users</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-3" placeholder="Search users..." value={search} onChange={e=>setSearch(e.target.value)} />
      {canManage && <button type="button" onClick={openCreate} className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold mb-4">+ Create User</button>}
      {loading && users.length === 0 ? (
        <UsersSkeleton label="Loading users" />
      ) : (
        <>
          {!loading && users.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">No users found.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {users.map((u:any) => (
              <div key={u.id} className="bg-card border border-border rounded-lg p-3 flex items-start gap-3">
                <UserAvatar name={u.name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold truncate">{u.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Tag label={u.role} color={u.roleColor} textColor={u.roleTextColor} />
                      {canManage && (
                        <>
                          <button type="button" onClick={() => openEdit(u)} aria-label={`Edit ${u.name}`} className="text-xs border border-border rounded px-2 py-0.5 text-muted-foreground hover:text-foreground hover:border-primary">Edit</button>
                          <button type="button" onClick={() => { setDeleteError(""); setDeleteTarget(u); }} aria-label={`Delete ${u.name}`} className="text-xs border border-red-500/40 rounded px-2 py-0.5 text-red-400 hover:text-red-300 hover:border-red-400">Delete</button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                  <p className="text-xs text-muted-foreground">{u.phone}</p>
                </div>
              </div>
            ))}
            {loading && users.length > 0 && <UsersSkeleton inline />}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={showCreate} onClose={closeCreate} title="Create User">
        <form onSubmit={submit} className="space-y-2">
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} maxLength={100} required disabled={formLoading} />
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Email" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} maxLength={254} required disabled={formLoading} />
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="+91 9876543210" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} maxLength={14} required disabled={formLoading} />
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Password" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} maxLength={72} required disabled={formLoading} />
          <div>
            <label htmlFor="user-role" className="block text-xs text-muted-foreground mb-1">Role</label>
            <Dropdown
              id="user-role"
              value={form.role}
              onChange={role => setForm({ ...form, role })}
              disabled={formLoading}
              searchable
              searchPlaceholder="Search roles..."
              placeholder={rolesList.length ? "Select role" : "Loading roles..."}
              options={roleOptions}
            />
          </div>
          {formError && <p className="text-sm text-red-400" role="alert">{formError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeCreate} disabled={formLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={formLoading} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{formLoading ? "Creating..." : "Create User"}</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={showEdit} onClose={closeEdit} title="Edit User">
        <form onSubmit={submitEdit} className="space-y-3">
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Name" value={editForm.name} onChange={e=>setEditForm({...editForm,name:e.target.value})} maxLength={100} required disabled={editLoading} />
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Email" type="email" value={editForm.email} onChange={e=>setEditForm({...editForm,email:e.target.value})} maxLength={254} required disabled={editLoading} />
          <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="+91 9876543210" value={editForm.phone} onChange={e=>setEditForm({...editForm,phone:e.target.value})} maxLength={14} required disabled={editLoading} />
          <div>
            <label htmlFor="edit-password" className="block text-xs text-muted-foreground mb-1">New Password</label>
            <input id="edit-password" className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Enter a new password (optional)" type="password" autoComplete="new-password" value={editForm.password} onChange={e=>setEditForm({...editForm,password:e.target.value})} maxLength={72} disabled={editLoading} />
            <p className="text-xs text-muted-foreground mt-1">Leave blank to keep the current password. Existing passwords are never shown.</p>
          </div>
          <div>
            <label htmlFor="edit-role" className="block text-xs text-muted-foreground mb-1">Role</label>
            <Dropdown
              id="edit-role"
              value={editForm.role}
              onChange={role => setEditForm({ ...editForm, role })}
              disabled={editLoading}
              searchable
              searchPlaceholder="Search roles..."
              placeholder={rolesList.length ? "Select role" : "Loading roles..."}
              options={roleOptions}
            />
          </div>
          {editError && <p className="text-sm text-red-400" role="alert">{editError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeEdit} disabled={editLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={editLoading} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{editLoading ? "Saving..." : "Save Changes"}</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={!!deleteTarget} onClose={() => { if (!deleteLoading) { setDeleteTarget(null); setDeleteError(""); } }} title="Delete User">
        <div className="space-y-3">
          <p className="text-sm">Are you sure you want to delete {deleteTarget?.name}? This cannot be undone.</p>
          {deleteError && <p className="text-sm text-red-400" role="alert">{deleteError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => { if (!deleteLoading) { setDeleteTarget(null); setDeleteError(""); } }} disabled={deleteLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="button" onClick={confirmDelete} disabled={deleteLoading} className="flex-1 bg-red-500 text-white rounded p-2 font-semibold disabled:opacity-50">{deleteLoading ? "Deleting..." : "Delete"}</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

