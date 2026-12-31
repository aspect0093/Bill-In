import ProductCardSkeleton from "./ProductCardSkeleton";

type ProductsSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function ProductsSkeleton({ count = 6, label = "Loading products", inline = false }: ProductsSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <ProductCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more products...</span>
        {cards}
      </>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="status" aria-live="polite" aria-label={label}>
      {cards}
    </div>
  );
}
