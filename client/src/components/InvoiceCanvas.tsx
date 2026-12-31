import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { canvasToPdfBlob } from "../lib/invoicePdf";

const FONT_FAMILY = "system-ui, -apple-system, sans-serif";

function getPrinterMm(design?: any) {
  const n = Number(design?.printerWidthMm);
  return Number.isInteger(n) && n >= 10 && n <= 500 ? n : 58;
}

function isNarrowWidth(mm: number) {
  return mm < 150;
}

function wideHeight(items: any[]) {
  return 170 + items.length * 48 + 130;
}

function receiptMetrics(W: number) {
  const P = Math.max(18, Math.round(W * 0.05));
  const baseFs = Math.max(12, Math.round(W / 33));
  const smallFs = Math.max(10, baseFs - 2);
  const totalFs = Math.max(15, Math.round(W / 27));
  const rowH = baseFs + 8 + smallFs + 2 + 14;
  return { P, baseFs, smallFs, totalFs, rowH };
}

function receiptHeight(bill: any, W: number) {
  const items = bill?.items || [];
  const { P, baseFs, smallFs, totalFs, rowH } = receiptMetrics(W);
  let y = P + smallFs + 8;
  if (bill?.phone) y += smallFs + 8;
  if (bill?.email) y += smallFs + 8;
  y += 14;
  const itemsStart = y + baseFs + 10;
  const afterItems = itemsStart + items.length * rowH;
  return afterItems + 10 + totalFs + 8 + 26 + 20 + 18;
}

export function InvoiceCanvas({ bill, design }: { bill: any; design?: any }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const [generating, setGenerating] = useState(true);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const mm = getPrinterMm(design);
  const narrow = isNarrowWidth(mm);
  const previewWidth = narrow ? Math.round(mm * 8) : 900;
  const previewHeight = narrow ? receiptHeight(bill, previewWidth) : wideHeight(bill?.items || []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bill) { setGenerating(false); return; }
    setGenerating(true);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const items = (bill.items || []).slice();
    const text = design && design.invoiceTextColor ? design.invoiceTextColor : "#000000";
    const symbol = design && typeof design.currencySymbol === "string" && design.currencySymbol ? design.currencySymbol : "$";
    const fmt = (v: number) => symbol + (Number(v) || 0).toFixed(2);
    const appName = design && typeof design.appName === "string" && design.appName.trim() ? design.appName.trim() : "Bill-In";
    const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

    const fitText = (value: string, maxW: number) => {
      let disp = String(value);
      if (ctx.measureText(disp).width > maxW) {
        while (ctx.measureText(disp + "…").width > maxW && disp.length > 1) disp = disp.slice(0, -1);
        disp += "…";
      }
      return disp;
    };

    let W: number;
    let H: number;

    if (narrow) {
      W = previewWidth;
      const { P, baseFs, smallFs, totalFs } = receiptMetrics(W);
      H = receiptHeight(bill, W);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.style.maxWidth = W + "px";
      ctx.scale(dpr, dpr);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      const centerText = (value: string, y: number, font: string, maxW: number) => {
        ctx.font = font;
        ctx.fillStyle = text;
        const disp = fitText(value, maxW);
        ctx.fillText(disp, (W - ctx.measureText(disp).width) / 2, y);
      };

      // Compact info lines only. No coloured top bar and no title header, to save printer ink and paper.
      let y = P + smallFs + 8;
      ctx.textAlign = "left";
      ctx.fillStyle = text;
      ctx.font = `bold ${smallFs + 1}px ${FONT_FAMILY}`;
      const invText = fitText(`Invoice # ${bill.number}`, W * 0.55);
      ctx.fillText(invText, P, y);
      ctx.font = `${smallFs}px ${FONT_FAMILY}`;
      const dateStr = `Date: ${date}`;
      ctx.fillText(fitText(dateStr, W - P * 2 - ctx.measureText(invText).width - 10), W - P - ctx.measureText(fitText(dateStr, W - P * 2 - ctx.measureText(invText).width - 10)).width, y);
      if (bill.phone) {
        y += smallFs + 8;
        centerText(`Phone: ${bill.phone}`, y, `${smallFs}px ${FONT_FAMILY}`, W - P * 2);
      }
      if (bill.email) {
        y += smallFs + 8;
        centerText(`Email: ${bill.email}`, y, `${smallFs}px ${FONT_FAMILY}`, W - P * 2);
      }
      y += 14;
      ctx.strokeStyle = "#cccccc";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(P, y);
      ctx.lineTo(W - P, y);
      ctx.stroke();
      ctx.setLineDash([]);
      y += baseFs + 10;

      items.forEach((it) => {
        const name = String(it.productName || it.itemName || "Item");
        const qtyRaw = it.quantity == null || it.quantity === "" ? null : Number(it.quantity);
        const qty = qtyRaw || 1;
        const disc = Number(it.discount) || 0;
        const unit = Number(it.price) || 0;
        const amt = qty * unit;

        ctx.textAlign = "left";
        ctx.fillStyle = text;
        ctx.font = `bold ${baseFs}px ${FONT_FAMILY}`;
        ctx.fillText(fitText(name, W - P * 2), P, y);
        y += baseFs + 8;

        const parts: string[] = [];
        if (qtyRaw != null) parts.push(`Qty ${qty} x ${fmt(unit)}`);
        if (disc > 0) parts.push(`(-${disc}%)`);
        const left = parts.join(" ");
        ctx.font = `${smallFs}px ${FONT_FAMILY}`;
        if (left) ctx.fillText(fitText(left, W - P * 2 - 100), P, y);
        ctx.font = `bold ${smallFs + 1}px ${FONT_FAMILY}`;
        const amtText = fmt(amt);
        ctx.fillText(amtText, W - P - ctx.measureText(amtText).width, y);
        y += smallFs + 16;
      });

      y += 10;
      ctx.strokeStyle = "#cccccc";
      ctx.beginPath();
      ctx.moveTo(P, y);
      ctx.lineTo(W - P, y);
      ctx.stroke();
      y += totalFs + 8;

      ctx.font = `bold ${totalFs}px ${FONT_FAMILY}`;
      ctx.fillStyle = text;
      ctx.textAlign = "left";
      ctx.fillText("Total", P, y);
      const totalText = fmt(Number(bill.total) || 0);
      ctx.fillText(totalText, W - P - ctx.measureText(totalText).width, y);

      y += 26;
      centerText("Thank you for your business.", y, `${smallFs}px ${FONT_FAMILY}`, W - P * 2);
      y += 20;
      centerText("Generated by Bill-In", y, `10px ${FONT_FAMILY}`, W - P * 2);
    } else {
      const P = 56;
      const rowH = 48;
      W = 900;
      H = wideHeight(items);
      const hasDiscount = items.some(it => Number(it.discount) > 0);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.style.maxWidth = W + "px";
      ctx.scale(dpr, dpr);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // Right-aligned column right-edges: Amount, Unit Price, Discount %, Qty
      const amtRight = W - P;
      const unitRight = amtRight - 110;
      const discRight = hasDiscount ? unitRight - 100 : 0;
      const qtyRight = hasDiscount ? discRight - 90 : unitRight - 60;

      ctx.fillStyle = text;
      ctx.font = `14px ${FONT_FAMILY}`;
      ctx.fillText(`Invoice # ${bill.number}`, P, 118);
      const dateText = `Date: ${date}`;
      ctx.fillText(dateText, W - P - ctx.measureText(dateText).width, 118);

      ctx.font = `12px ${FONT_FAMILY}`;
      ctx.fillStyle = text;
      ctx.fillText(appName, P, 142);

      let y = 176;
      ctx.fillStyle = text;
      ctx.font = `bold 13px ${FONT_FAMILY}`;
      ctx.fillText("#", P, y);
      ctx.fillText("Item", P + 36, y);
      ctx.fillText("Qty", qtyRight - ctx.measureText("Qty").width, y);
      if (hasDiscount) {
        ctx.fillText("Discount %", discRight - ctx.measureText("Discount %").width, y);
      }
      ctx.fillText("Unit Price", unitRight - ctx.measureText("Unit Price").width, y);
      ctx.fillText("Amount", amtRight - ctx.measureText("Amount").width, y);
      ctx.strokeStyle = "#ddd";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(P, y + 6);
      ctx.lineTo(W - P, y + 6);
      ctx.stroke();

      y += 22;
      items.forEach((it, i) => {
        const name = String(it.productName || it.itemName || "Item");
        const qtyRaw = it.quantity == null || it.quantity === "" ? null : Number(it.quantity);
        const qty = qtyRaw || 1;
        const disc = Number(it.discount) || 0;
        const unit = Number(it.price) || 0;
        const amt = qty * unit;
        ctx.fillStyle = text;
        ctx.font = `12.5px ${FONT_FAMILY}`;
        ctx.fillText(String(i + 1), P, y);
        const maxNameW = qtyRight - 36 - (P + 36) - 10;
        ctx.fillText(fitText(name, maxNameW), P + 36, y);
        if (qtyRaw != null) {
          const qText = String(qty);
          ctx.fillText(qText, qtyRight - ctx.measureText(qText).width, y);
        }
        if (hasDiscount) {
          const dText = disc > 0 ? `${disc}%` : "";
          if (dText) {
            ctx.fillText(dText, discRight - ctx.measureText(dText).width, y);
          }
        }
        const uText = fmt(unit);
        ctx.fillText(uText, unitRight - ctx.measureText(uText).width, y);
        const aText = fmt(amt);
        ctx.fillText(aText, amtRight - ctx.measureText(aText).width, y);
        y += rowH;
      });

      const total = Number(bill.total) || 0;
      ctx.fillStyle = text;
      ctx.font = `bold 15px ${FONT_FAMILY}`;
      const tLabel = "Total";
      const tText = fmt(total);
      ctx.fillText(tLabel, amtRight - ctx.measureText(tLabel).width - 220, y + 10);
      ctx.fillText(tText, amtRight - ctx.measureText(tText).width, y + 10);

      ctx.fillStyle = text;
      ctx.font = `11px ${FONT_FAMILY}`;
      ctx.fillText("Thank you for your business.", P, H - 32);
      const foot = "Generated by Bill-In";
      ctx.fillText(foot, W - P - ctx.measureText(foot).width, H - 32);
    }

    const timer = window.setTimeout(() => setGenerating(false), 300);
    return () => window.clearTimeout(timer);
  }, [bill, design, narrow, previewWidth, previewHeight]);

  useEffect(() => {
    if (!downloadOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) setDownloadOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDownloadOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [downloadOpen]);

  useEffect(() => { if (generating) setDownloadOpen(false); }, [generating]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !bill) return;

    const link = document.createElement("a");
    link.download = `invoice-${bill.number}.png`;
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadPdf = () => {
    const canvas = canvasRef.current;
    if (!canvas || !bill) return;
    try {
      const blob = canvasToPdfBlob(canvas, getPrinterMm(design));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = `invoice-${bill.number}.pdf`;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      // ignore download errors
    }
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas || !bill) return;
    const dataUrl = canvas.toDataURL("image/png");
    const printMm = getPrinterMm(design);
    const existing = document.getElementById("invoice-print-root");
    if (existing) existing.remove();
    const oldPageStyle = document.getElementById("invoice-print-page-style");
    if (oldPageStyle) oldPageStyle.remove();
    const pageStyle = document.createElement("style");
    pageStyle.id = "invoice-print-page-style";
    pageStyle.textContent = "@page { margin: 0; }";
    document.head.appendChild(pageStyle);
    const root = document.createElement("div");
    root.id = "invoice-print-root";
    root.style.width = `${printMm}mm`;
    const img = document.createElement("img");
    img.src = dataUrl;
    img.alt = `Invoice ${bill.number}`;
    img.style.width = `${printMm}mm`;
    img.style.height = "auto";
    root.appendChild(img);
    document.body.appendChild(root);
    let cleaned = false;
    let fallback = 0;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.clearTimeout(fallback);
      window.removeEventListener("afterprint", cleanup);
      root.remove();
      pageStyle.remove();
    };
    window.addEventListener("afterprint", cleanup);
    const startPrint = () => {
      try { window.print(); } catch { cleanup(); }
      fallback = window.setTimeout(cleanup, 15000);
    };
    if (img.complete) window.setTimeout(startPrint, 80);
    else img.onload = () => window.setTimeout(startPrint, 80);
  };

  return (
    <div className="w-full max-w-3xl flex flex-col items-center gap-3">
      <div className="relative w-full overflow-hidden rounded-lg border border-border bg-white shadow-sm" style={{ aspectRatio: `${previewWidth} / ${previewHeight}` }}>
        <canvas
          ref={canvasRef}
          className={`block h-auto w-full transition-opacity duration-200 ${generating ? "opacity-0" : "opacity-100"}`}
        />
        {generating && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card animate-pulse" role="status" aria-label="Generating invoice image">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary" />
            <span className="text-xs font-medium text-muted-foreground">Generating invoice...</span>
            <span className="flex w-3/4 flex-col gap-2">
              <span className="h-2 w-full rounded bg-muted" />
              <span className="h-2 w-5/6 rounded bg-muted" />
              <span className="h-2 w-2/3 rounded bg-muted" />
            </span>
          </div>
        )}
      </div>
      <div className="flex w-full items-start gap-2">
        <div ref={downloadMenuRef} className="relative flex-1">
          <button
            type="button"
            onClick={() => setDownloadOpen(o => !o)}
            disabled={!bill || generating}
            aria-haspopup="menu"
            aria-expanded={downloadOpen}
            className="flex w-full items-center justify-center gap-1 bg-primary text-primary-foreground rounded p-2 font-semibold text-xs disabled:opacity-50"
          >
            {generating ? "Generating..." : "Download"}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {downloadOpen && !generating && (
            <div role="menu" aria-label="Download invoice" className="absolute bottom-full left-0 z-20 mb-1 w-full min-w-[9rem] overflow-hidden rounded-lg border border-border bg-card p-1 shadow-lg">
              <button type="button" role="menuitem" onClick={() => { setDownloadOpen(false); handleDownloadPng(); }} className="w-full rounded-md px-2 py-1.5 text-left text-xs font-medium text-foreground hover:bg-muted">PNG image</button>
              <button type="button" role="menuitem" onClick={() => { setDownloadOpen(false); handleDownloadPdf(); }} className="w-full rounded-md px-2 py-1.5 text-left text-xs font-medium text-foreground hover:bg-muted">PDF document</button>
            </div>
          )}
        </div>
        <button type="button" onClick={handlePrint} className="flex-1 bg-primary text-primary-foreground rounded p-2 font-semibold text-xs disabled:opacity-50" disabled={!bill || generating}>{generating ? "Generating..." : `Print (${mm} mm)`}</button>
      </div>
    </div>
  );
}

export function InvoicePreview({ open, onClose, bill, design }: { open: boolean; onClose: () => void; bill: any | null; design?: any }) {
  return (
    <Sheet open={open} onClose={onClose} title="Invoice Preview">
      <div className="p-4 space-y-3">
        {bill && <InvoiceCanvas bill={bill} design={design} />}
        {!bill && <p className="text-center text-sm text-muted-foreground py-10">No invoice data.</p>}
      </div>
    </Sheet>
  );
}
