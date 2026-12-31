export default function DashboardProductCardSkeleton() {
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-background p-2 animate-pulse" aria-hidden="true">
      <div className="h-24 w-full rounded-md bg-muted" />
      <div className="h-3 w-3/4 rounded bg-muted" />
      <div className="h-3 w-1/2 rounded bg-muted" />
      <div className="h-4 w-2/3 rounded bg-muted" />
    </div>
  );
}
