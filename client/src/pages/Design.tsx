import {
  useState,
  useEffect
} from "react";
import Sheet from "../components/Sheet";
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
  THEME_PRESETS,
  RACING_BLACK,
  resolveThemeName,
  type Theme,
  type ThemeColorKey
} from "../lib/theme";
import type { Me } from "../types";

type EmailTemplateItem = { key: string; name: string; description: string; variables: string[]; subject: string; body: string };

export default function Design({ me }: { me: Me | null }) {
  const [theme, setTheme] = useState<Theme>(() => getCachedTheme());
  const [savedTheme, setSavedTheme] = useState<Theme>(() => getCachedTheme());
  const [showThemeSheet, setShowThemeSheet] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [themeError, setThemeError] = useState("");
  const [themeStatus, setThemeStatus] = useState("");
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [emailPreview, setEmailPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [showEmailSheet, setShowEmailSheet] = useState(false);
  const [templateSearch, setTemplateSearch] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetchTheme().then(t => { if (!cancelled) { setTheme(t); setSavedTheme(t); applyTheme(t); } }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/email-templates", { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelled && Array.isArray(d)) setTemplates(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const openEmailSheet = () => {
    setTemplateSearch("");
    setEditingKey(null);
    setEmailError("");
    setEmailStatus("");
    setShowEmailSheet(true);
  };

  const selectTemplate = (t: EmailTemplateItem) => {
    setEditingKey(t.key);
    setEmailSubject(t.subject);
    setEmailBody(t.body);
    setEmailError("");
    setEmailStatus("");
  };

  const closeEmailSheet = () => {
    if (savingEmail) return;
    if (editingKey) {
      setEditingKey(null);
      setEmailError("");
      setEmailStatus("");
      return;
    }
    setShowEmailSheet(false);
  };

  const editingTemplate = templates.find(t => t.key === editingKey) || null;
  const templateQuery = templateSearch.trim().toLowerCase();
  const filteredTemplates = templates.filter(t => !templateQuery || t.name.toLowerCase().includes(templateQuery) || t.description.toLowerCase().includes(templateQuery) || t.subject.toLowerCase().includes(templateQuery));

  useEffect(() => {
    if (!showEmailSheet || !editingKey) {
      setEmailPreview(null);
      setPreviewError("");
      setPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setPreviewError("");
    const timer = setTimeout(() => {
      setPreviewLoading(true);
      fetch(`/api/settings/email-templates/${encodeURIComponent(editingKey)}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ subject: emailSubject, body: emailBody }),
      })
        .then(async r => {
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.error || "Could not load the preview.");
          return d;
        })
        .then(d => { if (!cancelled) setEmailPreview({ subject: d.subject || "", html: d.html || "" }); })
        .catch((e: any) => { if (!cancelled) setPreviewError(e?.message || "Could not load the preview."); })
        .finally(() => { if (!cancelled) setPreviewLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [showEmailSheet, editingKey, emailSubject, emailBody]);

  const saveEmailTemplate = async () => {
    if (savingEmail || !canManageTheme || !editingKey) return;
    setEmailError("");
    setEmailStatus("");
    setSavingEmail(true);
    try {
      const r = await fetch(`/api/settings/email-templates/${encodeURIComponent(editingKey)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ subject: emailSubject.trim(), body: emailBody.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setEmailError(d.error || "Could not save the email template. Please try again.");
        return;
      }
      setTemplates(prev => prev.map(t => (t.key === editingKey ? { ...t, ...d } : t)));
      setEmailSubject(d.subject || emailSubject);
      setEmailBody(d.body || emailBody);
      setEmailStatus("Template saved.");
    } catch {
      setEmailError("Unable to connect. Please check your connection and try again.");
    } finally {
      setSavingEmail(false);
    }
  };

  const applyPreset = (preset: Theme) => {
    setTheme(preset);
    applyTheme(preset);
    cacheTheme(preset);
  };

  const setField = (key: ThemeColorKey, value: string) => {
    setThemeError("");
    setThemeStatus("");
    setTheme(prev => {
      const next: Theme = { ...prev, themeName: "Custom", [key]: value };
      if (key === "primaryColor" && HEX_RE.test(value)) next.primaryForegroundColor = contrastColor(value);
      return next;
    });
  };

  const saveThemeOnly = async () => {
    if (!canManageTheme || savingTheme) return;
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

  const dirty = JSON.stringify(theme) !== JSON.stringify(savedTheme);
  const themeValid = isValidTheme(theme);
  const canManageTheme = !!me?.permissions?.includes("manage_settings");

  return (
    <>
      <Header />
      <h1 className="text-2xl font-bold mb-4 text-center">Design</h1>
      <p className="text-center text-sm text-muted-foreground mb-4">App theme and design settings.</p>

      <button type="button" onClick={() => setShowThemeSheet(true)} className="w-full flex items-center gap-3 bg-card border border-border rounded-lg p-2.5 text-left hover:border-primary/50 transition-colors">
        <span className="flex h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border">
          <span className="h-full w-1/2" style={{ background: HEX_RE.test(theme.backgroundColor) ? theme.backgroundColor : undefined }} />
          <span className="h-full w-1/2" style={{ background: HEX_RE.test(theme.primaryColor) ? theme.primaryColor : undefined }} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold">App Theme</span>
          <span className="block text-xs text-muted-foreground truncate">{resolveThemeName(theme)} · {theme.primaryColor}</span>
        </span>
        <span className="shrink-0 text-xs font-medium text-muted-foreground">Edit ·</span>
      </button>

      <button type="button" onClick={openEmailSheet} className="w-full mt-3 flex items-center gap-3 bg-card border border-border rounded-lg p-2.5 text-left hover:border-primary/50 transition-colors">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold">Email Templates</span>
          <span className="block text-xs text-muted-foreground truncate">{templates.length ? `${templates.length} templates · colors follow App Theme` : "Loading..."}</span>
        </span>
        <span className="shrink-0 text-xs font-medium text-muted-foreground">Edit ·</span>
      </button>

      <Sheet open={showThemeSheet} onClose={() => setShowThemeSheet(false)} title="App Theme">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{resolveThemeName(theme)}</span>
            <span className="flex h-6 w-12 overflow-hidden rounded border border-border">
              <span className="h-full w-1/2" style={{ background: HEX_RE.test(theme.backgroundColor) ? theme.backgroundColor : undefined }} />
              <span className="h-full w-1/2" style={{ background: HEX_RE.test(theme.primaryColor) ? theme.primaryColor : undefined }} />
            </span>
          </div>
          <p className="text-xs text-muted-foreground">Click a preset to preview it live.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {THEME_PRESETS.map(preset => {
              const selected = THEME_COLOR_FIELDS.every(k => theme[k] === preset[k]);
              return (
                <button
                  key={preset.themeName}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  aria-pressed={selected}
                  className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors ${selected ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background hover:border-primary/50"}`}
                >
                  <span className="flex h-6 w-6 shrink-0 overflow-hidden rounded-full border border-border">
                    <span className="h-full w-1/2" style={{ background: preset.backgroundColor }} />
                    <span className="h-full w-1/2" style={{ background: preset.primaryColor }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{preset.themeName}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{preset.primaryColor}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {THEME_FIELD_META.map(field => {
              const value = theme[field.key];
              const safeValue = HEX_RE.test(value) ? value : RACING_BLACK[field.key];
              return (
                <div key={field.key}>
                  <label className="block text-xs font-medium mb-1">{field.label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`Pick ${field.label} color`}
                      value={safeValue}
                      onChange={e => setField(field.key, e.target.value)}
                      disabled={!canManageTheme || savingTheme}
                      className="h-9 w-11 shrink-0 rounded border border-border bg-background p-1 cursor-pointer disabled:opacity-60"
                    />
                    <input
                      value={value}
                      onChange={e => setField(field.key, e.target.value)}
                      maxLength={7}
                      disabled={!canManageTheme || savingTheme}
                      aria-invalid={!HEX_RE.test(value)}
                      className={`w-full min-w-0 border rounded p-2 bg-background text-sm disabled:opacity-60 ${HEX_RE.test(value) ? "border-border" : "border-red-400"}`}
                      placeholder="#ff4500"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">{field.hint}</p>
                </div>
              );
            })}
          </div>
          {!themeValid && <p className="text-xs text-red-400" role="alert">Some colors are invalid. Use 6-digit hex values like #ff4500.</p>}
          {themeError && <p className="text-sm text-red-400" role="alert">{themeError}</p>}
          {themeStatus && <p className="text-sm text-green-400" role="status">{themeStatus}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setShowThemeSheet(false)} className="flex-1 bg-muted rounded p-2 text-sm font-semibold">Close</button>
            <button
              type="button"
              onClick={saveThemeOnly}
              disabled={!canManageTheme || savingTheme || !themeValid || !dirty}
              className="flex-1 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
            >{savingTheme ? "Saving..." : "Save"}</button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={showEmailSheet}
        onClose={closeEmailSheet}
        title={editingTemplate ? editingTemplate.name : "Email Templates"}
      >
        {!editingTemplate ? (
          <div className="space-y-3">
            <div className="relative">
              <input
                type="text"
                value={templateSearch}
                onChange={e => setTemplateSearch(e.target.value)}
                placeholder="Search templates..."
                aria-label="Search email templates"
                className="w-full border border-border rounded p-2 pr-8 bg-background text-sm"
              />
              {templateSearch && (
                <button
                  type="button"
                  onClick={() => setTemplateSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              )}
            </div>
            {filteredTemplates.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-4">
                {templates.length === 0 ? "Loading templates..." : "No templates match your search."}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredTemplates.map(t => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => selectTemplate(t)}
                    className="w-full flex items-start justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-left hover:border-primary"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{t.name}</span>
                      <span className="block text-xs text-muted-foreground">{t.description}</span>
                      <span className="block text-xs text-muted-foreground truncate mt-1">Subject: {t.subject}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-muted-foreground pt-0.5">Edit ·</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={closeEmailSheet} className="w-full bg-muted rounded p-2 text-sm font-semibold">Close</button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">{editingTemplate.description} Email colors come from the App Theme.</p>
            <div className="space-y-1">
              <label htmlFor="email-subject" className="block text-xs text-muted-foreground">Subject</label>
              <input
                id="email-subject"
                type="text"
                value={emailSubject}
                onChange={e => { setEmailSubject(e.target.value); setEmailError(""); setEmailStatus(""); }}
                maxLength={200}
                disabled={!canManageTheme || savingEmail}
                className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="email-body" className="block text-xs text-muted-foreground">Body</label>
              <textarea
                id="email-body"
                rows={8}
                value={emailBody}
                onChange={e => { setEmailBody(e.target.value); setEmailError(""); setEmailStatus(""); }}
                maxLength={5000}
                disabled={!canManageTheme || savingEmail}
                className="w-full border border-border rounded p-2 bg-background text-sm disabled:opacity-60 resize-y"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Variables: {editingTemplate.variables.map(v => `{{${v}}}`).join(", ")}</p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Preview</span>
                <span className="text-[11px] text-muted-foreground">Sample data · App Theme colors</span>
              </div>
              <div className="overflow-hidden rounded-lg border border-border bg-background">
                {emailPreview?.subject && !previewLoading && (
                  <div className="truncate border-b border-border px-3 py-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Subject: </span>{emailPreview.subject}
                  </div>
                )}
                {previewError ? (
                  <p className="p-4 text-xs text-red-400" role="alert">{previewError}</p>
                ) : (previewLoading || !emailPreview) ? (
                  <div className="h-80 w-full space-y-3 bg-card p-4 animate-pulse" role="status" aria-label="Loading email preview">
                    <div className="h-10 w-full rounded-md bg-muted" />
                    <div className="h-4 w-2/3 rounded bg-muted" />
                    <div className="h-4 w-full rounded bg-muted" />
                    <div className="h-4 w-5/6 rounded bg-muted" />
                    <div className="h-10 w-28 rounded-md bg-muted" />
                    <div className="h-4 w-3/4 rounded bg-muted" />
                    <div className="h-16 w-full rounded-md bg-muted" />
                    <div className="h-3 w-1/2 rounded bg-muted" />
                  </div>
                ) : (
                  <iframe
                    title="Email preview"
                    sandbox=""
                    srcDoc={emailPreview.html}
                    className="h-80 w-full bg-white"
                  />
                )}
              </div>
            </div>
            {!canManageTheme && <p className="text-xs text-muted-foreground">You need permission to change email templates.</p>}
            {emailError && <p className="text-sm text-red-400" role="alert">{emailError}</p>}
            {emailStatus && <p className="text-sm text-green-400" role="status">{emailStatus}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={closeEmailSheet} disabled={savingEmail} className="flex-1 bg-muted rounded p-2 text-sm font-semibold disabled:opacity-50">Close</button>
              <button
                type="button"
                onClick={saveEmailTemplate}
                disabled={!canManageTheme || savingEmail || !emailSubject.trim() || !emailBody.trim()}
                className="flex-1 bg-primary text-primary-foreground rounded p-2 text-sm font-semibold disabled:opacity-50"
              >{savingEmail ? "Saving..." : "Save"}</button>
            </div>
          </div>
        )}
      </Sheet>

    </>
  );
}

const THEME_FIELD_META: { key: ThemeColorKey; label: string; hint: string }[] = [
  { key: "primaryColor", label: "Primary / Accent", hint: "Buttons, active links, and highlights" },
  { key: "primaryForegroundColor", label: "Primary Text", hint: "Text on primary buttons (auto-picked for contrast)" },
  { key: "backgroundColor", label: "Background", hint: "Main page background" },
  { key: "foregroundColor", label: "Text", hint: "Main text color" },
  { key: "cardColor", label: "Cards & Sidebar", hint: "Cards, sidebar, sheets, and popups" },
  { key: "mutedColor", label: "Muted Surface", hint: "Inputs, chips, skeleton blocks, hover states" },
  { key: "mutedForegroundColor", label: "Muted Text", hint: "Secondary labels, hints, and placeholders" },
  { key: "borderColor", label: "Border", hint: "Borders and dividers" },
];

