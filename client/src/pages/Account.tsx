import {
  useState,
  useEffect
} from "react";
import Sheet from "../components/Sheet";
import Header from "../components/Header";
import {
  type Role
} from "../lib/roles";
import {
  getCachedTheme
} from "../lib/theme";
import type { Me } from "../types";
import UserAvatar from "../components/UserAvatar";

export default function Account({ me, onLogout, onProfileUpdate }: { me: Me | null; onLogout: () => void; onProfileUpdate: (patch: Partial<Me>) => void }) {
  const countryCode = getCachedTheme().countryCode || "+91";
  const [showSignOut, setShowSignOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [signOutLoading, setSignOutLoading] = useState(false);
  const [nameValue, setNameValue] = useState(me?.name || "");
  const [savingName, setSavingName] = useState(false);
  const [emailValue, setEmailValue] = useState("");
  const [phoneValue, setPhoneValue] = useState("");
  const [oldPasswordValue, setOldPasswordValue] = useState("");
  const [newPasswordValue, setNewPasswordValue] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [messages, setMessages] = useState<Record<string, { error?: string; status?: string }>>({});
  const [pendingOtp, setPendingOtp] = useState<null | { field: "email" | "phone"; target: string; sentTo: string; expiresAt: number }>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpSending, setOtpSending] = useState<"" | "email" | "phone">("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldownUntil, setOtpCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const rows = [
    { label: "Email", value: me?.email || "—" },
    { label: "Phone", value: me?.phone || "—" },
  ];
  const otpBusy = !!otpSending || otpVerifying;
  const secondsLeft = pendingOtp ? Math.max(0, Math.ceil((pendingOtp.expiresAt - now) / 1000)) : 0;
  const mmss = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const cooldownLeft = Math.max(0, Math.ceil((otpCooldownUntil - now) / 1000));
  const cooldownText = `${Math.floor(cooldownLeft / 60)}:${String(cooldownLeft % 60).padStart(2, "0")}`;
  const passwordRules = [
    { ok: newPasswordValue.length >= 8, label: "8+ chars" },
    { ok: /[A-Z]/.test(newPasswordValue), label: "Uppercase" },
    { ok: /[a-z]/.test(newPasswordValue), label: "Lowercase" },
    { ok: /\d/.test(newPasswordValue), label: "Number" },
    { ok: /[^A-Za-z0-9]/.test(newPasswordValue), label: "Special" },
  ];
  const passwordScore = passwordRules.filter(r => r.ok).length;
  const passwordStrong = passwordScore === 5;

  useEffect(() => {
    setNameValue(me?.name || "");
    setEmailValue("");
    setPhoneValue("");
  }, [me?.name, me?.email, me?.phone, countryCode]);

  useEffect(() => {
    if (!pendingOtp) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [pendingOtp]);

  const setMsg = (field: string, value: { error?: string; status?: string }) => {
    setMessages(prev => ({ ...prev, [field]: value }));
  };

  const requestOtp = async (field: "email" | "phone") => {
    if (otpBusy) return;
    let payload: any = {};
    let target = "";
    if (field === "email") {
      const value = emailValue.trim();
      if (!value) { setMsg("email", { error: "Please enter an email address." }); return; }
      payload = { email: value };
      target = value.toLowerCase();
    } else {
      const local = phoneValue.trim();
      if (!local) { setMsg("phone", { error: "Please enter a phone number." }); return; }
      target = local.startsWith("+") ? local : `${countryCode} ${local}`;
      payload = { phone: target };
    }
    setMsg(field, {});
    setOtpSending(field);
    try {
      const r = await fetch(`/api/account/${field}/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (d.retryAfterSeconds) setOtpCooldownUntil(Date.now() + Number(d.retryAfterSeconds) * 1000);
        setMsg(field, { error: d.error || "Could not send the code. Please try again." });
        return;
      }
      setPendingOtp({
        field,
        target,
        sentTo: d.sentTo || target,
        expiresAt: Date.now() + (Number(d.expiresInSeconds) || 600) * 1000,
      });
      setOtpCooldownUntil(Date.now() + (Number(d.resendAfterSeconds) || 60) * 1000);
      setOtpInput("");
    } catch {
      setMsg(field, { error: "Unable to connect. Please check your connection and try again." });
    } finally {
      setOtpSending("");
    }
  };

  const verifyOtp = async (field: "email" | "phone") => {
    if (!pendingOtp || pendingOtp.field !== field || otpBusy) return;
    if (secondsLeft <= 0) { setMsg(field, { error: "Code expired. Request a new code." }); return; }
    const code = otpInput.trim();
    if (!/^\d{6}$/.test(code)) { setMsg(field, { error: "Enter the 6-digit code." }); return; }
    setMsg(field, {});
    setOtpVerifying(true);
    try {
      const payload = field === "email" ? { email: pendingOtp.target } : { phone: pendingOtp.target };
      const r = await fetch(`/api/account/${field}/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ ...payload, code }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg(field, { error: d.error || "Could not verify the code. Please try again." });
        return;
      }
      if (field === "email") {
        setEmailValue("");
        onProfileUpdate({ email: d.email });
        setMsg("email", { status: "Email updated." });
      } else {
        setPhoneValue("");
        onProfileUpdate({ phone: d.phone });
        setMsg("phone", { status: "Phone number updated." });
      }
      setPendingOtp(null);
      setOtpCooldownUntil(0);
      setOtpInput("");
    } catch {
      setMsg(field, { error: "Unable to connect. Please check your connection and try again." });
    } finally {
      setOtpVerifying(false);
    }
  };

  const cancelOtp = () => {
    if (otpBusy) return;
    setPendingOtp(null);
    setOtpCooldownUntil(0);
    setOtpInput("");
    setMessages(prev => {
      const next = { ...prev };
      if (next.email?.error) next.email = {};
      if (next.phone?.error) next.phone = {};
      return next;
    });
  };

  const saveName = async () => {
    if (savingName || otpBusy) return;
    const cleanName = nameValue.trim();
    if (!cleanName) { setMsg("name", { error: "Please enter your name." }); return; }
    if (cleanName.length > 100) { setMsg("name", { error: "Name must be 100 characters or fewer." }); return; }
    if (cleanName === (me?.name || "")) { setMsg("name", { error: "This is already your name." }); return; }
    setMsg("name", {});
    setSavingName(true);
    try {
      const r = await fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ name: cleanName }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg("name", { error: d.error || "Something went wrong. Please try again." });
        return;
      }
      setNameValue(d.name || cleanName);
      onProfileUpdate({ name: d.name || cleanName });
      setMsg("name", { status: "Name updated." });
    } catch {
      setMsg("name", { error: "Unable to connect. Please check your connection and try again." });
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async () => {
    if (savingPassword || otpBusy) return;
    if (!oldPasswordValue) { setMsg("password", { error: "Please enter your current password." }); return; }
    if (!passwordStrong) { setMsg("password", { error: "New password must be 8+ characters with uppercase, lowercase, number, and symbol." }); return; }
    setMsg("password", {});
    setSavingPassword(true);
    try {
      const r = await fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ currentPassword: oldPasswordValue, password: newPasswordValue }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg("password", { error: d.error || "Something went wrong. Please try again." });
        return;
      }
      setOldPasswordValue("");
      setNewPasswordValue("");
      setMsg("password", { status: "Password updated." });
    } catch {
      setMsg("password", { error: "Unable to connect. Please check your connection and try again." });
    } finally {
      setSavingPassword(false);
    }
  };

  const closeSignOut = () => {
    if (signOutLoading) return;
    setShowSignOut(false);
    setSignOutError("");
  };
  const openSignOut = () => {
    setSignOutError("");
    setShowSignOut(true);
  };
  const signOutThisDevice = () => {
    if (signOutLoading) return;
    setShowSignOut(false);
    setSignOutError("");
    onLogout();
  };
  const signOutAllDevices = async () => {
    if (signOutLoading) return;
    setSignOutError("");
    setSignOutLoading(true);
    try {
      const r = await fetch("/api/auth/logout-all", { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      if (!r.ok && r.status !== 401) {
        const d = await r.json().catch(() => ({}));
        setSignOutError(d.error || "Could not sign out of all devices. Please try again.");
        return;
      }
      setShowSignOut(false);
      onLogout();
    } catch {
      setSignOutError("Unable to connect. Please check your connection and try again.");
    } finally {
      setSignOutLoading(false);
    }
  };

  const otpBlock = (field: "email" | "phone") => (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          id={`account-otp-${field}`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={otpInput}
          onChange={e => { setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6)); setMsg(field, {}); }}
          maxLength={6}
          disabled={otpVerifying}
          className="w-full min-w-0 border border-border rounded p-2 bg-background text-sm tracking-widest disabled:opacity-60"
          placeholder="6-digit code"
        />
        <button
          type="button"
          onClick={() => verifyOtp(field)}
          disabled={otpVerifying || otpSending === field || secondsLeft <= 0 || otpInput.length !== 6}
          className="shrink-0 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
        >{otpVerifying ? "Verifying..." : "Verify"}</button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {secondsLeft > 0
          ? `Code sent to ${pendingOtp?.sentTo}. Valid for ${mmss}.`
          : "Code expired. Request a new code."}
      </p>
      <div className="flex gap-3">
        <button type="button" onClick={() => requestOtp(field)} disabled={otpBusy || cooldownLeft > 0} className="text-xs font-semibold text-primary hover:underline disabled:opacity-50">
          {otpSending === field ? "Sending..." : cooldownLeft > 0 ? `Resend in ${cooldownText}` : "Resend code"}
        </button>
        <button type="button" onClick={cancelOtp} disabled={otpBusy} className="text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">Cancel</button>
      </div>
    </div>
  );

  return (
    <>
      <Header showBack showMenu={false} />
      <h1 className="text-2xl font-bold mb-4 text-center">Account</h1>
      <div className="relative z-10 mx-auto flex flex-col items-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-background">
          <UserAvatar name={me?.name || me?.email || "User"} size={78} />
        </span>
        <div className="mt-2 flex max-w-xs flex-wrap items-center justify-center gap-2">
          <p className="break-words text-center text-lg font-semibold">{me?.name || me?.email || "User"}</p>
          {me?.role && (
            <span
              className="inline-block shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize"
              style={{ backgroundColor: me.roleColor || "#ff4500", color: me.roleTextColor || "#ffffff" }}
            >
              {me.role}
            </span>
          )}
        </div>
      </div>
      <div className="mx-auto mt-4 max-w-md space-y-4">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
            {rows.map(r => (
              <div key={r.label} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="text-muted-foreground shrink-0">{r.label}</span>
                <span className="font-medium text-right break-words min-w-0 capitalize">{r.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-4 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Change Account Details</h2>
            <p className="text-xs text-muted-foreground">Email and phone changes need a 6-digit code. The code is valid for 10 minutes.</p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-name" className="block text-xs text-muted-foreground">Change name</label>
            <div className="flex gap-2">
              <input
                id="account-name"
                type="text"
                autoComplete="name"
                value={nameValue}
                onChange={e => { setNameValue(e.target.value); setMsg("name", {}); }}
                maxLength={100}
                disabled={savingName || otpBusy || savingPassword}
                className="w-full min-w-0 border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                placeholder="Your name"
              />
              <button
                type="button"
                onClick={saveName}
                disabled={savingName || otpBusy || savingPassword || !nameValue.trim()}
                className="shrink-0 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
              >{savingName ? "Saving..." : "Save name"}</button>
            </div>
            {messages.name?.error && <p className="text-xs text-red-400" role="alert">{messages.name.error}</p>}
            {messages.name?.status && <p className="text-xs text-green-400" role="status">{messages.name.status}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-email" className="block text-xs text-muted-foreground">Change email</label>
            {pendingOtp?.field === "email" ? (
              otpBlock("email")
            ) : (
              <div className="flex gap-2">
                <input
                  id="account-email"
                  type="email"
                  autoComplete="email"
                  value={emailValue}
                  onChange={e => { setEmailValue(e.target.value); setMsg("email", {}); }}
                  maxLength={254}
                  disabled={otpBusy || savingPassword}
                  className="w-full min-w-0 border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                  placeholder="name@example.com"
                />
                <button
                  type="button"
                  onClick={() => requestOtp("email")}
                  disabled={otpBusy || savingPassword || !emailValue.trim()}
                  className="shrink-0 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
                >{otpSending === "email" ? "Sending..." : "Send code"}</button>
              </div>
            )}
            {messages.email?.error && <p className="text-xs text-red-400" role="alert">{messages.email.error}</p>}
            {messages.email?.status && <p className="text-xs text-green-400" role="status">{messages.email.status}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-phone" className="block text-xs text-muted-foreground">Change phone number</label>
            {pendingOtp?.field === "phone" ? (
              otpBlock("phone")
            ) : (
              <div className="flex gap-2">
                <div className="flex flex-1 items-center gap-1 min-w-0">
                  <span className="shrink-0 rounded border border-border bg-muted px-2 py-2 text-sm text-muted-foreground">{countryCode}</span>
                  <input
                    id="account-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneValue}
                    onChange={e => { setPhoneValue(e.target.value); setMsg("phone", {}); }}
                    maxLength={14}
                    disabled={otpBusy || savingPassword}
                    className="w-full min-w-0 border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
                    placeholder="9876543210"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => requestOtp("phone")}
                  disabled={otpBusy || savingPassword || !phoneValue.trim()}
                  className="shrink-0 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
                >{otpSending === "phone" ? "Sending..." : "Send code"}</button>
              </div>
            )}
            {messages.phone?.error && <p className="text-xs text-red-400" role="alert">{messages.phone.error}</p>}
            {messages.phone?.status && <p className="text-xs text-green-400" role="status">{messages.phone.status}</p>}
          </div>

          <div className="space-y-2">
            <label htmlFor="account-current-password" className="block text-xs text-muted-foreground">Change password</label>
            <input
              id="account-current-password"
              type="password"
              autoComplete="current-password"
              value={oldPasswordValue}
              onChange={e => { setOldPasswordValue(e.target.value); setMsg("password", {}); }}
              maxLength={72}
              disabled={savingPassword || otpBusy}
              className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
              placeholder="Current password"
            />
            <div className="relative">
              <input
                id="account-password"
                type={showNewPw ? "text" : "password"}
                autoComplete="new-password"
                value={newPasswordValue}
                onChange={e => { setNewPasswordValue(e.target.value); setMsg("password", {}); }}
                maxLength={72}
                disabled={savingPassword || otpBusy}
                className="w-full border border-border rounded p-2 bg-background pr-10 text-sm disabled:opacity-60"
                placeholder="New password"
              />
              <button
                type="button"
                onClick={() => setShowNewPw(!showNewPw)}
                disabled={savingPassword || otpBusy}
                aria-label={showNewPw ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground disabled:opacity-60"
              >
                {showNewPw ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                )}
              </button>
            </div>
            {newPasswordValue.length > 0 && (
              <div className="space-y-1">
                <div className="h-1.5 w-full bg-muted rounded">
                  <div className="h-full rounded" style={{ width: `${passwordScore * 20}%`, background: "#ff4500" }} />
                </div>
                <ul className="text-xs text-muted-foreground grid grid-cols-2 gap-x-2">
                  {passwordRules.map(r => (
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
            <button
              type="button"
              onClick={savePassword}
              disabled={savingPassword || otpBusy || !oldPasswordValue || !newPasswordValue || !passwordStrong}
              className="w-full bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
            >{savingPassword ? "Saving..." : "Update password"}</button>
            {messages.password?.error && <p className="text-xs text-red-400" role="alert">{messages.password.error}</p>}
            {messages.password?.status && <p className="text-xs text-green-400" role="status">{messages.password.status}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={openSignOut}
          className="w-full rounded border border-red-400/60 bg-background px-3 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/10"
        >Sign out</button>
      </div>
      <Sheet open={showSignOut} onClose={closeSignOut} title="Sign out">
        <div className="space-y-3">
          <p className="text-sm">Choose how you want to sign out.</p>
          <button
            type="button"
            onClick={signOutThisDevice}
            disabled={signOutLoading}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-left hover:border-primary disabled:opacity-50"
          >
            <span className="block text-sm font-semibold">Sign out this device</span>
            <span className="block text-xs text-muted-foreground">Only this browser will be signed out.</span>
          </button>
          <button
            type="button"
            onClick={signOutAllDevices}
            disabled={signOutLoading}
            className="w-full rounded-lg border border-red-400/60 bg-background px-3 py-2.5 text-left hover:bg-red-500/10 disabled:opacity-50"
          >
            <span className="block text-sm font-semibold text-red-400">{signOutLoading ? "Signing out..." : "Sign out of all devices"}</span>
            <span className="block text-xs text-muted-foreground">Every device must sign in again.</span>
          </button>
          {signOutError && <p className="text-sm text-red-400" role="alert">{signOutError}</p>}
          <button type="button" onClick={closeSignOut} disabled={signOutLoading} className="w-full bg-muted rounded p-2 text-sm font-semibold disabled:opacity-50">Cancel</button>
        </div>
      </Sheet>
    </>
  );
}

