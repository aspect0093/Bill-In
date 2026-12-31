import {
  useState,
  useEffect,
  useRef
} from "react";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import Header from "../components/Header";
import Sheet from "../components/Sheet";
import { InvoicePreview } from "../components/InvoiceCanvas";
import {
  SalesProductsSkeleton
} from "../components/skeletons";
import ProductFilterSheet from "../components/ProductFilterSheet";
import {
  fetchProductsPage,
  countActiveFilters,
  type Product,
  type ProductFilters
} from "../lib/products";
import {
  fetchAllCategories,
  type Category
} from "../lib/categories";
import {
  fetchTheme,
  type Theme
} from "../lib/theme";
import type { Me } from "../types";
import { formatINR } from "../lib/format";

type CartItem = {
  key: string;
  productId: number | null;
  name: string;
  price: number;
  stock: number | null;
  imageUrl: string | null;
  qty: string;
  discount: string;
};

const itemQty = (item: CartItem) => Number(item.qty) || 1;
const itemTotal = (item: CartItem) => {
  const pct = Math.min(99, Math.max(0, Number(item.discount) || 0));
  return item.price * itemQty(item) * (1 - pct / 100);
};

export default function Sales({ me }: { me: Me | null }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ProductFilters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const activeFilters = countActiveFilters(filters);
  const [loading, setLoading] = useState(false);
  const [invoiceTheme, setInvoiceTheme] = useState<Theme | null>(null);
  const [previewBill, setPreviewBill] = useState<any | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const canManageBills = !!me?.permissions?.includes("manage_bills");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const customSeq = useRef(0);
  const cartCount = cart.reduce((n, item) => n + itemQty(item), 0);
  const cartTotal = cart.reduce((n, item) => n + itemTotal(item), 0);

  const addToCart = (product: Product) => {
    if (product.stock !== null && product.stock <= 0) return;
    setCart(prev => {
      const found = prev.find(item => item.productId === product.id);
      if (!found) {
        return [...prev, {
          key: `p-${product.id}`,
          productId: product.id,
          name: product.name,
          price: Number(product.price) || 0,
          stock: product.stock ?? null,
          imageUrl: product.imageUrl || null,
          qty: "1",
          discount: "",
        }];
      }
      const max = product.stock === null ? Infinity : product.stock;
      return prev.map(item => item.productId === product.id ? { ...item, qty: String(Math.min(itemQty(item) + 1, max)) } : item);
    });
  };
  const addCustomItem = () => {
    customSeq.current += 1;
    setCart(prev => [...prev, {
      key: `c-${Date.now()}-${customSeq.current}`,
      productId: null,
      name: "",
      price: 0,
      stock: null,
      imageUrl: null,
      qty: "",
      discount: "",
    }]);
  };
  const changeQty = (key: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.key !== key) return item;
      if (item.qty === "" && delta < 0) return item;
      const max = item.stock === null ? Infinity : item.stock;
      const current = item.qty === "" ? 0 : (Number(item.qty) || 0);
      const next = Math.min(Math.max(current + delta, 1), Math.max(max, 1));
      return { ...item, qty: String(next) };
    }));
  };
  const updateItem = (key: string, patch: Partial<CartItem>) => {
    setCart(prev => prev.map(item => item.key === key ? { ...item, ...patch } : item));
  };
  const removeFromCart = (key: string) => {
    setCart(prev => prev.filter(item => item.key !== key));
  };

  const cartLoadedRef = useRef(false);
  const cartSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchCart = async () => {
    try {
      const r = await fetch("/api/cart", { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      if (Array.isArray(d.items)) {
        setCart(d.items);
        cartLoadedRef.current = true;
      }
    } catch {
      // keep the local cart when offline
    }
  };
  const saveCart = (items: CartItem[]) => {
    if (cartSaveTimer.current) clearTimeout(cartSaveTimer.current);
    cartSaveTimer.current = setTimeout(() => {
      cartSaveTimer.current = null;
      fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ items }),
      }).catch(() => {});
    }, 400);
  };
  useEffect(() => {
    fetchCart();
    const onFocus = () => { if (!document.querySelector('[role="dialog"]')) fetchCart(); };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      if (cartSaveTimer.current) clearTimeout(cartSaveTimer.current);
    };
  }, []);
  useEffect(() => {
    if (!cartLoadedRef.current) return;
    saveCart(cart);
  }, [cart]);

  const loadingRef = useRef(false);
  const requestSeq = useRef(0);

  const createInvoice = async () => {
    if (creatingInvoice || cart.length === 0) return;
    setInvoiceError("");
    setCreatingInvoice(true);
    try {
      const payload = {
        phone: "",
        email: "",
        items: cart.map(item => ({
          productId: item.productId,
          itemName: item.productId === null ? item.name : null,
          quantity: item.qty === "" ? null : Number(item.qty),
          discount: Number(item.discount) || 0,
          price: Number(item.price || 0).toFixed(2),
        })),
      };
      const r = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setInvoiceError(d.error || "Failed to create invoice.");
        return;
      }
      setCart([]);
      fetch("/api/cart", { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }).catch(() => {});
      setCartOpen(false);
      setPreviewBill(d);
    } catch (err: any) {
      setInvoiceError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : "Failed to create invoice.");
    } finally {
      setCreatingInvoice(false);
    }
  };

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
    fetchTheme().then(t => { if (!cancelled) { setCurrency(t.currency || "INR"); setInvoiceTheme(t); } }).catch(() => {});
    fetchAllCategories(localStorage.getItem("token")).then(list => { if (!cancelled) setCategories(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <Header showCart cartCount={cartCount} onCartClick={() => { setCartOpen(true); if (!cartSaveTimer.current) fetchCart(); }} />
      <h1 className="text-2xl font-bold mb-4 text-center">Sales</h1>
      <input className="w-full border border-border rounded p-2 bg-background mb-2" placeholder="Search sales..." value={search} onChange={e=>setSearch(e.target.value)} />
      <button type="button" onClick={() => setFilterOpen(true)} className="mb-4 flex w-full items-center justify-center gap-2 rounded border border-border bg-card p-2 text-sm font-semibold hover:border-primary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
        Filter
        {activeFilters > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{activeFilters}</span>}
      </button>
      {loading && products.length === 0 ? (
        <SalesProductsSkeleton label="Loading sales" />
      ) : (
        <>
          {!loading && products.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">{activeFilters > 0 ? "No products match these filters." : "No products found."}</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {products.map(product => (
              <button
                key={product.id}
                type="button"
                onClick={() => addToCart(product)}
                aria-label={`Add ${product.name} to cart`}
                className="flex flex-col gap-1 rounded-lg border border-border bg-card p-1.5 text-left transition-colors hover:border-primary active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={product.stock !== null && (() => { const found = cart.find(item => item.productId === product.id); return !!found && itemQty(found) >= product.stock; })()}
              >
                <div className="aspect-square w-full overflow-hidden rounded bg-muted">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
                    </div>
                  )}
                </div>
                <p className="truncate text-xs font-semibold" title={product.name}>{product.name}</p>
                <p className="truncate text-xs font-bold text-primary">{formatINR(product.price, currency)}</p>
                {product.categoryName && <span className="w-fit max-w-full truncate rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{product.categoryName}</span>}
                <span className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-medium ${product.stock === null ? "bg-blue-500/20 text-blue-400" : product.stock > 0 ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>{product.stock === null ? "Unlimited" : product.stock > 0 ? `Stock: ${product.stock}` : "Out of stock"}</span>
              </button>
            ))}
            {loading && products.length > 0 && <SalesProductsSkeleton inline />}
          </div>
          {!!cursor && <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />}
        </>
      )}
      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title={`Cart (${cartCount})`}>
        <div className="space-y-3">
          {cart.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Your cart is empty. Tap a product to add it.</p>}
          {cart.length > 0 && (
            <ul className="space-y-2">
              {cart.map(item => (
                <li key={item.key} className="flex flex-col gap-1.5 rounded-lg border border-border bg-background p-2">
                  <div className="flex items-start gap-2">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-muted">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {item.productId === null ? (
                        <input
                          className="w-full rounded border border-border bg-background p-1 text-sm"
                          placeholder="Item name (e.g. Labour charge)"
                          value={item.name}
                          onChange={e => updateItem(item.key, { name: e.target.value })}
                          aria-label="Custom item name"
                        />
                      ) : (
                        <p className="truncate text-sm font-semibold" title={item.name}>{item.name}</p>
                      )}
                      <p className="text-xs text-muted-foreground">{item.productId === null ? "Custom item" : "Product"}</p>
                    </div>
                    <div className="text-right text-sm font-bold text-primary whitespace-nowrap">{formatINR(itemTotal(item), currency)}</div>
                    <button type="button" onClick={() => removeFromCart(item.key)} aria-label={`Remove ${item.name || "item"} from cart`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-card text-red-400 hover:border-red-400" title="Remove">×</button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => changeQty(item.key, -1)} disabled={item.qty === "" || Number(item.qty) <= 1} aria-label={`Decrease ${item.name || "item"} quantity`} className="flex h-7 w-7 items-center justify-center rounded border border-border bg-card text-sm font-bold disabled:opacity-40">−</button>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="w-14 rounded border border-border bg-background p-1 text-center text-sm"
                        placeholder="Qty"
                        value={item.qty}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                          const capped = item.stock !== null && digits !== "" ? String(Math.min(Number(digits), item.stock)) : digits;
                          updateItem(item.key, { qty: capped });
                        }}
                        aria-label={`${item.name || "Item"} quantity`}
                      />
                      <button type="button" onClick={() => changeQty(item.key, 1)} disabled={item.stock !== null && itemQty(item) >= item.stock} aria-label={`Increase ${item.name || "item"} quantity`} className="flex h-7 w-7 items-center justify-center rounded border border-border bg-card text-sm font-bold disabled:opacity-40">+</button>
                    </div>
                    {item.productId === null ? (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="w-24 rounded border border-border bg-background p-1 text-sm"
                        placeholder="Price"
                        value={item.price === 0 ? "" : item.price}
                        onChange={e => updateItem(item.key, { price: Number(e.target.value) || 0 })}
                        aria-label="Custom item price"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">{formatINR(item.price, currency)}</span>
                    )}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        className="w-16 rounded border border-border bg-background p-1 text-sm"
                        placeholder="Discount %"
                        value={item.discount}
                        onChange={e => updateItem(item.key, { discount: e.target.value })}
                        aria-label={`${item.name || "Item"} discount percent`}
                      />
                      <span className="text-xs text-muted-foreground">%</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={addCustomItem} className="w-full rounded bg-muted p-2 text-xs font-semibold">+ Add custom item</button>
          {cart.length > 0 && (
            <>
              <div className="flex items-center justify-between border-t border-border pt-3 text-sm font-semibold">
                <span>Total</span>
                <span className="text-primary">{formatINR(cartTotal, currency)}</span>
              </div>
              {invoiceError && <p className="text-sm text-red-400" role="alert">{invoiceError}</p>}
              {canManageBills && (
                <button type="button" onClick={createInvoice} disabled={creatingInvoice || cart.length === 0} className="flex w-full items-center justify-center gap-2 rounded bg-primary p-2 font-semibold text-primary-foreground disabled:opacity-50">
                  {creatingInvoice && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
                  {creatingInvoice ? "Creating invoice..." : "Create Invoice"}
                </button>
              )}
              <button type="button" onClick={() => { setCart([]); setInvoiceError(""); fetch("/api/cart", { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }).catch(() => {}); }} disabled={creatingInvoice} className="w-full rounded border border-border bg-muted p-2 text-sm font-semibold hover:border-red-400 hover:text-red-400 disabled:opacity-50">Clear cart</button>
            </>
          )}
        </div>
      </Sheet>
      <ProductFilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} onApply={setFilters} categories={categories} currency={currency} />
      <InvoicePreview open={!!previewBill} onClose={() => setPreviewBill(null)} bill={previewBill} design={invoiceTheme} />
    </>
  );
}
