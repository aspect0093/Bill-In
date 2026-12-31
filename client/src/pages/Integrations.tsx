import {
  useState,
  useEffect
} from "react";
import Sheet from "../components/Sheet";
import Header from "../components/Header";
import {
  IntegrationsSkeleton
} from "../components/skeletons";
import type { Me } from "../types";

type SmtpState = { configured: boolean; host?: string; port?: number; secure?: boolean; username?: string; fromEmail?: string; fromName?: string; hasPassword?: boolean };

export default function Integrations({ me }: { me: Me | null }) {
  const canManage = !!me?.permissions?.includes("manage_settings");
  const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
  const [search, setSearch] = useState("");
  const [smtp, setSmtp] = useState<SmtpState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [secure, setSecure] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadSmtp = async () => {
    setLoadError("");
    try {
      const r = await fetch("/api/integrations/smtp", { headers: authHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error("failed");
      setSmtp(d);
    } catch {
      setLoadError("Could not load integrations. Please try again.");
    }
  };

  useEffect(() => { loadSmtp(); }, []);

  const openForm = () => {
    setHost(smtp?.host || "");
    setPort(String(smtp?.port || 587));
    setSecure(!!smtp?.secure);
    setUsername(smtp?.username || "");
    setPassword("");
    setFromEmail(smtp?.fromEmail || "");
    setFromName(smtp?.fromName || "");
    setError("");
    setFormOpen(true);
  };

  const saveSmtp = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/api/integrations/smtp", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ host: host.trim(), port: Number(port), secure, username: username.trim(), password, fromEmail: fromEmail.trim(), fromName: fromName.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not save SMTP details. Please try again.");
        return;
      }
      setSmtp(d);
      setFormOpen(false);
    } catch {
      setError("Unable to connect. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const testSmtp = async () => {
    setTestOpen(true);
    setTesting(true);
    setTestResult(null);
    try {
      const r = await fetch("/api/integrations/smtp/test", { method: "POST", headers: authHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setTestResult({ ok: false, message: d.message || d.error || "Could not test the SMTP connection." });
      } else {
        setTestResult({ ok: !!d.ok, message: d.message || (d.ok ? "Connection successful." : "Connection failed.") });
      }
    } catch {
      setTestResult({ ok: false, message: "Unable to connect. Please check your connection and try again." });
    } finally {
      setTesting(false);
    }
  };

  const deleteSmtp = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/api/integrations/smtp", { method: "DELETE", headers: authHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not delete SMTP details. Please try again.");
        return;
      }
      setSmtp(d);
      setDeleteOpen(false);
    } catch {
      setError("Unable to connect. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const cards = [
    { key: "smtp", name: "SMTP", description: "Send emails through your mail server." },
  ];
  const q = search.trim().toLowerCase();
  const filtered = cards.filter(c => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
  const inputClass = "w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60";

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Integrations</h1>
      <div className="mx-auto max-w-2xl space-y-4">
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search integrations..."
          aria-label="Search integrations"
          className="w-full border border-border rounded-lg bg-background px-3 py-2 text-sm"
        />
        {loadError && (
          <div className="bg-card border border-border rounded-lg p-4 text-center space-y-2">
            <p className="text-sm text-red-400" role="alert">{loadError}</p>
            <button type="button" onClick={loadSmtp} className="rounded border border-border px-3 py-1.5 text-sm font-semibold">Try again</button>
          </div>
        )}
        {!loadError && smtp === null && <IntegrationsSkeleton />}
        {!loadError && smtp !== null && filtered.length === 0 && (
          <div className="bg-card border border-border rounded-lg p-6 text-center">
            <p className="text-sm text-muted-foreground">No integrations match your search.</p>
          </div>
        )}
        {!loadError && smtp !== null && filtered.map(c => {
          const configured = c.key === "smtp" ? !!smtp.configured : false;
          return (
            <div key={c.key} className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold">{c.name}</h2>
                    <p className="text-xs text-muted-foreground">{c.description}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${configured ? "bg-green-500/15 text-green-400" : "bg-muted text-muted-foreground"}`}>
                  {configured ? "Configured" : "Not set up"}
                </span>
              </div>
              {configured && smtp.fromEmail && (
                <p className="text-xs text-muted-foreground break-words">{smtp.fromEmail}</p>
              )}
              <div className="flex gap-2">
                {configured ? (
                  <>
                    <button
                      type="button"
                      onClick={testSmtp}
                      disabled={!canManage}
                      className="rounded border border-border bg-background px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50"
                    >Test</button>
                    <button
                      type="button"
                      onClick={openForm}
                      disabled={!canManage}
                      className="rounded border border-border bg-background px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50"
                    >Edit</button>
                    <button
                      type="button"
                      onClick={() => { setError(""); setDeleteOpen(true); }}
                      disabled={!canManage}
                      className="rounded border border-red-400/60 bg-background px-3 py-1.5 text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >Delete</button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={openForm}
                    disabled={!canManage}
                    className="rounded bg-primary text-primary-foreground px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
                  >Setup</button>
                )}
              </div>
              {!canManage && <p className="text-xs text-muted-foreground">You need permission to change integrations.</p>}
            </div>
          );
        })}
      </div>

      <Sheet
        open={formOpen}
        onClose={() => { if (!busy) { setFormOpen(false); setError(""); } }}
        title={smtp?.configured ? "Edit SMTP" : "Setup SMTP"}
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="smtp-host" className="block text-xs text-muted-foreground">SMTP host</label>
            <input id="smtp-host" type="text" value={host} onChange={e => setHost(e.target.value)} maxLength={255} disabled={busy} className={inputClass} placeholder="smtp.example.com" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="smtp-port" className="block text-xs text-muted-foreground">Port</label>
              <input id="smtp-port" type="number" inputMode="numeric" min={1} max={65535} value={port} onChange={e => setPort(e.target.value)} disabled={busy} className={inputClass} placeholder="587" />
            </div>
            <div className="space-y-1">
              <span className="block text-xs text-muted-foreground">Security</span>
              <label className="flex items-center gap-2 rounded border border-border px-3 py-2 text-sm">
                <input type="checkbox" checked={secure} onChange={e => setSecure(e.target.checked)} disabled={busy} />
                Use SSL/TLS
              </label>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="smtp-user" className="block text-xs text-muted-foreground">Username</label>
            <input id="smtp-user" type="text" autoComplete="off" value={username} onChange={e => setUsername(e.target.value)} maxLength={255} disabled={busy} className={inputClass} placeholder="user@example.com" />
          </div>
          <div className="space-y-1">
            <label htmlFor="smtp-pass" className="block text-xs text-muted-foreground">Password</label>
            <input
              id="smtp-pass"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              maxLength={512}
              disabled={busy}
              className={inputClass}
              placeholder={smtp?.configured && smtp.hasPassword ? "Leave empty to keep current password" : "Password"}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="smtp-from-name" className="block text-xs text-muted-foreground">From name</label>
            <input id="smtp-from-name" type="text" value={fromName} onChange={e => setFromName(e.target.value)} maxLength={100} disabled={busy} className={inputClass} placeholder="Bill-In" />
          </div>
          <div className="space-y-1">
            <label htmlFor="smtp-from-email" className="block text-xs text-muted-foreground">From email</label>
            <input id="smtp-from-email" type="email" value={fromEmail} onChange={e => setFromEmail(e.target.value)} maxLength={254} disabled={busy} className={inputClass} placeholder="noreply@example.com" />
          </div>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => { if (!busy) { setFormOpen(false); setError(""); } }} disabled={busy} className="flex-1 bg-muted rounded p-2 text-sm font-semibold disabled:opacity-50">Cancel</button>
            <button type="button" onClick={saveSmtp} disabled={busy} className="flex-1 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50">{busy ? "Saving..." : "Save"}</button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={testOpen}
        onClose={() => { if (!testing) setTestOpen(false); }}
        title="Test SMTP"
      >
        <div className="space-y-3">
          {testing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
              Testing connection...
            </div>
          )}
          {!testing && testResult && (
            <div
              className={`rounded-lg border p-3 text-sm ${testResult.ok ? "border-green-500/40 bg-green-500/10 text-green-400" : "border-red-400/60 bg-red-500/10 text-red-400"}`}
              role={testResult.ok ? "status" : "alert"}
            >
              <p className="font-semibold">{testResult.ok ? "Test passed" : "Test failed"}</p>
              <p className="mt-1 break-words">{testResult.message}</p>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => { if (!testing) setTestOpen(false); }}
              disabled={testing}
              className="flex-1 bg-muted rounded p-2 text-sm font-semibold disabled:opacity-50"
            >Close</button>
            {!testing && (
              <button
                type="button"
                onClick={testSmtp}
                className="flex-1 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold"
              >Test again</button>
            )}
          </div>
        </div>
      </Sheet>

      <Sheet
        open={deleteOpen}
        onClose={() => { if (!busy) { setDeleteOpen(false); setError(""); } }}
        title="Delete SMTP"
      >
        <div className="space-y-3">
          <p className="text-sm">This removes the current SMTP details. You must set it up again to send emails.</p>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => { if (!busy) { setDeleteOpen(false); setError(""); } }} disabled={busy} className="flex-1 bg-muted rounded p-2 text-sm font-semibold disabled:opacity-50">Cancel</button>
            <button type="button" onClick={deleteSmtp} disabled={busy} className="flex-1 bg-red-600 hover:bg-red-500 text-white rounded p-2 text-sm font-semibold disabled:opacity-50">{busy ? "Deleting..." : "Delete"}</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

