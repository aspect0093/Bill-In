import DashboardProductCardSkeleton from "./DashboardProductCardSkeleton";

export default function DashboardCarouselSkeleton({ count = 4, label = "Loading products" }: { count?: number; label?: string }) {
  return (
    <section className="bg-card border border-border rounded-lg p-3 space-y-2" role="status" aria-live="polite" aria-label={label}>
      <div className="flex items-start justify-between gap-2 animate-pulse" aria-hidden="true">
        <div className="min-w-0 space-y-1.5">
          <div className="h-4 w-36 rounded bg-muted" />
          <div className="h-3 w-48 rounded bg-muted" />
        </div>
        <div className="h-7 w-20 shrink-0 rounded-md bg-muted" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: count }).map((_, i) => (
          <div key={`skeleton-${i}`} className="w-40 shrink-0">
            <DashboardProductCardSkeleton />
          </div>
        ))}
      </div>
    </section>
  );
}
