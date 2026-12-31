export default function RoleCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-3 space-y-3 animate-pulse" aria-hidden="true">
      <div className="flex items-center justify-between gap-2">
        <div className="h-5 w-20 rounded bg-muted" />
        <div className="h-5 w-12 rounded bg-muted" />
      </div>
      <div className="flex gap-1.5">
        <div className="h-4 w-16 rounded bg-muted" />
        <div className="h-4 w-20 rounded bg-muted" />
      </div>
      <div className="flex gap-3">
        <div className="h-3 w-16 rounded bg-muted" />
        <div className="h-3 w-16 rounded bg-muted" />
      </div>
    </div>
  );
}
