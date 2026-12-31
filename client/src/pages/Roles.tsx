import {
  useState,
  useEffect,
  useRef
} from "react";
import Tag from "../components/Tag";
import Sheet from "../components/Sheet";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import Header from "../components/Header";
import {
  RolesSkeleton
} from "../components/skeletons";
import {
  fetchRolesPage,
  roleLabel,
  isDefaultRole,
  type Role,
  type PermissionOption
} from "../lib/roles";
import type { Me } from "../types";

const ROLE_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const EMPTY_ROLE_FORM = { name: "", color: "#ff4500", textColor: "#ffffff", permissions: [] as string[] };


export default function Roles({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_roles");
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissionOptions, setPermissionOptions] = useState<PermissionOption[]>([]);
  const [cursor, setCursor] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_ROLE_FORM);
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const loadingRef = useRef(false);
  const requestSeq = useRef(0);

  const load = async (reset = false) => {
    if (!reset && loadingRef.current) return;
    const seq = ++requestSeq.current;
    loadingRef.current = true;
    setLoading(true);
    const c = reset ? 0 : (cursor ?? 0);
    try {
      const data = await fetchRolesPage(localStorage.getItem("token"), { cursor: c, limit: 10, search });
      if (seq !== requestSeq.current) return;
      setRoles(prev => reset ? data.items : [...prev, ...data.items]);
      setCursor(data.nextCursor);
      if (data.permissions.length) setPermissionOptions(data.permissions);
    } catch {
      // ignore; loading clears in finally
    } finally {
      if (seq === requestSeq.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => { setRoles([]); setCursor(0); load(true); }, [search]);
  const refresh = () => { setRoles([]); setCursor(0); load(true); };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_ROLE_FORM);
    setFormError("");
    setShowForm(true);
  };
  const openEdit = (role: Role) => {
    setEditingId(role.id);
    setForm({ name: role.name, color: role.color, textColor: role.textColor, permissions: [...role.permissions] });
    setFormError("");
    setShowForm(true);
  };
  const closeForm = () => {
    if (formLoading) return;
    setShowForm(false);
    setFormError("");
  };
  const togglePermission = (key: string) => {
    setForm(prev => ({
      ...prev,
      permissions: prev.permissions.includes(key) ? prev.permissions.filter(p => p !== key) : [...prev.permissions, key],
    }));
  };
  const selectAllPermissions = () => setForm(prev => ({ ...prev, permissions: permissionOptions.map(p => p.key) }));
  const clearPermissions = () => setForm(prev => ({ ...prev, permissions: [] }));
  const submitRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLoading) return;
    setFormError("");
    setFormLoading(true);
    try {
      const r = await fetch(editingId ? `/api/roles/${editingId}` : "/api/roles", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ name: form.name, color: form.color, textColor: form.textColor, permissions: form.permissions }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFormError(d.error || "Something went wrong. Please try again.");
        return;
      }
      setShowForm(false);
      setForm(EMPTY_ROLE_FORM);
      refresh();
    } catch (err: any) {
      setFormError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setFormLoading(false);
    }
  };

  const openDelete = (role: Role) => {
    setDeleteTarget(role);
    setDeleteError("");
  };
  const closeDelete = () => {
    if (deleteLoading) return;
    setDeleteTarget(null);
    setDeleteError("");
  };
  const confirmDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    setDeleteError("");
    setDeleteLoading(true);
    try {
      const r = await fetch(`/api/roles/${deleteTarget.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setDeleteError(d.error || "Something went wrong. Please try again.");
        return;
      }
      setDeleteTarget(null);
      refresh();
    } catch (err: any) {
      setDeleteError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const permissionLabel = (key: string) => permissionOptions.find(p => p.key === key)?.label || roleLabel(key);
  const permissionShortLabel = (key: string) => {
    const option = permissionOptions.find(p => p.key === key);
    if (option?.shortLabel) return option.shortLabel;
    return (option?.label || roleLabel(key)).replace(/^Manage\s+/i, "");
  };
  const safeColor = (value: string, fallback: string) => ROLE_COLOR_RE.test(value) ? value : fallback;

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Roles</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-3" placeholder="Search roles..." value={search} onChange={e=>setSearch(e.target.value)} />
      {canManage && <button type="button" onClick={openCreate} className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold mb-4">+ Create Role</button>}
      {loading && roles.length === 0 ? (
        <RolesSkeleton label="Loading roles" />
      ) : (
        <>
          {!loading && roles.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">No roles found.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {roles.map(role => (
              <div key={role.id} className="bg-card border border-border rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Tag label={role.name} color={role.color} textColor={role.textColor} />
                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => openEdit(role)} aria-label={`Edit ${role.name} role`} className="text-xs border border-border rounded px-2 py-0.5 text-muted-foreground hover:text-foreground hover:border-primary">Edit</button>
                      <button
                        type="button"
                        onClick={() => openDelete(role)}
                        disabled={isDefaultRole(role.name)}
                        title={isDefaultRole(role.name) ? "Default roles cannot be deleted" : `Delete ${role.name} role`}
                        aria-label={`Delete ${role.name} role`}
                        className="text-xs border border-border rounded px-2 py-0.5 text-red-400 hover:border-red-400 hover:text-red-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-border disabled:hover:text-red-400"
                      >Delete</button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {role.permissions.length > 0 ? role.permissions.map(p => (
                    <span key={p} title={permissionLabel(p)} className="text-[11px] px-2 py-0.5 rounded-md bg-muted/80 border border-border/60 text-muted-foreground">{permissionShortLabel(p)}</span>
                  )) : <span className="text-xs text-muted-foreground">No permissions</span>}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full border border-border" style={{ background: safeColor(role.color, "#ff4500") }} /> {role.color}</span>
                  <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full border border-border" style={{ background: safeColor(role.textColor, "#ffffff") }} /> {role.textColor}</span>
                </div>
              </div>
            ))}
            {loading && roles.length > 0 && <RolesSkeleton inline />}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={showForm} onClose={closeForm} title={editingId ? "Edit Role" : "Create Role"}>
        <form onSubmit={submitRole} className="space-y-3">
          <div>
            <label htmlFor="role-name" className="block text-xs text-muted-foreground mb-1">Role Name</label>
            <input id="role-name" className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="e.g. Manager" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} maxLength={50} required disabled={formLoading} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="role-color" className="block text-xs text-muted-foreground mb-1">Background Color</label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Pick background color" value={safeColor(form.color, "#ff4500")} onChange={e=>setForm({...form,color:e.target.value})} disabled={formLoading} className="h-10 w-12 shrink-0 rounded border border-border bg-background p-1 cursor-pointer disabled:opacity-60" />
                <input id="role-color" className="w-full min-w-0 border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="#ff4500" value={form.color} onChange={e=>setForm({...form,color:e.target.value})} maxLength={7} required disabled={formLoading} />
              </div>
            </div>
            <div>
              <label htmlFor="role-text-color" className="block text-xs text-muted-foreground mb-1">Text Color</label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Pick text color" value={safeColor(form.textColor, "#ffffff")} onChange={e=>setForm({...form,textColor:e.target.value})} disabled={formLoading} className="h-10 w-12 shrink-0 rounded border border-border bg-background p-1 cursor-pointer disabled:opacity-60" />
                <input id="role-text-color" className="w-full min-w-0 border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="#ffffff" value={form.textColor} onChange={e=>setForm({...form,textColor:e.target.value})} maxLength={7} required disabled={formLoading} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Preview:</span>
            <Tag label={form.name.trim() || "Role"} color={safeColor(form.color, "#ff4500")} textColor={safeColor(form.textColor, "#ffffff")} />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs text-muted-foreground">
                Can manage <span className="opacity-70">({form.permissions.length}/{permissionOptions.length})</span>
              </span>
              {permissionOptions.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAllPermissions}
                    disabled={formLoading || form.permissions.length === permissionOptions.length}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >Select all</button>
                  <span className="text-muted-foreground/40">|</span>
                  <button
                    type="button"
                    onClick={clearPermissions}
                    disabled={formLoading || form.permissions.length === 0}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >Clear</button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {permissionOptions.map(p => {
                const active = form.permissions.includes(p.key);
                return (
                  <label
                    key={p.key}
                    title={p.label}
                    className={`flex items-center gap-2.5 text-sm rounded-lg border px-2.5 py-2 cursor-pointer transition-colors ${active ? "border-primary/70 bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"}`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => togglePermission(p.key)}
                      disabled={formLoading}
                      className="h-4 w-4 shrink-0 accent-primary cursor-pointer"
                    />
                    <span className="truncate">{p.shortLabel || p.label.replace(/^Manage\s+/i, "")}</span>
                  </label>
                );
              })}
            </div>
          </div>
          {formError && <p className="text-sm text-red-400" role="alert">{formError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeForm} disabled={formLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={formLoading} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{formLoading ? "Saving..." : editingId ? "Save Changes" : "Create Role"}</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={!!deleteTarget} onClose={closeDelete} title="Delete Role">
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm">Are you sure you want to delete this role?</p>
            <div className="flex items-center gap-2">
              <Tag label={deleteTarget.name} color={deleteTarget.color} textColor={deleteTarget.textColor} />
              <span className="text-xs text-muted-foreground">{deleteTarget.permissions.length} permission{deleteTarget.permissions.length === 1 ? "" : "s"}</span>
            </div>
            <p className="text-xs text-red-400">This action cannot be undone. Users assigned to this role must be moved to another role first.</p>
            {deleteError && <p className="text-sm text-red-400" role="alert">{deleteError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={closeDelete} disabled={deleteLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
              <button type="button" onClick={confirmDelete} disabled={deleteLoading} className="flex-1 bg-red-600 hover:bg-red-500 text-white rounded p-2 font-semibold disabled:opacity-50">{deleteLoading ? "Deleting..." : "Delete Role"}</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}


