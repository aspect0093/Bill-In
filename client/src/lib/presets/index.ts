import type { Theme } from "../theme";

export const RACING_BLACK: Theme = {
  themeName: "Racing Black",
  appName: "Bill-In",
  primaryColor: "#ff4500",
  primaryForegroundColor: "#ffffff",
  backgroundColor: "#1a1a1a",
  foregroundColor: "#f5f5f5",
  cardColor: "#242424",
  mutedColor: "#2a2a2a",
  mutedForegroundColor: "#a3a3a3",
  borderColor: "#333333",
  currency: "USD",
  currencySymbol: "$",
  countryCode: "+91",
};

export const THEME_PRESETS: Theme[] = [
  RACING_BLACK,
  {
    themeName: "Midnight",
    appName: "Bill-In",
    primaryColor: "#4cc9f0",
    primaryForegroundColor: "#07131a",
    backgroundColor: "#0b1220",
    foregroundColor: "#e6f1ff",
    cardColor: "#111c2e",
    mutedColor: "#1a2940",
    mutedForegroundColor: "#9fb3c8",
    borderColor: "#22344d",
    currency: "USD",
    currencySymbol: "$",
    countryCode: "+91",
  },
  {
    themeName: "Forest",
    appName: "Bill-In",
    primaryColor: "#22c55e",
    primaryForegroundColor: "#04140b",
    backgroundColor: "#0c1510",
    foregroundColor: "#ecfdf3",
    cardColor: "#132019",
    mutedColor: "#1b2e23",
    mutedForegroundColor: "#a7c4b2",
    borderColor: "#254132",
    currency: "USD",
    currencySymbol: "$",
    countryCode: "+91",
  },
  {
    themeName: "Royal",
    appName: "Bill-In",
    primaryColor: "#b388ff",
    primaryForegroundColor: "#12061f",
    backgroundColor: "#120f1c",
    foregroundColor: "#f3efff",
    cardColor: "#1b162a",
    mutedColor: "#261f39",
    mutedForegroundColor: "#b9acd6",
    borderColor: "#352c4d",
    currency: "USD",
    currencySymbol: "$",
    countryCode: "+91",
  },
  {
    themeName: "Daylight",
    appName: "Bill-In",
    primaryColor: "#2563eb",
    primaryForegroundColor: "#ffffff",
    backgroundColor: "#f5f7fb",
    foregroundColor: "#111827",
    cardColor: "#ffffff",
    mutedColor: "#e5e7eb",
    mutedForegroundColor: "#4b5563",
    borderColor: "#d1d5db",
    currency: "USD",
    currencySymbol: "$",
    countryCode: "+91",
  },
];

export function resolveThemeName(theme: Theme): string {
  const match = THEME_PRESETS.find(p =>
    p.primaryColor === theme.primaryColor &&
    p.backgroundColor === theme.backgroundColor &&
    p.cardColor === theme.cardColor &&
    p.foregroundColor === theme.foregroundColor &&
    p.mutedColor === theme.mutedColor &&
    p.borderColor === theme.borderColor
  );
  return match ? match.themeName : "Custom";
}