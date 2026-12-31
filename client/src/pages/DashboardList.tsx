import { useEffect, useRef, useState } from "react";
import Header from "../components/Header";
import LoadMoreSentinel from "../components/LoadMoreSentinel";
import DashboardProductCard from "../components/DashboardProductCard";
import { DashboardProductsSkeleton } from "../components/skeletons";
import { fetchDashboardProducts, type DashboardListKind, type DashboardProduct } from "../lib/dashboard";
import { getCachedTheme } from "../lib/theme";

const META: Record<DashboardListKind, { title: string; subtitle: string; emptyText: string }> = {
  top: {
    title: "Top Selling Products",
    subtitle: "Products with the most units sold",
    emptyText: "No product sales yet.",
  },
  stock: {
    title: "Low Stock & Out of Stock",
    subtitle: "Products that are out of stock or have 5 or fewer left",
    emptyText: "All products are in stock.",
  },
};

export default function DashboardList({ kind }: { kind: DashboardListKind }) {
  const meta = META[kind];
  const currency = getCachedTheme().currency;
  const [items, setItems] = useState<DashboardProduct[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const loadingRef = useRef(false);
  const seqRef = useRef(0);

  const load = async (reset = false) => {
    if (!reset && loadingRef.current) return;
    const seq = reset ? ++seqRef.current : seqRef.current;
    loadingRef.current = true;
    setLoading(true);
    setError(false);
    try {
      const data = await fetchDashboardProducts(localStorage.getItem("token"), kind, reset ? null : cursor);
      if (seq !== seqRef.current) return;
      setItems(prev => (reset ? data.items : [...prev, ...data.items]));
      setCursor(data.nextCursor);
      setHasLoaded(true);
    } catch {
      if (seq === seqRef.current) setError(true);
    } finally {
      if (seq === seqRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setItems([]);
    setCursor(null);
    setHasLoaded(false);
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  return (
    <>
      <Header showBack showMenu={false} />
      <h1 className="text-2xl font-bold mb-1 text-center">{meta.title}</h1>
      <p className="text-xs text-muted-foreground text-center mb-4">{meta.subtitle}</p>
      {error && items.length === 0 && !loading && (
        <p className="mt-2 text-xs text-red-400 text-center" role="alert">
          Could not load products. Reload the page to try again.
        </p>
      )}
      {!hasLoaded && loading ? (
        <DashboardProductsSkeleton label={`Loading ${meta.title.toLowerCase()}`} />
      ) : (
        <>
          {hasLoaded && items.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">{meta.emptyText}</p>
          )}
          {items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
              {items.map(product => (
                <DashboardProductCard key={product.id} product={product} kind={kind} currency={currency} />
              ))}
              {loading && <DashboardProductsSkeleton inline />}
            </div>
          )}
          <LoadMoreSentinel hasMore={!!cursor} loading={loading} onLoadMore={() => load()} />
        </>
      )}
    </>
  );
}
