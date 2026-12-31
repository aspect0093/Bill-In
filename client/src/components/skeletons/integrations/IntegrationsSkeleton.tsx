type IntegrationsSkeletonProps = {
  count?: number;
  label?: string;
};

export default function IntegrationsSkeleton({ count = 1, label = "Loading integrations" }: IntegrationsSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => (
    <div key={`integration-skeleton-${i}`} className="bg-card border border-border rounded-lg p-4 space-y-3 animate-pulse" aria-hidden="true">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 shrink-0 rounded-lg bg-muted" />
          <div className="min-w-0 space-y-1.5">
            <div className="h-5 w-24 rounded bg-muted" />
            <div className="h-3 w-48 max-w-full rounded bg-muted" />
          </div>
        </div>
        <div className="h-5 w-16 shrink-0 rounded bg-muted" />
      </div>
      <div className="h-4 w-40 max-w-full rounded bg-muted" />
      <div className="flex gap-2">
        <div className="h-8 w-14 rounded bg-muted" />
        <div className="h-8 w-14 rounded bg-muted" />
        <div className="h-8 w-16 rounded bg-muted" />
      </div>
    </div>
  ));
  return (
    <div className="space-y-4" role="status" aria-live="polite" aria-label={label}>
      {cards}
    </div>
  );
}
