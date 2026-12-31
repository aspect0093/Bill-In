import RoleCardSkeleton from "./RoleCardSkeleton";

type RolesSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function RolesSkeleton({ count = 6, label = "Loading roles", inline = false }: RolesSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <RoleCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more roles...</span>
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
