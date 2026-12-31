export type DashboardProduct = {
  id: number;
  name: string;
  price: string;
  imageUrl: string | null;
  stock: number | null;
  soldQty?: number;
  stockStatus?: "low" | "out";
};

export type DashboardListKind = "top" | "stock";

export type DashboardPageResponse = {
  items: DashboardProduct[];
  nextCursor: string | null;
};

export async function fetchDashboardProducts(
  token: string | null,
  kind: DashboardListKind,
  cursor?: string | null
): Promise<DashboardPageResponse> {
  const params = new URLSearchParams({ limit: "12" });
  if (cursor) params.set("cursor", cursor);
  const path = kind === "top" ? "/api/dashboard/top-products" : "/api/dashboard/low-stock";
  const res = await fetch(`${path}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return {
    items: Array.isArray(data.items) ? data.items : [],
    nextCursor: data.nextCursor ?? null,
  };
}
