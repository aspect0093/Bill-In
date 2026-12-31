import InvoiceCardSkeleton from "./InvoiceCardSkeleton";

type InvoicesSkeletonProps = {
  count?: number;
  label?: string;
  inline?: boolean;
};

export default function InvoicesSkeleton({ count = 4, label = "Loading invoices", inline = false }: InvoicesSkeletonProps) {
  const cards = Array.from({ length: count }).map((_, i) => <InvoiceCardSkeleton key={`skeleton-${i}`} />);
  if (inline) {
    return (
      <>
        <span className="sr-only">Loading more invoices...</span>
        {cards}
      </>
    );
  }
  return (
    <div className="space-y-2" role="status" aria-live="polite" aria-label={label}>
      {cards}
    </div>
  );
}
