export default function UserCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-3 flex items-start gap-3 animate-pulse" aria-hidden="true">
      <div className="h-10 w-10 shrink-0 rounded-full bg-muted" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="h-4 w-24 max-w-[55%] rounded bg-muted" />
          <div className="h-4 w-14 rounded bg-muted" />
        </div>
        <div className="h-3 w-40 max-w-full rounded bg-muted mb-1.5" />
        <div className="h-3 w-28 rounded bg-muted" />
      </div>
    </div>
  );
}
