import {
  Routes,
  Route,
  Link,
  useLocation,
  Navigate
} from "react-router-dom";
import {
  useState,
  useEffect,
  useRef
} from "react";
import {
  SidebarMenuContext,
  SidebarOpenContext,
  SidebarDesktopOpenContext
} from "./components/Header";
import {
  applyTheme,
  cacheTheme,
  fetchTheme,
  getCachedTheme,
  THEME_CHANGE_EVENT
} from "./lib/theme";
import type { Me } from "./types";
import UserAvatar from "./components/UserAvatar";
import Login from "./pages/Login";
import Account from "./pages/Account";
import Dashboard from "./pages/Dashboard";
import DashboardList from "./pages/DashboardList";
import Users from "./pages/Users";
import Roles from "./pages/Roles";
import Categories from "./pages/Categories";
import Products from "./pages/Products";
import Sales from "./pages/Sales";
import Invoices from "./pages/Invoices";
import Design from "./pages/Design";
import Integrations from "./pages/Integrations";
import Settings from "./pages/Settings";
import AuthSettings from "./pages/AuthSettings";
import AccessDenied from "./pages/AccessDenied";
import NotFound from "./pages/NotFound";

const links = [
  { href: "/manage", label: "Dashboard" },
  { href: "/sales", label: "Sales" },
  { href: "/manage/inventory", label: "Inventory" },
  { href: "/manage/categories", label: "Categories" },
  { href: "/manage/invoices", label: "Invoices" },
  { href: "/manage/design", label: "Design" },
  { href: "/manage/users", label: "Users" },
  { href: "/manage/roles", label: "Roles" },
  { href: "/manage/integrations", label: "Integrations" },
  { href: "/manage/settings", label: "Settings" },
  { href: "/manage/auth", label: "Auth Settings" },
];


const icons: Record<string, JSX.Element> = {
  "/manage": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12l9-9 9 9M5 10v10h14V10"/></svg>,
  "/manage/invoices": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>,
  "/sales": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>,
  "/manage/design": <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.687 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.993 6.504 17.49 2 12 2zm-2 6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm-3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4 2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4-2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>,
  "/manage/inventory": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>,
  "/manage/categories": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/></svg>,
  "/manage/users": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  "/manage/integrations": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a6 6 0 0 1-12 0V8z"/></svg>,
  "/manage/settings": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  "/manage/auth": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1l9 4v6c0 5-4 9-9 12-5-3-9-7-9-12V5l9-4z"/></svg>,
  "/manage/roles": <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>,
};

function nameFromToken(token: string | null) {
  try {
    const payload = JSON.parse(atob((token || "").split(".")[1] || ""));
    return payload.email || payload.name || "User";
  } catch {
    return "User";
  }
}

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
  const [me, setMe] = useState<Me | null>(null);
  const [meLoading, setMeLoading] = useState(!!token);
  const [open, setOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [appName, setAppName] = useState(() => getCachedTheme().appName || "Bill-In");
  const location = useLocation();
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  useEffect(() => {
    const syncAppName = () => setAppName(getCachedTheme().appName || "Bill-In");
    window.addEventListener(THEME_CHANGE_EVENT, syncAppName);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, syncAppName);
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetchTheme()
      .then(theme => {
        if (cancelled) return;
        applyTheme(theme);
        cacheTheme(theme);
        setAppName(theme.appName || "Bill-In");
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!token) { setOpen(false); setMe(null); setMeLoading(false); return; }
    setMeLoading(true);
    let cancelled = false;
    const fallback = nameFromToken(token);
    setMe(prev => prev || { name: fallback, email: fallback });
    fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) {
          localStorage.removeItem("token");
          if (!cancelled) setToken(null);
          return;
        }
        if (r.ok && !cancelled) setMe(d);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMeLoading(false); });
    return () => { cancelled = true; };
  }, [token]);
  const authed = !!token;
  const [forbidden, setForbidden] = useState(false);
  const setForbiddenRef = useRef(setForbidden);
  setForbiddenRef.current = setForbidden;
  useEffect(() => { setForbidden(false); }, [location.pathname, token]);
  useEffect(() => {
    const originalFetch = window.fetch;
    window.fetch = async (...args: any[]) => {
      const response = await originalFetch(...args);
      try {
        const url = typeof args[0] === "string" ? args[0] : (args[0] as any)?.url || "";
        if (response.status === 403 && String(url).includes("/api/")) {
          setForbiddenRef.current(true);
        }
      } catch { /* ignore */ }
      return response;
    };
    return () => { window.fetch = originalFetch; };
  }, []);
  const isManageRoute = location.pathname === "/manage" || location.pathname.startsWith("/manage/") || location.pathname === "/sales";
  const showShell = authed && isManageRoute;
  const hideSidebar = false;
  const desktopSidebarVisible = desktopSidebarOpen && !hideSidebar;
  const handleSidebarMenu = () => {
    if (window.innerWidth >= 1024) setDesktopSidebarOpen(v => !v);
    else setOpen(true);
  };
  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setOpen(false);
  };
  const navLinks = (onNavigate?: () => void) => (
    <>
      {links.map(l => {
        const active = location.pathname === l.href;
        return (
          <Link key={l.href} to={l.href} onClick={onNavigate} className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-lg ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            {icons[l.href]} {l.label}
          </Link>
        );
      })}
      <div className="mt-auto pt-2 border-t border-border space-y-2">
        <div className="flex items-center gap-2 px-1">
          <UserAvatar name={me?.name || me?.email || "User"} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">{me?.name || me?.email || "User"}</p>
            {me?.role && (
              <span
                className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize"
                style={{ backgroundColor: me.roleColor || "#ff4500", color: me.roleTextColor || "#ffffff" }}
              >
                {me.role}
              </span>
            )}
          </div>
          <Link
            to="/account"
            onClick={onNavigate}
            aria-label="Account"
            title="Account"
            className={`ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors ${location.pathname === "/account" ? "border-primary text-primary" : "border-border text-muted-foreground hover:text-foreground hover:border-primary"}`}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </Link>
        </div>
      </div>
    </>
  );
  if (forbidden) return <AccessDenied />;
  return (
    <div className="min-h-screen">
      {showShell && desktopSidebarVisible && <aside className="hidden lg:flex fixed top-0 left-0 z-10 h-full w-64 bg-card border-r border-border p-4 flex-col gap-1.5">
        <div className="text-2xl font-bold text-primary mb-4 mt-2">{appName}</div>
        {navLinks()}
      </aside>}
      {open && showShell && !hideSidebar && (
        <>
          <div className="fixed inset-0 z-20 bg-black/50 backdrop-blur-sm blur-enter" onClick={() => setOpen(false)} />
          <aside className="fixed top-0 left-0 z-30 h-full w-64 bg-card border-r border-border p-4 flex flex-col gap-1.5 sidebar-enter">
            <div className="flex items-center justify-between mb-3">
              <span className="text-2xl font-bold text-primary">{appName}</span>
              <button onClick={() => setOpen(false)} aria-label="Close sidebar" className="text-2xl leading-none">×</button>
            </div>
            {navLinks(() => setOpen(false))}
          </aside>
        </>
      )}
      <main className={showShell ? (desktopSidebarVisible ? "p-3 sm:p-6 lg:ml-64" : "p-3 sm:p-6") : ""}>
        <SidebarMenuContext.Provider value={handleSidebarMenu}>
        <SidebarOpenContext.Provider value={open && !hideSidebar}>
        <SidebarDesktopOpenContext.Provider value={desktopSidebarVisible}>
        <Routes>
          <Route path="/auth" element={authed ? <Navigate to="/manage" replace /> : <Login onLogin={setToken} />} />
          <Route path="/" element={<Navigate to={authed ? "/manage" : "/auth"} replace />} />
          <Route path="/manage" element={authed ? <Dashboard /> : <Navigate to="/auth" replace />} />
          <Route path="/account" element={authed ? <Account me={me} onLogout={logout} onProfileUpdate={patch => setMe(prev => prev ? { ...prev, ...patch } : prev)} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/account" element={<Navigate to={authed ? "/account" : "/auth"} replace />} />
          <Route path="/manage/top-products" element={authed ? <DashboardList kind="top" /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/low-stock" element={authed ? <DashboardList kind="stock" /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/customers" element={<Navigate to={authed ? "/manage" : "/auth"} replace />} />
          <Route path="/manage/users" element={authed ? <Users me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/roles" element={authed ? <Roles me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/categories" element={authed ? <Categories me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/inventory" element={authed ? <Products me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/sales" element={authed ? <Sales me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/products" element={<Navigate to="/manage/inventory" replace />} />
          <Route path="/manage/invoices" element={authed ? <Invoices me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/design" element={authed ? <Design me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/bills" element={<Navigate to="/manage/invoices" replace />} />
          <Route path="/manage/settings" element={authed ? <Settings me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/auth" element={authed ? <AuthSettings me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/integrations" element={authed ? <Integrations me={me} /> : <Navigate to="/auth" replace />} />
          <Route path="/manage/*" element={authed ? <div className="text-center text-2xl font-bold">Page</div> : <Navigate to="/auth" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </SidebarDesktopOpenContext.Provider>
        </SidebarOpenContext.Provider>
        </SidebarMenuContext.Provider>
      </main>
    </div>
  );
}

