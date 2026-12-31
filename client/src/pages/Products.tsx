import {
  useState,
  useEffect,
  useRef
} from "react";
import Sheet from "../components/Sheet";
import Dropdown from "../components/Dropdown";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import Header from "../components/Header";
import ProductFilterSheet from "../components/ProductFilterSheet";
import {
  ProductsSkeleton
} from "../components/skeletons";
import {
  fetchAllCategories,
  type Category
} from "../lib/categories";
import {
  fetchProductsPage,
  countActiveFilters,
  type Product,
  type ProductFilters
} from "../lib/products";
import {
  fetchTheme
} from "../lib/theme";
import type { Me } from "../types";
import { formatINR, currencySymbol } from "../lib/format";

const EMPTY_PRODUCT_FORM = { name: "", description: "", price: "", categoryId: "", stock: "" };
const MAX_PRODUCT_IMAGE_BYTES = 50 * 1024 * 1024;
export default function Products({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_products");
  const [products, setProducts] = useState<Product[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState("$");
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [currency, setCurrency] = useState("INR");
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ProductFilters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const activeFilters = countActiveFilters(filters);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_PRODUCT_FORM);
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImage, setExistingImage] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  const imageObjectUrlRef = useRef<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const loadingRef = useRef(false);
  const requestSeq = useRef(0);

  const load = async (reset = false) => {
    if (!reset && loadingRef.current) return;
    const seq = ++requestSeq.current;
    loadingRef.current = true;
    setLoading(true);
    const c = reset ? null : cursor;
    try {
      const data = await fetchProductsPage(localStorage.getItem("token"), { cursor: c, limit: 10, search, filters });
      if (seq !== requestSeq.current) return;
      setProducts(prev => reset ? data.items : [...prev, ...data.items]);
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
  useEffect(() => { setProducts([]); setCursor(null); load(true); }, [search, filters]);
  useEffect(() => {
    let cancelled = false;
    setCategoriesLoading(true);
    fetchAllCategories(localStorage.getItem("token")).then(list => { if (!cancelled) setCategories(list); }).catch(() => {}).finally(() => { if (!cancelled) setCategoriesLoading(false); });
    fetchTheme().then(t => { if (!cancelled) setCurrency(t.currency || "INR"); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  useEffect(() => () => {
    if (imageObjectUrlRef.current) URL.revokeObjectURL(imageObjectUrlRef.current);
  }, []);
  const refresh = () => { setProducts([]); setCursor(null); load(true); };

  const revokePreview = () => {
    if (imageObjectUrlRef.current) {
      URL.revokeObjectURL(imageObjectUrlRef.current);
      imageObjectUrlRef.current = null;
    }
  };
  const resetImageState = () => {
    revokePreview();
    if (imageInputRef.current) imageInputRef.current.value = "";
    setImageFile(null);
    setImagePreview(null);
    setExistingImage(null);
    setImageError("");
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_PRODUCT_FORM);
    setFormError("");
    resetImageState();
    setShowForm(true);
  };
  const openEdit = (product: Product) => {
    setEditingId(product.id);
    setForm({ name: product.name, description: product.description || "", price: String(product.price ?? ""), categoryId: product.categoryId != null ? String(product.categoryId) : "", stock: product.stock != null ? String(product.stock) : "" });
    setFormError("");
    resetImageState();
    setExistingImage(product.imageUrl);
    setImagePreview(product.imageUrl);
    setShowForm(true);
  };
  const closeForm = () => {
    if (formLoading) return;
    resetImageState();
    setShowForm(false);
    setFormError("");
  };
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    revokePreview();
    setImageError("");
    if (!file) {
      setImageFile(null);
      setImagePreview(existingImage);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setImageFile(null);
      setImagePreview(existingImage);
      setImageError("Please upload a valid image file.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setImageFile(null);
      setImagePreview(existingImage);
      setImageError("Image must be 50 MB or smaller.");
      e.target.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    imageObjectUrlRef.current = url;
    setImageFile(file);
    setImagePreview(url);
  };

  const submitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formLoading || imageError) return;
    if (!form.categoryId) {
      setFormError("Please select a category.");
      return;
    }
    setFormError("");
    setFormLoading(true);
    try {
      const body = new FormData();
      body.append("name", form.name);
      body.append("description", form.description);
      body.append("price", form.price);
      body.append("categoryId", form.categoryId);
      body.append("stock", form.stock);
      if (imageFile) body.append("image", imageFile);
      const r = await fetch(editingId ? `/api/products/${editingId}` : "/api/products", {
        method: editingId ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        body,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFormError(d.error || "Something went wrong. Please try again.");
        return;
      }
      resetImageState();
      setShowForm(false);
      setForm(EMPTY_PRODUCT_FORM);
      setFormError("");
      refresh();
    } catch (err: any) {
      setFormError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Something went wrong. Please try again.");
    } finally {
      setFormLoading(false);
    }
  };

  const openDelete = (product: Product) => {
    setDeleteTarget(product);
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
      const r = await fetch(`/api/products/${deleteTarget.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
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
      <h1 className="text-2xl font-bold mb-4 text-center">Inventory</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-2" placeholder="Search inventory..." value={search} onChange={e=>setSearch(e.target.value)} />
      <button type="button" onClick={() => setFilterOpen(true)} className="mb-3 flex w-full items-center justify-center gap-2 rounded border border-border bg-card p-2 text-sm font-semibold hover:border-primary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
        Filter
        {activeFilters > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{activeFilters}</span>}
      </button>
      {canManage && <button type="button" onClick={openCreate} className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold mb-4">+ Create Product</button>}
      {loading && products.length === 0 ? (
        <ProductsSkeleton label="Loading products" />
      ) : (
        <>
          {!loading && products.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">{activeFilters > 0 ? "No products match these filters." : "No products found."}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {products.map(product => (
              <div key={product.id} className="bg-card border border-border rounded-lg overflow-hidden flex flex-col">
                <div className="relative flex flex-row items-center gap-3 p-2">
                  <div className="h-16 w-16 shrink-0 bg-muted overflow-hidden rounded">
                    {product.imageUrl ? (
                      <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center text-muted-foreground">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold truncate text-sm">{product.name}</span>
                      <span className="font-bold text-primary whitespace-nowrap text-sm">{formatINR(product.price, currency)}</span>
                    </div>
                    {product.categoryName && <span className="w-fit rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{product.categoryName}</span>}
                    <span className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-medium ${product.stock === null ? "bg-blue-500/20 text-blue-400" : product.stock > 0 ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>{product.stock === null ? "Unlimited" : product.stock > 0 ? `Stock: ${product.stock}` : "Out of stock"}</span>
                    <p className="text-xs text-muted-foreground break-words line-clamp-2" title={product.description || undefined}>{product.description || "No description"}</p>
                  </div>
                </div>
                {canManage && (
                  <div className="flex justify-end gap-1.5 border-t border-border bg-muted/40 px-2 py-1.5">
                    <button type="button" onClick={() => openEdit(product)} aria-label={`Edit ${product.name} product`} className="text-xs border border-border rounded px-2 py-1 bg-card text-muted-foreground hover:text-foreground hover:border-primary">Edit</button>
                    <button type="button" onClick={() => openDelete(product)} aria-label={`Delete ${product.name} product`} className="text-xs border border-border rounded px-2 py-1 bg-card text-red-400 hover:border-red-400 hover:text-red-300">Delete</button>
                  </div>
                )}
              </div>
            ))}
            {loading && products.length > 0 && <ProductsSkeleton inline />}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={showForm} onClose={closeForm} title={editingId ? "Edit Product" : "Create Product"}>
        <form onSubmit={submitProduct} className="space-y-3">
          <div>
            <label htmlFor="product-name" className="block text-xs text-muted-foreground mb-1">Product Name</label>
            <input id="product-name" className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="e.g. Masala Chai" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} maxLength={120} required disabled={formLoading} />
          </div>
          <div>
            <label htmlFor="product-price" className="block text-xs text-muted-foreground mb-1">Price ({currency})</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{currencySymbol}</span>
              <input id="product-price" type="number" inputMode="decimal" step="0.01" min="0" max="99999999.99" className="w-full border border-border rounded p-2 pl-7 bg-background disabled:opacity-60" placeholder="0.00" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} required disabled={formLoading} />
            </div>
          </div>
          <div>
            <label htmlFor="product-stock" className="block text-xs text-muted-foreground mb-1">Stock (empty or 0 = out of stock)</label>
            <input id="product-stock" type="number" min="0" step="1" className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="0" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})} disabled={formLoading} />
          </div>
          <div>
            <label htmlFor="product-description" className="block text-xs text-muted-foreground mb-1">Description</label>
            <textarea id="product-description" rows={3} className="w-full border border-border rounded p-2 bg-background resize-none disabled:opacity-60" placeholder="Optional description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} maxLength={1000} disabled={formLoading} />
            <p className="text-[11px] text-muted-foreground text-right mt-0.5">{form.description.length}/1000</p>
          </div>
          <div>
            <label htmlFor="product-category" className="block text-xs text-muted-foreground mb-1">Category <span className="text-red-400">*</span></label>
            <Dropdown
              id="product-category"
              value={form.categoryId}
              onChange={categoryId => setForm({ ...form, categoryId })}
              disabled={formLoading}
              searchable
              searchPlaceholder="Search categories..."
              placeholder={categoriesLoading ? "Loading categories..." : categories.length ? "Select category" : "No categories yet"}
              options={categories.map(c => ({ value: String(c.id), label: c.name }))}
            />
          </div>
          <div>
            <label htmlFor="product-image" className="block text-xs text-muted-foreground mb-1">Product Image</label>
            <div className="flex items-center gap-3">
              <div className="relative h-20 w-20 shrink-0 rounded-lg overflow-hidden bg-muted border border-border flex items-center justify-center">
                {imagePreview ? (
                  <img src={imagePreview} alt="Product preview" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[10px] text-muted-foreground text-center px-1">No image</span>
                )}
                {formLoading && imageFile && (
                  <span className="absolute inset-0 flex items-center justify-center bg-background/70" role="status" aria-label="Uploading product image">
                    <span className="h-7 w-7 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <input ref={imageInputRef} id="product-image" type="file" accept="image/*" onChange={handleImageChange} disabled={formLoading} className="block w-full text-xs text-muted-foreground file:mr-2 file:rounded file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-foreground hover:file:bg-primary hover:file:text-primary-foreground disabled:opacity-60" />
                <p className="text-[11px] text-muted-foreground mt-1 break-words">
                  {imageFile ? `${imageFile.name} — will be cropped to 1:1 and saved as WebP.` : editingId && existingImage ? "Current image. Choose a new file to replace it." : "Up to 50 MB. Auto-cropped to 1:1 and saved as WebP."}
                </p>
              </div>
            </div>
            {imageError && <p className="text-xs text-red-400 mt-1" role="alert">{imageError}</p>}
          </div>
          {formError && <p className="text-sm text-red-400" role="alert">{formError}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeForm} disabled={formLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={formLoading || !!imageError} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{formLoading ? "Saving..." : editingId ? "Save Changes" : "Create Product"}</button>
          </div>
        </form>
      </Sheet>
      <ProductFilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} onApply={setFilters} categories={categories} currency={currency} />
      <Sheet open={!!deleteTarget} onClose={closeDelete} title="Delete Product">
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm">Are you sure you want to delete <span className="font-semibold">{deleteTarget.name}</span>?</p>
            <p className="text-xs text-red-400">This action cannot be undone.</p>
            {deleteError && <p className="text-sm text-red-400" role="alert">{deleteError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={closeDelete} disabled={deleteLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
              <button type="button" onClick={confirmDelete} disabled={deleteLoading} className="flex-1 bg-red-600 hover:bg-red-500 text-white rounded p-2 font-semibold disabled:opacity-50">{deleteLoading ? "Deleting..." : "Delete Product"}</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}


