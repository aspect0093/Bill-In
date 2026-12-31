import {
  useState,
  useEffect,
  useRef
} from "react";
import Sheet from "../components/Sheet";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import Header from "../components/Header";
import {
  CategoriesSkeleton
} from "../components/skeletons";
import {
  fetchCategoriesPage,
  type Category
} from "../lib/categories";
import type { Me } from "../types";

const EMPTY_CATEGORY_FORM = { name: "" };


export default function Categories({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_products");
  const [categories, setCategories] = useState<Category[]>([]);
  const [cursor, setCursor] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_CATEGORY_FORM);
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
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
      const data = await fetchCategoriesPage(localStorage.getItem("token"), { cursor: c, limit: 10, search });
      if (seq !== requestSeq.current) return;
      setCategories(prev => reset ? data.items : [...prev, ...data.items]);
      setCursor(data.nextCursor);
    } catch {
      // ignore; loading clears in finally
    } finally {
      if (seq === requestSeq.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => { setCategories([]); setCursor(0); load(true); }, [search]);
  const refresh = () => { setCategories([]); setCursor(0); load(true); };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_CATEGORY_FORM);
    setFormError("");
    setShowForm(true);
  };
  const openEdit = (category: Category) => {
    setEditingId(category.id);
    setForm({ name: category.name });
    setFormError("");
    setShowForm(true);
  };
  const closeForm = () => {
    if (formLoading) return;
    setShowForm(false);
    setFormError("");
  };
  const submitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLoading) return;
    setFormError("");
    setFormLoading(true);
    try {
      const r = await fetch(editingId ? `/api/categories/${editingId}` : "/api/categories", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ name: form.name }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFormError(d.error || "Something went wrong. Please try again.");
        return;
      }
      setShowForm(false);
      setForm(EMPTY_CATEGORY_FORM);
      refresh();
    } catch (err: any) {
      setFormError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setFormLoading(false);
    }
  };

  const openDelete = (category: Category) => {
    setDeleteTarget(category);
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
      const r = await fetch(`/api/categories/${deleteTarget.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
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

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Categories</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-3" placeholder="Search categories..." value={search} onChange={e=>setSearch(e.target.value)} />
      {canManage && <button type="button" onClick={openCreate} className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold mb-4">+ Create Category</button>}
      {loading && categories.length === 0 ? (
        <CategoriesSkeleton label="Loading categories" />
      ) : (
        <>
          {!loading && categories.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-8 space-y-1">
              <p className="font-medium text-foreground">{search ? "No matching categories" : "No categories yet"}</p>
              <p>{search ? "Try a different search term." : "Create your first category to start organizing products."}</p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map(category => (
              <div key={category.id} className="bg-card border border-border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{category.name}</span>
                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => openEdit(category)} aria-label={`Edit ${category.name} category`} className="text-xs border border-border rounded px-2 py-0.5 text-muted-foreground hover:text-foreground hover:border-primary">Edit</button>
                      <button type="button" onClick={() => openDelete(category)} aria-label={`Delete ${category.name} category`} className="text-xs border border-border rounded px-2 py-0.5 text-red-400 hover:border-red-400 hover:text-red-300">Delete</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && categories.length > 0 && <CategoriesSkeleton inline />}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={showForm} onClose={closeForm} title={editingId ? "Edit Category" : "Create Category"}>
        <form onSubmit={submitCategory} className="space-y-3">
          <div>
            <label htmlFor="category-name" className="block text-xs text-muted-foreground mb-1">Category Name</label>
            <input id="category-name" className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="e.g. Beverages" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} maxLength={60} required disabled={formLoading} />
          </div>
          {formError && <p className="text-sm text-red-400" role="alert">{formError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeForm} disabled={formLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={formLoading} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{formLoading ? "Saving..." : editingId ? "Save Changes" : "Create Category"}</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={!!deleteTarget} onClose={closeDelete} title="Delete Category">
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm">Are you sure you want to delete <span className="font-semibold">{deleteTarget.name}</span>?</p>
            <p className="text-xs text-red-400">This action cannot be undone.</p>
            {deleteError && <p className="text-sm text-red-400" role="alert">{deleteError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={closeDelete} disabled={deleteLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
              <button type="button" onClick={confirmDelete} disabled={deleteLoading} className="flex-1 bg-red-600 hover:bg-red-500 text-white rounded p-2 font-semibold disabled:opacity-50">{deleteLoading ? "Deleting..." : "Delete Category"}</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}


