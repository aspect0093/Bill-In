export type Product = {
  id: number;
  name: string;
  description: string;
  price: string;
  imageUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  stock: number | null;
  createdAt?: string;
};

export type ProductFilters = {
  minPrice?: string;
  maxPrice?: string;
  categoryId?: string;
  stock?: string;
  sort?: string;
};

export type ProductsPageResponse = {
  items: Product[];
  nextCursor: string | null;
};

export const DEFAULT_PRODUCT_FILTERS: ProductFilters = {};

export function countActiveFilters(filters: ProductFilters): number {
  return [filters.minPrice, filters.maxPrice, filters.categoryId, filters.stock, filters.sort].filter(v => !!v && v !== "newest").length;
}

export async function fetchProductsPage(token: string | null, opts: { cursor?: string | null; limit?: number; search?: string; filters?: ProductFilters } = {}): Promise<ProductsPageResponse> {
  const { cursor = null, limit = 10, search = "", filters = {} } = opts;
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  if (search) params.set("search", search);
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.stock) params.set("stock", filters.stock);
  if (filters.sort) params.set("sort", filters.sort);
  const res = await fetch(`/api/products?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return {
    items: Array.isArray(data.items) ? data.items : [],
    nextCursor: typeof data.nextCursor === "string" ? data.nextCursor : null,
  };
}
