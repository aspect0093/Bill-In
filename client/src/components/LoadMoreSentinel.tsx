import { useEffect, useRef } from "react";

type LoadMoreSentinelProps = {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
};

export default function LoadMoreSentinel({ hasMore, loading, onLoadMore }: LoadMoreSentinelProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onLoadRef = useRef(onLoadMore);
  onLoadRef.current = onLoadMore;

  useEffect(() => {
    if (!hasMore || loading) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) onLoadRef.current();
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading]);

  if (!hasMore) return null;
  return <div ref={ref} className="h-1 w-full" aria-hidden="true" />;
}
