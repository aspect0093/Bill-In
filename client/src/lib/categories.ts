export type Category = {
  id: number;
  name: string;
  createdAt?: string;
};

export type CategoriesPageResponse = {
  items: Category[];
  nextCursor: number | null;
};

export async function fetchCategoriesPage(token: string | null, opts: { cursor?: number; limit?: number; search?: string } = {}): Promise<CategoriesPageResponse> {
  const { cursor = 0, limit = 10, search = "" } = opts;
  const res = await fetch(`/api/categories?limit=${limit}&cursor=${cursor}&search=${encodeURIComponent(search)}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return {
    items: Array.isArray(data.items) ? data.items : [],
    nextCursor: data.nextCursor ?? null,
  };
}

export async function fetchAllCategories(token: string | null): Promise<Category[]> {
  const all: Category[] = [];
  let cursor = 0;
  for (let i = 0; i < 50; i++) {
    const page = await fetchCategoriesPage(token, { cursor, limit: 100 });
    all.push(...page.items);
    if (page.nextCursor == null) break;
    cursor = page.nextCursor;
  }
  return all;
}
