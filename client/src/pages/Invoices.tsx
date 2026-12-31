import {
  useState,
  useEffect,
  useRef
} from "react";
import Sheet from "../components/Sheet";
import Dropdown from "../components/Dropdown";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import {
  InvoicePreview
} from "../components/InvoiceCanvas";
import Header from "../components/Header";
import {
  InvoicesSkeleton
} from "../components/skeletons";
import {
  fetchProductsPage,
  type Product
} from "../lib/products";
import {
  fetchTheme,
  getCachedTheme,
  type Theme
} from "../lib/theme";
import type { Me } from "../types";
import { currencySymbol } from "../lib/format";

export default function Invoices({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_bills");
  const [items, setItems] = useState<any[]>([]);
  const [cursor, setCursor] = useState<number | null>(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [lines, setLines] = useState<any[]>([{ productId: "", name: "", quantity: "", unitPrice: "", price: "", discount: "", auto: true }]);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState(() => getCachedTheme().countryCode || "+91");
  const [products, setProducts] = useState<Product[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState("$");
  const [invoiceTheme, setInvoiceTheme] = useState<Theme | null>(null);
  const [previewBill, setPreviewBill] = useState<any | null>(null);
  const [viewingBill, setViewingBill] = useState<any | null>(null);
  const [editingBillId, setEditingBillId] = useState<number | null>(null);
  const [deleteBill, setDeleteBill] = useState<any | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const loadingRef = useRef(false);
  const requestSeq = useRef(0);
  const load = async (reset = false) => {
    if (!reset && loadingRef.current) return;
    const seq = ++requestSeq.current;
    loadingRef.current = true;
    setLoading(true);
    const c = reset ? 0 : (cursor ?? 0);
    try {
      const r = await fetch(`/api/bills?limit=10&cursor=${c}&search=${encodeURIComponent(search)}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (seq !== requestSeq.current) return;
      if (r.ok && Array.isArray(d.items)) {
        setItems(prev => reset ? d.items : [...prev, ...d.items]);
        setCursor(d.nextCursor ?? null);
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
  const viewInvoice = async (id: number) => {
    setError("");
    try {
      const r = await fetch(`/api/bills/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json();
      if (!r.ok) { setError(d.error || "Failed"); return; }
      setViewingBill(d);
    } catch (err: any) {
      setError(err instanceof TypeError ? "Unable to connect." : "Something went wrong.");
    }
  };
  const emptyLine = () => ({ productId: "", name: "", quantity: "", unitPrice: "", price: "", discount: "", auto: true });
  const resetInvoiceForm = () => {
    setLines([emptyLine()]);
    setPhone("");
    setEmail("");
    setError("");
  };
  const openCreateInvoice = () => {
    setEditingBillId(null);
    resetInvoiceForm();
    setShowForm(true);
  };
  const closeInvoiceForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingBillId(null);
    resetInvoiceForm();
  };
  const openEditInvoice = async (id: number) => {
    setError("");
    try {
      const r = await fetch(`/api/bills/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "Failed"); return; }
      setEditingBillId(d.id);
      let storedPhone = String(d.phone || "");
      const cc = countryCode || "+91";
      if (storedPhone.startsWith(`${cc} `)) storedPhone = storedPhone.slice(cc.length + 1);
      setPhone(storedPhone);
      setEmail(String(d.email || ""));
      const billLines = Array.isArray(d.items) && d.items.length > 0
        ? d.items.map((it: any) => ({
            productId: it.productId ? String(it.productId) : "",
            name: it.productId ? "" : String(it.itemName || ""),
            quantity: it.quantity == null ? "" : String(it.quantity),
            unitPrice: it.price != null ? String(it.price) : "",
            price: it.price != null ? String(it.price) : "",
            discount: it.discount ? String(it.discount) : "",
            auto: false,
          }))
        : [emptyLine()];
      setLines(billLines);
      setError("");
      setShowForm(true);
    } catch (err: any) {
      setError(err instanceof TypeError ? "Unable to connect." : "Something went wrong.");
    }
  };
  const confirmDeleteBill = async () => {
    if (!deleteBill || deleteLoading) return;
    setDeleteError("");
    setDeleteLoading(true);
    try {
      const r = await fetch(`/api/bills/${deleteBill.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setDeleteError(d.error || "Failed"); return; }
      setDeleteBill(null);
      setItems([]);
      setCursor(0);
      load(true);
    } catch (err: any) {
      setDeleteError(err instanceof TypeError ? "Unable to connect." : "Something went wrong.");
    } finally {
      setDeleteLoading(false);
    }
  };
  useEffect(() => { setItems([]); setCursor(0); load(true); }, [search]);
  useEffect(() => {
    fetchProductsPage(localStorage.getItem("token"), { limit: 100 }).then(p => setProducts(p.items)).catch(() => {});
    fetchTheme().then(t => { setCurrencySymbol(t.currencySymbol || "$"); setInvoiceTheme(t); setCountryCode(t.countryCode || "+91"); }).catch(() => {});
  }, []);
  const addLine = () => setLines(l => [...l, { productId: "", name: "", quantity: "", unitPrice: "", price: "", discount: "", auto: true }]);
  const removeLine = (i: number) => setLines(l => l.filter((_, idx) => idx !== i));
  const updateLine = (i: number, k: string, v: any) => setLines(l => l.map((x, idx) => {
    if (idx !== i) return x;
    const nx = { ...x, [k]: v };
    if (k === "productId") {
      const p = products.find(pp => String(pp.id) === String(v));
      if (p) { nx.unitPrice = p.price; nx.price = p.price; }
      else { nx.unitPrice = ""; }
    }
    if (k === "price") {
      nx.unitPrice = v;
    }
    return nx;
  }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const phoneValue = phone.trim();
      const payload = { phone: phoneValue ? (phoneValue.startsWith("+") ? phoneValue : `${countryCode} ${phoneValue}`) : "", email: email.trim(), items: lines.filter(l => l.productId || l.name || l.price).map(l => ({ productId: l.productId ? Number(l.productId) : null, itemName: l.productId ? null : l.name, quantity: l.quantity === "" || l.quantity == null ? null : Number(l.quantity), discount: Number(l.discount) || 0, price: (Number(l.unitPrice) || Number(l.price) / (Number(l.quantity) || 1) || 0).toFixed(2) })) };
      const wasEditing = editingBillId != null;
      const r = await fetch(wasEditing ? `/api/bills/${editingBillId}` : "/api/bills", { method: wasEditing ? "PUT" : "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "Failed"); return; }
      if (!wasEditing) setPreviewBill(d);
      setShowForm(false);
      setEditingBillId(null);
      resetInvoiceForm();
      setItems([]); setCursor(0); load(true);
    } catch (err: any) {
      setError(err instanceof TypeError ? "Unable to connect." : "Something went wrong.");
    } finally { setSaving(false); }
  };
  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Invoices</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-3" placeholder="Search invoices..." value={search} onChange={e => setSearch(e.target.value)} />
      {canManage && <button type="button" onClick={openCreateInvoice} className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold mb-4">+ Create Invoice</button>}
      {loading && items.length === 0 ? (
        <InvoicesSkeleton label="Loading invoices" />
      ) : (
        <>
          {!loading && items.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">No invoices found.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {items.map(b => (
              <div key={b.id} className="bg-card border border-border rounded-lg p-3 flex flex-col gap-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="min-w-0 font-semibold">{b.number}</div>
                  <div className="font-bold text-primary">{currencySymbol}{b.total}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => viewInvoice(b.id)} aria-label={`View invoice ${b.number}`} className="text-xs border border-border rounded px-2 py-1 text-muted-foreground hover:text-foreground hover:border-primary">View</button>
                  {canManage && <button type="button" onClick={() => openEditInvoice(b.id)} aria-label={`Edit invoice ${b.number}`} className="text-xs border border-border rounded px-2 py-1 text-muted-foreground hover:text-foreground hover:border-primary">Edit</button>}
                  {canManage && <button type="button" onClick={() => { setDeleteError(""); setDeleteBill(b); }} aria-label={`Delete invoice ${b.number}`} className="text-xs border border-border rounded px-2 py-1 text-red-400 hover:text-red-300 hover:border-red-400">Delete</button>}
                </div>
              </div>
            ))}
            {loading && items.length > 0 && <div className="sm:col-span-2 lg:col-span-3"><InvoicesSkeleton inline /></div>}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={showForm} onClose={closeInvoiceForm} title={editingBillId != null ? "Edit Invoice" : "Create Invoice"}>
        <form onSubmit={submit} className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label htmlFor="invoice-phone" className="block text-xs text-muted-foreground mb-1">Phone number (optional)</label>
              <div className="flex items-center gap-1">
                <span className="shrink-0 rounded border border-border bg-muted px-2 py-1.5 text-sm text-muted-foreground">{countryCode}</span>
                <input id="invoice-phone" type="tel" inputMode="tel" className="w-full min-w-0 border border-border rounded p-1.5 text-sm bg-background" placeholder="9876543210" value={phone} onChange={e => setPhone(e.target.value)} maxLength={14} />
              </div>
            </div>
            <div>
              <label htmlFor="invoice-email" className="block text-xs text-muted-foreground mb-1">Email (optional)</label>
              <input id="invoice-email" type="email" className="w-full border border-border rounded p-1.5 text-sm bg-background" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} />
            </div>
          </div>
          {lines.map((l, i) => (
            <div key={i} className="flex flex-col gap-1.5 border border-border rounded-lg p-2 bg-muted/30">
              <Dropdown
                value={l.productId}
                onChange={val => { updateLine(i, "productId", val); const p = products.find(x => String(x.id) === val); if (p) { updateLine(i, "price", p.price); updateLine(i, "name", ""); } }}
                searchable
                searchPlaceholder="Search product or category..."
                placeholder="Select product or custom item"
                options={[{ value: "", label: "Custom charge" }, ...products.map(p => ({ value: String(p.id), label: `${p.name} — ${p.categoryName || "No category"} (${p.price})` }))]}
              />
              {l.productId && (() => {
                const p = products.find(x => String(x.id) === l.productId);
                if (!p) return null;
                return (
                  <div className="flex items-center gap-2 bg-card border border-border rounded p-1.5">
                    <div className="h-10 w-10 shrink-0 bg-muted rounded overflow-hidden">
                      {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" /> : null}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{p.categoryName || "No category"}</div>
                    </div>
                    <div className="text-sm font-bold text-primary whitespace-nowrap">{currencySymbol}{(Number(l.price || p.price) * (Number(l.quantity) || 1) * (1 - (Math.min(99, Math.max(0, Number(l.discount) || 0))) / 100)).toFixed(2)}</div>
                  </div>
                );
              })()}
              {!l.productId && <input className="w-full border border-border rounded p-1.5 text-sm bg-background" placeholder="Item name (e.g. Labour charge)" value={l.name} onChange={e => updateLine(i, "name", e.target.value)} />}
              <div className="flex flex-wrap gap-1.5 items-center">
                <input type="number" min="0" className="w-20 border border-border rounded p-1.5 text-sm bg-background" placeholder="Qty (optional)" value={l.quantity === "" ? "" : l.quantity} onChange={e => updateLine(i, "quantity", e.target.value)} />
                {!l.productId && <input type="number" step="0.01" className="w-24 border border-border rounded p-1.5 text-sm bg-background" placeholder="Price" value={l.price} onChange={e => updateLine(i, "price", e.target.value)} />}
                <div className="flex items-center gap-1">
                  <input type="number" min="0" max="99" className="w-16 border border-border rounded p-1.5 text-sm bg-background" placeholder="Discount %" value={l.discount} onChange={e => updateLine(i, "discount", e.target.value)} />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                <button type="button" onClick={() => removeLine(i)} className="px-3 text-red-400 border border-border rounded">x</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addLine} className="w-full bg-muted rounded p-1.5 text-xs">+ Add item</button>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeInvoiceForm} disabled={saving} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50">{saving ? "Saving..." : editingBillId != null ? "Save Changes" : "Create Invoice"}</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={!!deleteBill} onClose={() => { if (!deleteLoading) { setDeleteBill(null); setDeleteError(""); } }} title="Delete Invoice">
        {deleteBill && (
          <div className="space-y-4">
            <p className="text-sm">Are you sure you want to delete <span className="font-semibold">{deleteBill.number}</span>?</p>
            <p className="text-xs text-red-400">This action cannot be undone.</p>
            {deleteError && <p className="text-sm text-red-400" role="alert">{deleteError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => { setDeleteBill(null); setDeleteError(""); }} disabled={deleteLoading} className="flex-1 bg-muted rounded p-2 font-semibold disabled:opacity-50">Cancel</button>
              <button type="button" onClick={confirmDeleteBill} disabled={deleteLoading} className="flex-1 bg-red-600 hover:bg-red-500 text-white rounded p-2 font-semibold disabled:opacity-50">{deleteLoading ? "Deleting..." : "Delete Invoice"}</button>
            </div>
          </div>
        )}
      </Sheet>
      <InvoicePreview open={!!previewBill} onClose={() => setPreviewBill(null)} bill={previewBill} design={invoiceTheme} />
      <InvoicePreview open={!!viewingBill} onClose={() => setViewingBill(null)} bill={viewingBill} design={invoiceTheme} />
    </>
  );
}

