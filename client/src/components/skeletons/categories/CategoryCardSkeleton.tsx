export default function CategoryCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-3 space-y-2.5 animate-pulse" aria-hidden="true">
      <div className="flex items-center justify-between gap-2">
        <div className="h-5 w-28 rounded bg-muted" />
        <div className="h-5 w-20 rounded bg-muted" />
      </div>
      <div className="h-3 w-full rounded bg-muted" />
      <div className="h-3 w-2/3 rounded bg-muted" />
    </div>
  );
}
