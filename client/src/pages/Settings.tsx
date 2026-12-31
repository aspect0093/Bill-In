import {
  useState,
  useEffect,
  useRef
} from "react";
import Header from "../components/Header";
import {
  applyTheme,
  cacheTheme,
  contrastColor,
  fetchTheme,
  getCachedTheme,
  HEX_RE,
  isValidTheme,
  saveTheme,
  THEME_COLOR_FIELDS,
  RACING_BLACK,
  DEFAULT_APP_ICON,
  DEFAULT_FAVICON,
  type Theme,
  type ThemeColorKey
} from "../lib/theme";
import type { Me } from "../types";
import { currencySymbol } from "../lib/format";

export default function Settings({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_settings");
  const [theme, setTheme] = useState<Theme>(() => getCachedTheme());
  const [savedTheme, setSavedTheme] = useState<Theme>(() => getCachedTheme());
  const [loading, setLoading] = useState(true);
  const [serverVersion, setServerVersion] = useState("...");
  const [saving, setSaving] = useState(false);
  const [themeError, setThemeError] = useState("");
  const [themeStatus, setThemeStatus] = useState("");
  const [currencyError, setCurrencyError] = useState("");
  const [currencyStatus, setCurrencyStatus] = useState("");
  const [countryError, setCountryError] = useState("");
  const [countryStatus, setCountryStatus] = useState("");
  const [savingTheme, setSavingTheme] = useState(false);
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [savingCountry, setSavingCountry] = useState(false);
  const [savingAppName, setSavingAppName] = useState(false);
  const [appNameError, setAppNameError] = useState("");
  const [appNameStatus, setAppNameStatus] = useState("");
  const [savingPrinter, setSavingPrinter] = useState(false);
  const [printerError, setPrinterError] = useState("");
  const [printerStatus, setPrinterStatus] = useState("");
  const [savingBrand, setSavingBrand] = useState<"" | "icon" | "favicon">("");
  const [savingAutoUpdate, setSavingAutoUpdate] = useState(false);
  const [autoUpdateError, setAutoUpdateError] = useState("");
  const [resettingBrand, setResettingBrand] = useState<"" | "icon" | "favicon">("");
  const [brandError, setBrandError] = useState("");
  const [brandStatus, setBrandStatus] = useState("");
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const faviconInputRef = useRef<HTMLInputElement | null>(null);

  const applyBrandResult = (data: any) => {
    setTheme(prev => ({ ...prev, ...data }));
    setSavedTheme(prev => ({ ...prev, ...data }));
    cacheTheme({ ...getCachedTheme(), ...data });
  };

  const uploadBrand = async (kind: "icon" | "favicon", file: File | null) => {
    if (!canManage || !file || savingBrand) return;
    setBrandError("");
    setBrandStatus("");
    if (!file.type.startsWith("image/")) { setBrandError("Please choose an image file."); return; }
    if (file.size > 50 * 1024 * 1024) { setBrandError("Image must be 50 MB or smaller."); return; }
    setSavingBrand(kind);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const r = await fetch(`/api/settings/brand/${kind}`, { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setBrandError(d.error || "Upload failed."); return; }
      applyBrandResult(d);
      setBrandStatus(kind === "icon" ? "App icon updated." : "Favicon updated.");
    } catch {
      setBrandError("Unable to connect. Please check your connection and try again.");
    } finally {
      setSavingBrand("");
    }
  };

  const savePrinterOnly = async () => {
    if (!canManage || savingPrinter) return;
    setPrinterError("");
    setPrinterStatus("");
    const widthMm = Number(theme.printerWidthMm);
    if (!Number.isInteger(widthMm) || widthMm < 10 || widthMm > 500) {
      setPrinterError("Printer width must be a whole number between 10 and 500 mm.");
      return;
    }
    setSavingPrinter(true);
    try {
      const saved = await saveTheme(localStorage.getItem("token"), { printerWidthMm: widthMm } as any);
      const normalized: Theme = { ...theme, ...saved };
      setTheme(normalized);
      setSavedTheme(normalized);
      cacheTheme(normalized);
      setPrinterStatus("Printer width saved.");
    } catch (err: any) {
      setPrinterError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong.");
    } finally {
      setSavingPrinter(false);
    }
  };

  const resetBrand = async (kind: "icon" | "favicon") => {
    if (!canManage || savingBrand) return;
    setBrandError("");
    setBrandStatus("");
    setSavingBrand(kind);
    setResettingBrand(kind);
    try {
      const r = await fetch(`/api/settings/brand/${kind}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setBrandError(d.error || "Reset failed."); return; }
      applyBrandResult(d);
      setBrandStatus(kind === "icon" ? "App icon reset to default." : "Favicon reset to default.");
    } catch {
      setBrandError("Unable to connect. Please check your connection and try again.");
    } finally {
      setSavingBrand("");
      setResettingBrand("");
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchTheme()
      .then(t => {
        if (cancelled) return;
        setTheme(t);
        setSavedTheme(t);
        applyTheme(t);
        cacheTheme(t);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { applyTheme(theme); }, [theme]);
  const toggleAutoUpdate = async () => {
    if (!canManage || savingAutoUpdate) return;
    setAutoUpdateError("");
    setSavingAutoUpdate(true);
    try {
      const next = !theme.autoUpdateEnabled;
      const saved = await saveTheme(localStorage.getItem("token"), { ...theme, autoUpdateEnabled: next } as any);
      setTheme(prev => ({ ...prev, ...saved }));
      setSavedTheme(prev => ({ ...prev, ...saved }));
      cacheTheme({ ...getCachedTheme(), ...saved });
    } catch (err: any) {
      setAutoUpdateError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong.");
    } finally {
      setSavingAutoUpdate(false);
    }
  };
  useEffect(() => {
    let cancelled = false;
    fetch("/api/version")
      .then(r => r.json())
      .then(d => { if (!cancelled) setServerVersion(d.version || "unknown"); })
      .catch(() => { if (!cancelled) setServerVersion("unknown"); });
    return () => { cancelled = true; };
  }, []);

  const themeValid = isValidTheme(theme);
  const dirty = JSON.stringify(theme) !== JSON.stringify(savedTheme);

  const setField = (key: ThemeColorKey, value: string) => {
    setThemeError("");
    setThemeStatus("");
    setTheme(prev => {
      const next: Theme = { ...prev, themeName: "Custom", [key]: value };
      if (key === "primaryColor" && HEX_RE.test(value)) next.primaryForegroundColor = contrastColor(value);
      return next;
    });
  };

  const applyPreset = (preset: Theme) => {
    if (savingTheme || savingCurrency) return;
    setThemeError("");
    setThemeStatus("");
    setTheme({ ...preset });
  };

  const resetToDefault = () => {
    if (savingTheme || savingCurrency) return;
    setThemeError("");
    setThemeStatus("");
    setTheme({ ...RACING_BLACK });
  };

  const saveThemeOnly = async () => {
    if (!canManage || savingTheme) return;
    setThemeError("");
    setThemeStatus("");
    if (!isValidTheme(theme)) {
      setThemeError("Please enter valid hex colors (for example #ff4500) for all fields.");
      return;
    }
    setSavingTheme(true);
    try {
      const payload: any = { themeName: theme.themeName };
      for (const f of THEME_COLOR_FIELDS) payload[f] = theme[f];
      const saved = await saveTheme(localStorage.getItem("token"), payload);
      const normalized: Theme = { ...theme, ...saved };
      setTheme(normalized);
      setSavedTheme(normalized);
      applyTheme(normalized);
      cacheTheme(normalized);
      setThemeStatus("Theme saved.");
    } catch (err: any) {
      setThemeError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong. Please try again.");
    } finally {
      setSavingTheme(false);
    }
  };

  const saveCurrencyOnly = async () => {
    if (!canManage || savingCurrency) return;
    setCurrencyError("");
    setCurrencyStatus("");
    if (!/^[A-Za-z]{3}$/.test(theme.currency || "")) {
      setCurrencyError("Currency must be a 3-letter code (for example USD, INR, EUR).");
      return;
    }
    if (!theme.currencySymbol.trim()) {
      setCurrencyError("Please provide a currency symbol.");
      return;
    }
    setSavingCurrency(true);
    try {
      const saved = await saveTheme(localStorage.getItem("token"), { currency: theme.currency, currencySymbol: theme.currencySymbol });
      const normalized: Theme = { ...theme, ...saved };
      setTheme(normalized);
      setSavedTheme(normalized);
      cacheTheme(normalized);
      setCurrencyStatus("Currency saved.");
    } catch (err: any) {
      setCurrencyError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong. Please try again.");
    } finally {
      setSavingCurrency(false);
    }
  };

  const saveCountryOnly = async () => {
    if (!canManage || savingCountry) return;
    setCountryError("");
    setCountryStatus("");
    const cc = String(theme.countryCode || "").trim();
    if (!/^\+\d{1,4}$/.test(cc)) {
      setCountryError("Country code must be like +91, +1, +44.");
      return;
    }
    setSavingCountry(true);
    try {
      const saved = await saveTheme(localStorage.getItem("token"), { countryCode: cc });
      const normalized: Theme = { ...theme, ...saved };
      setTheme(normalized);
      setSavedTheme(normalized);
      cacheTheme(normalized);
      setCountryStatus("Country code saved.");
    } catch (err: any) {
      setCountryError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong. Please try again.");
    } finally {
      setSavingCountry(false);
    }
  };

  const saveAppNameOnly = async () => {
    if (!canManage || savingAppName) return;
    setAppNameError("");
    setAppNameStatus("");
    const appName = String(theme.appName || "").trim();
    if (!appName) {
      setAppNameError("Please enter an app name.");
      return;
    }
    if (appName.length > 100) {
      setAppNameError("App name must be 100 characters or less.");
      return;
    }
    setSavingAppName(true);
    try {
      const saved = await saveTheme(localStorage.getItem("token"), { appName });
      const normalized: Theme = { ...theme, ...saved };
      setTheme(normalized);
      setSavedTheme(normalized);
      applyTheme(normalized);
      cacheTheme(normalized);
      setAppNameStatus("App name saved.");
    } catch (err: any) {
      setAppNameError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong.");
    } finally {
      setSavingAppName(false);
    }
  };

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Settings</h1>
      {loading ? (
        <div className="max-w-2xl mx-auto bg-card border border-border rounded-lg p-4 space-y-3 animate-pulse" role="status" aria-label="Loading settings">
          <div className="h-5 w-32 rounded bg-muted" />
          <div className="h-3 w-64 max-w-full rounded bg-muted" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-14 rounded-lg bg-muted" />)}
          </div>
          <div className="h-28 rounded-lg bg-muted" />
        </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">App Name</h2>
                <p className="text-xs text-muted-foreground">The name of your business shown on invoices and throughout the app.</p>
              </div>
              <div className="flex gap-3 items-end">
                <div className="flex-1">
                  <label className="block text-xs text-muted-foreground mb-1">Name</label>
                  <input
                    aria-label="App name"
                    value={theme.appName}
                    onChange={e => { setAppNameError(""); setAppNameStatus(""); setTheme(prev => ({ ...prev, appName: e.target.value })); }}
                    maxLength={100}
                    disabled={!canManage || savingAppName}
                    className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                    placeholder="Bill-In"
                  />
                </div>
                <button
                  type="button"
                  onClick={saveAppNameOnly}
                  disabled={!canManage || savingAppName}
                  className="bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-60"
                >{savingAppName ? "Saving..." : "Save"}</button>
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change the app name.</p>}
              {appNameError && <p className="text-sm text-red-400" role="alert">{appNameError}</p>}
              {appNameStatus && <p className="text-sm text-green-400" role="status">{appNameStatus}</p>}
            </div>

            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">App Icon & Favicon</h2>
                <p className="text-xs text-muted-foreground">Shown in the browser tab and when the app is installed. The originals are always kept; uploads are stored separately and a new upload replaces the old uploaded file. Up to 50 MB.</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
                  <img src={theme.appIconUrl || DEFAULT_APP_ICON} alt="App icon preview" className="h-full w-full object-contain" />
                  {savingBrand === "icon" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/75" role="status" aria-label="Uploading app icon">
                      <span className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary" />
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">App Icon</div>
                  <div className="text-xs text-muted-foreground">{theme.appIconCustom ? "Custom icon" : "Default icon"} · Square image works best</div>
                </div>
                <input
                  ref={iconInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => { const f = e.target.files?.[0] || null; e.target.value = ""; uploadBrand("icon", f); }}
                  disabled={!canManage || !!savingBrand}
                />
                <button type="button" onClick={() => iconInputRef.current?.click()} disabled={!canManage || !!savingBrand} className="shrink-0 rounded border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{savingBrand === "icon" && resettingBrand !== "icon" ? "Uploading..." : "Upload"}</button>
                <button type="button" onClick={() => resetBrand("icon")} disabled={!canManage || !!savingBrand || !theme.appIconCustom} className="shrink-0 rounded border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{resettingBrand === "icon" ? "Resetting..." : "Reset"}</button>
              </div>
              <div className="flex items-center gap-3">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
                  <img src={theme.faviconUrl || DEFAULT_FAVICON} alt="Favicon preview" className="h-full w-full object-contain" />
                  {savingBrand === "favicon" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/75" role="status" aria-label="Uploading favicon">
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary" />
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">Favicon</div>
                  <div className="text-xs text-muted-foreground">{theme.faviconCustom ? "Custom favicon" : "Default favicon"} · Small square image</div>
                </div>
                <input
                  ref={faviconInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => { const f = e.target.files?.[0] || null; e.target.value = ""; uploadBrand("favicon", f); }}
                  disabled={!canManage || !!savingBrand}
                />
                <button type="button" onClick={() => faviconInputRef.current?.click()} disabled={!canManage || !!savingBrand} className="shrink-0 rounded border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{savingBrand === "favicon" && resettingBrand !== "favicon" ? "Uploading..." : "Upload"}</button>
                <button type="button" onClick={() => resetBrand("favicon")} disabled={!canManage || !!savingBrand || !theme.faviconCustom} className="shrink-0 rounded border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{resettingBrand === "favicon" ? "Resetting..." : "Reset"}</button>
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change the app icon or favicon.</p>}
              {brandError && <p className="text-sm text-red-400" role="alert">{brandError}</p>}
              {brandStatus && <p className="text-sm text-green-400" role="status">{brandStatus}</p>}
            </div>

            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Country Code</h2>
                <p className="text-xs text-muted-foreground">Default country code used in signup phone numbers. Enter like +91, +1, +44.</p>
              </div>
              <div className="flex gap-3 items-end">
                <div className="flex-1">
                  <label className="block text-xs text-muted-foreground mb-1">Code</label>
                  <input
                    aria-label="Country code"
                    value={theme.countryCode}
                    onChange={e => { setCountryError(""); setCountryStatus(""); setTheme(prev => ({ ...prev, countryCode: e.target.value })); }}
                    maxLength={8}
                    disabled={!canManage || savingCountry}
                    className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                    placeholder="+91"
                  />
                </div>
                <button
                  type="button"
                  onClick={saveCountryOnly}
                  disabled={!canManage || savingCountry}
                  className="bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-60"
                >{savingCountry ? "Saving..." : "Save"}</button>
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change the country code.</p>}
              {countryError && <p className="text-sm text-red-400" role="alert">{countryError}</p>}
              {countryStatus && <p className="text-sm text-green-400" role="status">{countryStatus}</p>}
            </div>

            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Sales Mode</h2>
                <p className="text-xs text-muted-foreground">The sales mode for this app. Only Retail is available right now.</p>
              </div>
              <div className="flex items-center justify-between rounded border border-border bg-background px-3 py-2">
                <span className="text-sm font-medium capitalize">{theme.salesMode || "retail"}</span>
                <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">Locked</span>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Currency</h2>
                <p className="text-xs text-muted-foreground">Used to format product prices throughout the app.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">ISO Code</label>
                  <input
                    aria-label="Currency ISO code"
                    value={theme.currency}
                    onChange={e => { setCurrencyError(""); setCurrencyStatus(""); setTheme(prev => ({ ...prev, currency: e.target.value.toUpperCase().slice(0, 3) })); }}
                    maxLength={3}
                    disabled={!canManage || saving}
                    className="w-full border border-border rounded p-2 bg-background text-sm uppercase disabled:opacity-60"
                    placeholder="USD"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Symbol</label>
                  <input
                    aria-label="Currency symbol"
                    value={theme.currencySymbol}
                    onChange={e => { setCurrencyError(""); setCurrencyStatus(""); setTheme(prev => ({ ...prev, currencySymbol: e.target.value })); }}
                    maxLength={8}
                    disabled={!canManage || saving}
                    className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                    placeholder="$"
                  />
                </div>
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change the currency.</p>}
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={saveCurrencyOnly}
                  disabled={!canManage || savingCurrency || !/^[A-Za-z]{3}$/.test(theme.currency || "")}
                  className="flex-1 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
                >{savingCurrency ? "Saving..." : "Save Currency"}</button>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div>
                <h2 className="text-lg font-semibold">Printer</h2>
                <p className="text-xs text-muted-foreground">Paper width in millimetres for printing invoices. Default is 58 mm (receipt printer). Use 210 for A4, 216 for Letter.</p>
              </div>
              <div className="flex gap-3 items-end">
                <div className="flex-1">
                  <label htmlFor="printer-width" className="block text-xs text-muted-foreground mb-1">Width (mm)</label>
                  <input
                    id="printer-width"
                    aria-label="Printer width in millimetres"
                    type="number"
                    min={10}
                    max={500}
                    step={1}
                    value={theme.printerWidthMm ?? 58}
                    onChange={e => { setPrinterError(""); setPrinterStatus(""); setTheme(prev => ({ ...prev, printerWidthMm: e.target.value === "" ? 0 : Number(e.target.value) })); }}
                    disabled={!canManage || savingPrinter}
                    className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                    placeholder="58"
                  />
                </div>
                <button
                  type="button"
                  onClick={savePrinterOnly}
                  disabled={!canManage || savingPrinter}
                  className="bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-60"
                >{savingPrinter ? "Saving..." : "Save"}</button>
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change the printer width.</p>}
              {printerError && <p className="text-sm text-red-400" role="alert">{printerError}</p>}
              {printerStatus && <p className="text-sm text-green-400" role="status">{printerStatus}</p>}
            </div>
          </div>
      )}
      <div className="bg-card border border-border rounded-lg p-4 space-y-3 mt-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-tight">Auto Update</h2>
            <p className="text-xs text-muted-foreground leading-snug">Check for new versions and show an update notice on the dashboard.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!!theme.autoUpdateEnabled}
            aria-label="Toggle auto update"
            onClick={toggleAutoUpdate}
            disabled={!canManage || savingAutoUpdate}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${theme.autoUpdateEnabled ? "bg-primary border-primary" : "bg-muted border-border"}`}
          >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${theme.autoUpdateEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
          </button>
        </div>
        {!canManage && <p className="text-xs text-muted-foreground">You need the Manage Settings permission to change this.</p>}
        {autoUpdateError && <p className="text-sm text-red-400" role="alert">{autoUpdateError}</p>}
      </div>
      <div className="bg-card border border-border rounded-lg p-4 space-y-2 mt-4">
        <h2 className="text-lg font-semibold">Version</h2>
        <div className="flex justify-between text-sm">
          <span>Web version</span>
          <span className="font-mono">{__APP_VERSION__}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>Server version</span>
          <span className="font-mono">{serverVersion}</span>
        </div>
      </div>
    </>
  );
}
