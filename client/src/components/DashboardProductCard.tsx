import type { DashboardProduct, DashboardListKind } from "../lib/dashboard";
import { formatCurrency } from "../lib/theme";

export default function DashboardProductCard({
  product,
  kind,
  currency,
  className = "",
}: {
  product: DashboardProduct;
  kind: DashboardListKind;
  currency: string;
  className?: string;
}) {
  const stock = product.stock;
  const isOut = stock != null && stock <= 0;
  const isLow = stock != null && stock > 0 && stock <= 5;
  return (
    <div className={`space-y-1.5 rounded-lg border border-border bg-background p-2 ${className}`}>
      <div className="h-24 w-full overflow-hidden rounded-md bg-muted">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
          </div>
        )}
      </div>
      <p className="truncate text-xs font-semibold" title={product.name}>{product.name}</p>
      <p className="text-xs font-bold text-primary">{formatCurrency(product.price, currency)}</p>
      {kind === "top" ? (
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-fit rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
            Sold: {product.soldQty ?? 0}
          </span>
          {isOut && <span className="w-fit rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-400">Out of stock</span>}
          {isLow && <span className="w-fit rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">Only {stock} left</span>}
        </div>
      ) : (
        <span className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-medium ${product.stockStatus === "out" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400"}`}>
          {product.stockStatus === "out" ? "Out of stock" : `Only ${stock} left`}
        </span>
      )}
    </div>
  );
}
