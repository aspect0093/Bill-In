import { useEffect, useState } from "react";
import Header from "../components/Header";
import { fetchTheme, getCachedTheme, saveTheme, type Theme } from "../lib/theme";
import { isSignupLocked, isSignupAllowed } from "../lib/authSettings";
import type { Me } from "../types";

export default function AuthSettings({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_settings");
  const [theme, setTheme] = useState<Theme>(() => getCachedTheme());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const locked = isSignupLocked(theme.salesMode);
  const allowed = isSignupAllowed(theme);
  const disabled = locked || !canManage || saving;

  useEffect(() => {
    let cancelled = false;
    fetchTheme()
      .then(t => { if (!cancelled) setTheme(t); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const toggleSignup = async () => {
    if (disabled) return;
    setError("");
    setSaving(true);
    try {
      const next = !theme.signupEnabled;
      const saved = await saveTheme(localStorage.getItem("token"), { ...theme, signupEnabled: next } as any);
      setTheme({ ...theme, ...saved });
    } catch (err: any) {
      setError(err instanceof TypeError ? "Unable to connect. Please check your connection and try again." : err?.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Auth Settings</h1>
      {loading ? (
        <div className="max-w-2xl mx-auto bg-card border border-border rounded-lg p-4 space-y-3 animate-pulse" role="status" aria-label="Loading auth settings">
          <div className="h-5 w-40 rounded bg-muted" />
          <div className="h-3 w-72 max-w-full rounded bg-muted" />
          <div className="h-12 rounded bg-muted" />
        </div>
      ) : (
        <div className="max-w-2xl mx-auto">
          <div className="bg-card border border-border rounded-lg p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold leading-tight">Sign Up</h2>
                <p className="text-xs text-muted-foreground leading-snug">
                  Allow new users to create an account from the sign in screen.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!!theme.signupEnabled && !locked}
                aria-label="Toggle sign up"
                onClick={toggleSignup}
                disabled={disabled}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${theme.signupEnabled && !locked ? "bg-primary border-primary" : "bg-muted border-border"}`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${theme.signupEnabled && !locked ? "translate-x-5" : "translate-x-0.5"}`}
                />
              </button>
            </div>
            {locked && (
              <p className="mt-3 text-xs text-muted-foreground">
                Sign up is locked for this business type. Only sign in is available.
              </p>
            )}
            {!canManage && (
              <p className="mt-3 text-xs text-muted-foreground">
                You need the Manage Settings permission to change this.
              </p>
            )}
            {error && <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
