import { formatCurrency } from "./theme";

export const INR_FORMATTER = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatINR(value: string | number, currency = "INR") {
  return formatCurrency(value, currency);
}

export function currencySymbol(currency: string) {
  const code = (currency || "USD").toUpperCase();
  try {
    const parts = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(1);
    const sym = parts.find(p => p.type === "currency")?.value;
    return sym || code;
  } catch {
    return code;
  }
}

export function allCurrencies(): string[] {
  try {
    return (Intl as any).supportedValuesOf?.("currency") || ["USD", "EUR", "GBP", "INR", "JPY"];
  } catch {
    return ["USD", "EUR", "GBP", "INR", "JPY", "AUD", "CAD", "SGD", "AED", "PKR", "BDT", "LKR", "NGN", "KES", "CNY", "CHF", "SEK", "NOK", "DKK", "NZD", "ZAR", "BRL", "MXN", "TRY", "RUB", "KRW", "THB", "IDR", "MYR", "PHP", "VND", "HKD", "TWD"];
  }
}
