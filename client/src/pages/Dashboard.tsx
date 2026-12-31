import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Header from "../components/Header";
import DashboardProductCard from "../components/DashboardProductCard";
import DashboardCarouselSkeleton from "../components/skeletons/dashboard/DashboardCarouselSkeleton";
import type { DashboardProduct, DashboardListKind } from "../lib/dashboard";
import { getCachedTheme, THEME_CHANGE_EVENT, formatCurrency } from "../lib/theme";

type DashboardStats = {
  totalInvoices: number;
  revenue: string;
  products: number;
  topProducts: DashboardProduct[];
  lowStock: DashboardProduct[];
};

function ProductCarousel({
  title,
  subtitle,
  items,
  emptyText,
  currency,
  kind,
  href,
}: {
  title: string;
  subtitle: string;
  items: DashboardProduct[];
  emptyText: string;
  currency: string;
  kind: DashboardListKind;
  href: string;
}) {
  return (
    <section className="bg-card border border-border rounded-lg p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-[11px] text-muted-foreground">{subtitle}</p>
        </div>
        {items.length > 0 && (
          <Link
            to={href}
            className="group inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background py-1 pl-2.5 pr-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            View all
            <span
              className="flex h-5 w-5 items-center justify-center rounded bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
              aria-hidden="true"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </span>
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map(product => (
            <DashboardProductCard key={product.id} product={product} kind={kind} currency={currency} className="w-40 shrink-0 snap-start" />
          ))}
        </div>
      )}
    </section>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const theme = getCachedTheme();
  useEffect(() => {
    let cancelled = false;
    const previewUpdate = new URLSearchParams(window.location.search).get("previewUpdate") === "1";
    if (previewUpdate) {
      if (!cancelled) { setUpdateAvailable(true); setLatestVersion("1.1.0"); }
      return;
    }
    fetch("/api/version/check")
      .then(r => r.json())
      .then(d => { if (!cancelled) { setUpdateAvailable(!!d.updateAvailable); setLatestVersion(d.latest || null); } })
      .catch(() => {});
    const loadStats = () => {
      fetch("/api/dashboard", { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
        .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok || typeof d.totalInvoices !== "number") throw new Error("failed"); return d; })
        .then(d => { if (!cancelled) { setStats(d); setStatsError(false); } })
        .catch(() => { if (!cancelled) setStatsError(true); });
    };
    loadStats();
    window.addEventListener(THEME_CHANGE_EVENT, loadStats);
    return () => { cancelled = true; window.removeEventListener(THEME_CHANGE_EVENT, loadStats); };
  }, []);
  const cards = [
    { label: "Total Invoices", value: stats ? String(stats.totalInvoices) : "—" },
    { label: "Revenue", value: stats ? formatCurrency(stats.revenue, theme.currency) : "—" },
    { label: "Inventory", value: stats ? String(stats.products) : "—" },
  ];
  const topProducts = stats?.topProducts ?? [];
  const lowStock = stats?.lowStock ?? [];
  const loading = !stats && !statsError;
  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Dashboard</h1>
      {updateAvailable && (
        <div className="mb-4 bg-card border border-primary rounded-lg p-3 space-y-1">
          <p className="text-sm font-semibold">New version {latestVersion} is available.</p>
          <p className="text-xs text-muted-foreground">Run the update command to upgrade.</p>
          <a href="https://bill-in.aniflow.in/whats-new" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 px-3 py-1.5 rounded bg-primary text-primary-foreground text-xs font-medium">See what's new</a>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
        {cards.map(c => (
          <div key={c.label} className="bg-card border border-border rounded-lg p-3">
            {loading ? (
              <div className="space-y-2 animate-pulse" role="status" aria-label={`Loading ${c.label}`}>
                <div className="h-3 w-24 rounded bg-muted" />
                <div className="h-6 w-20 rounded bg-muted" />
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="text-xl font-bold text-primary break-words">{c.value}</p>
              </>
            )}
          </div>
        ))}
      </div>
      {statsError && <p className="mt-2 text-xs text-red-400 text-center" role="alert">Could not load dashboard numbers. Reload the page to try again.</p>}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
        <a href="/manage/invoices" className="bg-primary text-primary-foreground rounded-lg p-3 font-semibold text-sm text-center">Create New Invoice</a>
        <a href="/manage/inventory" className="bg-muted rounded-lg p-3 font-semibold text-sm text-center">Manage Inventory</a>
      </div>
      {loading && (
        <div className="mt-4 space-y-4">
          <DashboardCarouselSkeleton label="Loading top selling products" />
          <DashboardCarouselSkeleton label="Loading low stock products" />
        </div>
      )}
      {stats && (
        <div className="mt-4 space-y-4">
          <ProductCarousel
            title="Top Selling Products"
            subtitle="Products with the most units sold"
            items={topProducts}
            emptyText="No product sales yet."
            currency={theme.currency}
            kind="top"
            href="/manage/top-products"
          />
          <ProductCarousel
            title="Low Stock & Out of Stock"
            subtitle="Products that are out of stock or have 5 or fewer left"
            items={lowStock}
            emptyText="All products are in stock."
            currency={theme.currency}
            kind="stock"
            href="/manage/low-stock"
          />
        </div>
      )}
    </>
  );
}
