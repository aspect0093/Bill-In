import DashboardProductCardSkeleton from "./DashboardProductCardSkeleton";

type DashboardProductsSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function DashboardProductsSkeleton({ count = 12, label = "Loading products", inline = false }: DashboardProductsSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <DashboardProductCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more products...</span>
        {cards}
      </>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3" role="status" aria-live="polite" aria-label={label}>
      {cards}
    </div>
  );
}
