import CategoryCardSkeleton from "./CategoryCardSkeleton";

type CategoriesSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function CategoriesSkeleton({ count = 6, label = "Loading categories", inline = false }: CategoriesSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <CategoryCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more categories...</span>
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
