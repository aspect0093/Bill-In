import {
  useNavigate
} from "react-router-dom";
import {
  useState,
  useEffect
} from "react";
import {
  getCachedTheme,
  fetchTheme,
  THEME_CHANGE_EVENT
} from "../lib/theme";
import { isSignupAllowed } from "../lib/authSettings";

const AUTH_MSG = {
  invalidCredentials: "Invalid email or password. Please try again.",
  generic: "Something went wrong. Please try again.",
  network: "Unable to connect. Please check your connection and try again.",
};

export default function Login({ onLogin }: { onLogin: (t: string) => void }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [signupAllowed, setSignupAllowed] = useState(() => isSignupAllowed(getCachedTheme()));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCode, setPhoneCode] = useState(() => getCachedTheme().countryCode || "+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  useEffect(() => {
    let cancelled = false;
    const sync = () => setPhoneCode(getCachedTheme().countryCode || "+91");
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    fetchTheme()
      .then(t => {
        if (cancelled) return;
        if (t.countryCode) setPhoneCode(t.countryCode);
        setSignupAllowed(isSignupAllowed(t));
        if (!allowed) setMode("signin");
      })
      .catch(() => {});
    return () => { cancelled = true; window.removeEventListener(THEME_CHANGE_EVENT, sync); };
  }, []);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState<"signin" | "signup" | "checking" | null>(null);

  const signIn = async (loginId: string, loginPassword: string) => {
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: loginId, password: loginPassword }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) throw new Error(d.error || AUTH_MSG.invalidCredentials);
    return d.token as string;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (mode === "signin") {
      setLoading("signin");
      try {
        const token = await signIn(email, password);
        localStorage.setItem("token", token);
        onLogin(token);
        navigate("/manage", { replace: true });
      } catch (err: any) {
        setError(err instanceof TypeError ? AUTH_MSG.network : err?.message || AUTH_MSG.invalidCredentials);
        setLoading(null);
      }
    } else {
      setLoading("signup");
      try {
        const r = await fetch("/api/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, phone: `${phoneCode} ${phoneNumber}`.trim(), password }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || AUTH_MSG.generic);
        setLoading("checking");
        const token = await signIn(email, password);
        localStorage.setItem("token", token);
        onLogin(token);
        navigate("/manage", { replace: true });
      } catch (err: any) {
        setError(err instanceof TypeError ? AUTH_MSG.network : err?.message || AUTH_MSG.generic);
        setLoading(null);
      }
    }
  };

  const buttonLabel = loading === "signin" ? "Signing in..." : loading === "signup" ? "Creating account..." : loading === "checking" ? "Signing you in..." : mode === "signin" ? "Sign In" : "Sign Up";
  const disabled = !!loading || (mode === "signup" && !(name && email && phoneNumber && password && password.length>=8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password)));

  const switchMode = () => {
    if (loading || !signupAllowed) return;
    setError("");
    setMode(mode === "signin" ? "signup" : "signin");
  };

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={submit} className={`bg-card border border-border rounded-lg p-6 w-80 space-y-3 transition-opacity ${loading ? "opacity-90" : ""}`} aria-busy={!!loading}>
        <h1 className="text-xl font-bold text-center">{mode === "signin" ? "Sign In" : "Sign Up"}</h1>
        {mode === "signup" && <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Name" value={name} onChange={e=>setName(e.target.value)} maxLength={100} required disabled={!!loading} />}
        {mode === "signup" && (
          <div className="flex gap-2">
            <span
              className="flex w-16 shrink-0 items-center justify-center rounded border border-border bg-muted px-2 py-2 text-sm text-muted-foreground"
              title="Country code is set in Settings"
            >
              {phoneCode}
            </span>
            <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder="Phone number" value={phoneNumber} onChange={e=>setPhoneNumber(e.target.value)} maxLength={14} required disabled={!!loading} />
          </div>
        )}
        <input className="w-full border border-border rounded p-2 bg-background disabled:opacity-60" placeholder={mode === "signin" ? "Email or phone number" : "Email"} type={mode === "signin" ? "text" : "email"} autoComplete={mode === "signin" ? "username" : "email"} value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required disabled={!!loading} />
        <div className="relative">
          <input className="w-full border border-border rounded p-2 bg-background pr-10 disabled:opacity-60" placeholder="Password" type={showPw ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} maxLength={72} required disabled={!!loading} />
          <button type="button" onClick={() => setShowPw(!showPw)} disabled={!!loading} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
            {showPw ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            )}
          </button>
        </div>
        {mode === "signup" && password.length > 0 && (
          <div className="space-y-1">
            <div className="h-1.5 w-full bg-muted rounded">
              <div className="h-full rounded" style={{ width: `${Math.min(100, ( (/[a-z]/.test(password)?1:0)+(/[A-Z]/.test(password)?1:0)+(/\d/.test(password)?1:0)+(/[^A-Za-z0-9]/.test(password)?1:0)+(password.length>=8?1:0) ) * 20)}%`, background: "#ff4500" }} />
            </div>
            <ul className="text-xs text-muted-foreground grid grid-cols-2 gap-x-2">
              {[
                { ok: password.length>=8, label: "8+ chars" },
                { ok: /[A-Z]/.test(password), label: "Uppercase" },
                { ok: /[a-z]/.test(password), label: "Lowercase" },
                { ok: /\d/.test(password), label: "Number" },
                { ok: /[^A-Za-z0-9]/.test(password), label: "Special" },
              ].map(r => (
                <li key={r.label} className={`flex items-center gap-1 ${r.ok ? "text-green-400" : ""}`}>
                  {r.ok ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6L9 17l-5-5"/></svg>
                  ) : (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M18 6L6 18M6 6l12 12"/></svg>
                  )}
                  {r.label}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button className="w-full bg-primary text-primary-foreground rounded p-2 font-semibold disabled:opacity-50 flex items-center justify-center gap-2" type="submit" disabled={disabled}>
          {loading && <span className="inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" />}
          {buttonLabel}
        </button>
        {loading && <p className="text-center text-xs text-muted-foreground">{loading === "signup" ? "Creating your account, please wait..." : loading === "checking" ? "Account created! Signing you in..." : "Verifying your credentials..."}</p>}
        {error && <p className="text-center text-xs text-red-400" role="alert">{error}</p>}
        {signupAllowed && (
          <p className={`text-center text-xs text-muted-foreground ${loading ? "opacity-50 cursor-default" : "cursor-pointer"}`} onClick={switchMode}>
            {mode === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </p>
        )}
      </form>
    </div>
  );
}

