import UserCardSkeleton from "./UserCardSkeleton";

type UsersSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function UsersSkeleton({ count = 6, label = "Loading users", inline = false }: UsersSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <UserCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more users...</span>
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
