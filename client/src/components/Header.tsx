import { createContext, useContext } from "react";
import { useNavigate } from "react-router-dom";

// Pages include <Header /> only when they want it. The sidebar open action comes from App.
export const SidebarMenuContext = createContext<() => void>(() => {});
export const SidebarOpenContext = createContext(false);
export const SidebarDesktopOpenContext = createContext(true);

export default function Header({ showBack = false, showMenu = true, showCart = false, cartCount = 0, onCartClick }: { showBack?: boolean; showMenu?: boolean; showCart?: boolean; cartCount?: number; onCartClick?: () => void }) {
  const navigate = useNavigate();
  const openSidebar = useContext(SidebarMenuContext);
  const sidebarOpen = useContext(SidebarOpenContext);
  const desktopSidebarOpen = useContext(SidebarDesktopOpenContext);

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/manage");
  };

  if (sidebarOpen) return null;

  return (
    <header className={`pointer-events-none fixed top-0 left-0 right-0 z-30 flex items-center justify-between p-3 ${desktopSidebarOpen ? "lg:left-64" : "lg:left-0"}`}>
      <div>
        {showBack && (
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            title="Go back"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded border border-border bg-card text-foreground hover:border-primary"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {showCart && (
          <button
            type="button"
            onClick={onCartClick}
            aria-label={`Cart${cartCount > 0 ? ` (${cartCount} items)` : ""}`}
            title="Cart"
            className="pointer-events-auto relative flex h-9 w-9 items-center justify-center rounded border border-border bg-card text-foreground hover:border-primary"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
            {cartCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </button>
        )}
        {showMenu && (
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open sidebar"
            title="Menu"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded border border-border bg-card text-lg leading-none text-foreground hover:border-primary"
          >
            ☰
          </button>
        )}
      </div>
    </header>
  );
}
