export type Role = {
  id: number;
  name: string;
  color: string;
  textColor: string;
  permissions: string[];
  createdAt?: string;
};

export type PermissionOption = {
  key: string;
  label: string;
  shortLabel?: string;
};

export type RolesPageResponse = {
  items: Role[];
  nextCursor: number | null;
  permissions: PermissionOption[];
};

export function roleLabel(name: string) {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

export async function fetchRolesPage(token: string | null, opts: { cursor?: number; limit?: number; search?: string } = {}): Promise<RolesPageResponse> {
  const { cursor = 0, limit = 10, search = "" } = opts;
  const res = await fetch(`/api/roles?limit=${limit}&cursor=${cursor}&search=${encodeURIComponent(search)}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return {
    items: Array.isArray(data.items) ? data.items : [],
    nextCursor: data.nextCursor ?? null,
    permissions: Array.isArray(data.permissions) ? data.permissions : [],
  };
}

export async function fetchAllRoles(token: string | null): Promise<Role[]> {
  const all: Role[] = [];
  let cursor = 0;
  for (let i = 0; i < 50; i++) {
    const page = await fetchRolesPage(token, { cursor, limit: 100 });
    all.push(...page.items);
    if (page.nextCursor == null) break;
    cursor = page.nextCursor;
  }
  return all;
}

export const DEFAULT_ROLE_NAMES = ["owner", "employee", "staff", "customer"];

export function isDefaultRole(name: string) {
  return DEFAULT_ROLE_NAMES.includes(name.toLowerCase());
}
