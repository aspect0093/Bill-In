type SalesProductsSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

function SalesProductCardSkeleton() {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-card p-1.5 animate-pulse" aria-hidden="true">
      <div className="aspect-square w-full rounded bg-muted" />
      <div className="h-3.5 w-3/4 rounded bg-muted" />
      <div className="h-3.5 w-1/2 rounded bg-muted" />
      <div className="h-4 w-16 rounded bg-muted" />
      <div className="h-4 w-14 rounded bg-muted" />
    </div>
  );
}

export default function SalesProductsSkeleton({ count = 12, label = "Loading sales", inline = false }: SalesProductsSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <SalesProductCardSkeleton key={`sales-skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more products...</span>
        {cards}
      </>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" role="status" aria-live="polite" aria-label={label}>
      {cards}
    </div>
  );
}
