export default function ProductCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden animate-pulse" aria-hidden="true">
      <div className="flex flex-row items-center gap-3 p-2">
        <div className="h-16 w-16 shrink-0 rounded bg-muted" />
        <div className="flex flex-1 flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-1/2 max-w-[60%] rounded bg-muted" />
            <div className="h-4 w-16 shrink-0 rounded bg-muted" />
          </div>
          <div className="h-3 w-full rounded bg-muted" />
          <div className="h-3 w-2/3 rounded bg-muted" />
        </div>
      </div>
      <div className="flex justify-end gap-1.5 border-t border-border px-2 py-1.5">
        <div className="h-6 w-14 rounded bg-muted" />
        <div className="h-6 w-16 rounded bg-muted" />
      </div>
    </div>
  );
}