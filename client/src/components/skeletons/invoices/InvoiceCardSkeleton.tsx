export default function InvoiceCardSkeleton() {
  return (
    <div className="bg-card border border-border rounded-lg p-3 flex justify-between items-center animate-pulse" aria-hidden="true">
      <div className="space-y-1.5">
        <div className="h-4 w-24 rounded bg-muted" />
        <div className="h-3 w-16 rounded bg-muted" />
      </div>
      <div className="flex items-center gap-2">
        <div className="h-4 w-14 rounded bg-muted" />
        <div className="h-6 w-12 rounded bg-muted" />
      </div>
    </div>
  );
}
