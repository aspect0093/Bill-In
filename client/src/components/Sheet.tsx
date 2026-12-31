import { useEffect, type ReactNode } from "react";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
};

export default function Sheet({ open, onClose, title, children, className = "" }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm blur-enter" onClick={onClose} />
      <div
        className={`sheet-panel relative z-10 w-full max-h-[85vh] overflow-y-auto overscroll-contain bg-card border border-border rounded-t-2xl sm:rounded-xl sm:max-w-lg shadow-2xl ${className}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-4 py-3 bg-card border-b border-border">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-2xl leading-none text-muted-foreground hover:text-foreground">×</button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
