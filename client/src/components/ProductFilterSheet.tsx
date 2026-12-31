import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import Dropdown from "./Dropdown";
import type { ProductFilters } from "../lib/products";
import type { Category } from "../lib/categories";

export const PRODUCT_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "name_asc", label: "Name: A to Z" },
  { value: "name_desc", label: "Name: Z to A" },
  { value: "stock_asc", label: "Stock: low to high" },
  { value: "stock_desc", label: "Stock: high to low" },
];

export const PRODUCT_STOCK_OPTIONS = [
  { value: "", label: "All stock" },
  { value: "in", label: "In stock" },
  { value: "low", label: "Low stock (5 or fewer)" },
  { value: "out", label: "Out of stock" },
  { value: "unlimited", label: "Unlimited" },
];

export default function ProductFilterSheet({
  open,
  onClose,
  filters,
  onApply,
  categories,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  filters: ProductFilters;
  onApply: (filters: ProductFilters) => void;
  categories: Category[];
  currency: string;
}) {
  const [draft, setDraft] = useState<ProductFilters>(filters);

  useEffect(() => {
    if (open) setDraft(filters);
  }, [open]);

  const reset = () => {
    setDraft({});
  };
  const apply = () => {
    const clean: ProductFilters = {};
    const min = draft.minPrice?.trim();
    const max = draft.maxPrice?.trim();
    if (min && Number(min) >= 0) clean.minPrice = min;
    if (max && Number(max) >= 0) clean.maxPrice = max;
    if (draft.categoryId) clean.categoryId = draft.categoryId;
    if (draft.stock) clean.stock = draft.stock;
    if (draft.sort && draft.sort !== "newest") clean.sort = draft.sort;
    onApply(clean);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Filter Products">
      <div className="space-y-3">
        <div>
          <label htmlFor="filter-sort" className="block text-xs text-muted-foreground mb-1">Sort by</label>
          <Dropdown
            id="filter-sort"
            value={draft.sort || "newest"}
            onChange={sort => setDraft({ ...draft, sort })}
            options={PRODUCT_SORT_OPTIONS}
          />
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Price range ({currency})</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              step="0.01"
              className="w-full border border-border rounded p-2 text-sm bg-background"
              placeholder="Min price"
              aria-label="Minimum price"
              value={draft.minPrice ?? ""}
              onChange={e => setDraft({ ...draft, minPrice: e.target.value })}
            />
            <span className="text-muted-foreground">–</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className="w-full border border-border rounded p-2 text-sm bg-background"
              placeholder="Max price"
              aria-label="Maximum price"
              value={draft.maxPrice ?? ""}
              onChange={e => setDraft({ ...draft, maxPrice: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label htmlFor="filter-category" className="block text-xs text-muted-foreground mb-1">Category</label>
          <Dropdown
            id="filter-category"
            value={draft.categoryId || ""}
            onChange={categoryId => setDraft({ ...draft, categoryId })}
            searchable
            searchPlaceholder="Search categories..."
            placeholder="All categories"
            options={[{ value: "", label: "All categories" }, ...categories.map(c => ({ value: String(c.id), label: c.name }))]}
          />
        </div>
        <div>
          <label htmlFor="filter-stock" className="block text-xs text-muted-foreground mb-1">Stock status</label>
          <Dropdown
            id="filter-stock"
            value={draft.stock || ""}
            onChange={stock => setDraft({ ...draft, stock })}
            options={PRODUCT_STOCK_OPTIONS}
          />
        </div>
        {draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice) && (
          <p className="text-xs text-amber-400">Min price is higher than max price. No product can match.</p>
        )}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={reset} className="flex-1 bg-muted rounded p-2 font-semibold">Reset</button>
          <button type="button" onClick={apply} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold">Apply Filters</button>
        </div>
      </div>
    </Sheet>
  );
}
