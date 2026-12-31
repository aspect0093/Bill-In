import { RACING_BLACK, THEME_PRESETS, resolveThemeName } from "./presets";

export type Theme = {
  themeName: string;
  appName: string;
  salesMode?: string;
  signupEnabled?: boolean;
  autoUpdateEnabled?: boolean;
  primaryColor: string;
  primaryForegroundColor: string;
  backgroundColor: string;
  foregroundColor: string;
  cardColor: string;
  mutedColor: string;
  mutedForegroundColor: string;
  borderColor: string;
  currency: string;
  currencySymbol: string;
  countryCode: string;
  invoiceHeaderColor: string;
  invoiceAccentColor: string;
  invoiceTextColor: string;
  appIconUrl?: string;
  faviconUrl?: string;
  appIconCustom?: boolean;
  faviconCustom?: boolean;
  printerWidthMm?: number;
};

export const DEFAULT_APP_ICON = "/brand/bill-in-icon-512.png";
export const DEFAULT_FAVICON = "/favicon-32x32.png";

export type ThemeColorKey = Exclude<keyof Theme, "themeName" | "currency">;

export type ThemeColorKey = Exclude<keyof Theme, "themeName">;

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const INVOICE_COLOR_FIELDS: (keyof Theme)[] = ["invoiceHeaderColor", "invoiceAccentColor", "invoiceTextColor"];
const THEME_CACHE_KEY = "bill-in-theme";

export { RACING_BLACK, THEME_PRESETS, resolveThemeName };

export const THEME_COLOR_FIELDS: ThemeColorKey[] = [
  "primaryColor",
  "primaryForegroundColor",
  "backgroundColor",
  "foregroundColor",
  "cardColor",
  "mutedColor",
  "mutedForegroundColor",
  "borderColor",
];

const CSS_VAR_MAP: Record<ThemeColorKey, string> = {
  primaryColor: "--color-primary",
  primaryForegroundColor: "--color-primary-foreground",
  backgroundColor: "--color-background",
  foregroundColor: "--color-foreground",
  cardColor: "--color-card",
  mutedColor: "--color-muted",
  mutedForegroundColor: "--color-muted-foreground",
  borderColor: "--color-border",
};

export function contrastColor(hex: string) {
  if (!HEX_RE.test(hex)) return RACING_BLACK.primaryForegroundColor;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  return luminance > 0.45 ? "#0b0b0b" : "#ffffff";
}

export function isValidTheme(theme: Theme) {
  return THEME_COLOR_FIELDS.every(key => HEX_RE.test(theme[key]));
}

function syncLinkHref(el: HTMLLinkElement, href: string) {
  if (!el.dataset.defaultHref) el.dataset.defaultHref = el.getAttribute("href") || "";
  const next = href || el.dataset.defaultHref;
  if (el.getAttribute("href") !== next) el.setAttribute("href", next);
}

// Uploaded brand files live in their own folder, e.g. /uploads/brand/favicon-123-abc/favicon-32x32.png
function brandFolder(url: string): string | null {
  const match = /^(\/uploads\/brand\/[^/]+)\/[^/]+$/.exec(url);
  return match ? `${match[1]}/` : null;
}

export function applyBrandIcons(theme: Theme) {
  const faviconUrl = theme.faviconUrl || DEFAULT_FAVICON;
  const iconUrl = theme.appIconUrl || DEFAULT_APP_ICON;
  const favDir = theme.faviconCustom ? brandFolder(faviconUrl) : null;
  const iconDir = theme.appIconCustom ? brandFolder(iconUrl) : null;
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach(el => {
    if (!el.dataset.defaultHref) el.dataset.defaultHref = el.getAttribute("href") || "";
    const base = el.dataset.defaultHref;
    if (theme.faviconCustom) {
      const name = base.split("?")[0].split("/").pop() || "";
      syncLinkHref(el, favDir && name ? favDir + name : faviconUrl);
    } else {
      syncLinkHref(el, base || faviconUrl);
    }
  });
  document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]').forEach(el => {
    if (!el.dataset.defaultHref) el.dataset.defaultHref = el.getAttribute("href") || "";
    const base = el.dataset.defaultHref;
    syncLinkHref(el, theme.appIconCustom ? (iconDir ? iconDir + "apple-touch-icon.png" : iconUrl) : (base || iconUrl));
  });
  document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]').forEach(el => {
    const base = el.dataset.defaultHref || el.getAttribute("href") || "/site.webmanifest";
    el.dataset.defaultHref = base;
    const next = `${base.split("?")[0]}?v=${encodeURIComponent(theme.faviconUrl || theme.appIconUrl || "default")}`;
    if (el.getAttribute("href") !== next) el.setAttribute("href", next);
  });
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  for (const key of THEME_COLOR_FIELDS) {
    const value = HEX_RE.test(theme[key]) ? theme[key] : RACING_BLACK[key];
    root.style.setProperty(CSS_VAR_MAP[key], value);
  }
  applyBrandIcons(theme);
}

export function getCachedTheme(): Theme {
  try {
    const raw = localStorage.getItem(THEME_CACHE_KEY);
    if (!raw) return RACING_BLACK;
    const parsed = JSON.parse(raw);
    const merged: Theme = { ...RACING_BLACK, ...parsed, themeName: typeof parsed?.themeName === "string" ? parsed.themeName.slice(0, 50) : RACING_BLACK.themeName, salesMode: typeof parsed?.salesMode === "string" && parsed.salesMode ? parsed.salesMode : (RACING_BLACK.salesMode || "retail"), signupEnabled: typeof parsed?.signupEnabled === "boolean" ? parsed.signupEnabled : false, autoUpdateEnabled: typeof parsed?.autoUpdateEnabled === "boolean" ? parsed.autoUpdateEnabled : false, currency: typeof parsed?.currency === "string" && /^[A-Za-z]{3}$/.test(parsed.currency) ? parsed.currency.toUpperCase() : RACING_BLACK.currency, currencySymbol: typeof parsed?.currencySymbol === "string" && parsed.currencySymbol ? parsed.currencySymbol : RACING_BLACK.currencySymbol, countryCode: typeof parsed?.countryCode === "string" && parsed.countryCode ? parsed.countryCode : RACING_BLACK.countryCode };
    for (const key of THEME_COLOR_FIELDS) {
      if (typeof parsed?.[key] !== "string" || !HEX_RE.test(parsed[key])) merged[key] = RACING_BLACK[key];
    }
    return merged;
  } catch {
    return RACING_BLACK;
  }
}

export const THEME_CHANGE_EVENT = "bill-in-theme-change";

export function cacheTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage failures
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function formatCurrency(value: string | number, currency: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD" }).format(0);
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: currency || "USD" }).format(amount);
  } catch {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "USD" }).format(amount);
  }
}

export async function fetchTheme(): Promise<Theme> {
  const res = await fetch("/api/settings/theme");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  const theme: Theme = {
    ...RACING_BLACK,
    themeName: typeof data.themeName === "string" && data.themeName ? data.themeName.slice(0, 50) : RACING_BLACK.themeName,
    appName: typeof data.appName === "string" && data.appName ? data.appName.slice(0, 100) : RACING_BLACK.appName,
    salesMode: typeof data.salesMode === "string" && data.salesMode ? data.salesMode : (RACING_BLACK.salesMode || "retail"),
    signupEnabled: !!data.signupEnabled,
    autoUpdateEnabled: !!data.autoUpdateEnabled,
    currency: typeof data.currency === "string" && /^[A-Za-z]{3}$/.test(data.currency) ? data.currency.toUpperCase() : RACING_BLACK.currency,
    currencySymbol: typeof data.currencySymbol === "string" && data.currencySymbol ? data.currencySymbol : RACING_BLACK.currencySymbol,
    countryCode: typeof data.countryCode === "string" && data.countryCode ? data.countryCode : RACING_BLACK.countryCode,
    invoiceHeaderColor: typeof data.invoiceHeaderColor === "string" && HEX_RE.test(data.invoiceHeaderColor) ? data.invoiceHeaderColor : RACING_BLACK.invoiceHeaderColor,
    invoiceAccentColor: typeof data.invoiceAccentColor === "string" && HEX_RE.test(data.invoiceAccentColor) ? data.invoiceAccentColor : RACING_BLACK.invoiceAccentColor,
    invoiceTextColor: typeof data.invoiceTextColor === "string" && HEX_RE.test(data.invoiceTextColor) ? data.invoiceTextColor : RACING_BLACK.invoiceTextColor,
    appIconUrl: typeof data.appIconUrl === "string" && data.appIconUrl ? data.appIconUrl : DEFAULT_APP_ICON,
    faviconUrl: typeof data.faviconUrl === "string" && data.faviconUrl ? data.faviconUrl : DEFAULT_FAVICON,
    appIconCustom: !!data.appIconCustom,
    faviconCustom: !!data.faviconCustom,
    printerWidthMm: Number.isInteger(Number(data.printerWidthMm)) && Number(data.printerWidthMm) >= 10 && Number(data.printerWidthMm) <= 500 ? Number(data.printerWidthMm) : 58,
  };
  for (const key of THEME_COLOR_FIELDS) {
    if (typeof data[key] === "string" && HEX_RE.test(data[key])) theme[key] = data[key];
  }
  for (const key of INVOICE_COLOR_FIELDS) {
    if (typeof data[key] === "string" && HEX_RE.test(data[key])) theme[key] = data[key];
  }
  return theme;
}

export async function saveTheme(token: string | null, theme: Theme): Promise<Theme> {
  const res = await fetch("/api/settings/theme", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token || ""}` },
    body: JSON.stringify(theme),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return { ...theme, ...data };
}
