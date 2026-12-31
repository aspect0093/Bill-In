function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function strBytes(s: string): Uint8Array {
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
  return bytes;
}

// Build a one-page PDF that holds the invoice canvas image at the given physical width (mm).
export function canvasToPdfBlob(canvas: HTMLCanvasElement, widthMm: number): Blob {
  const jpegUrl = canvas.toDataURL("image/jpeg", 0.95);
  const jpegBytes = base64ToBytes(jpegUrl.split(",")[1] || "");
  const pageW = widthMm * 72 / 25.4;
  const pageH = pageW * (canvas.height / canvas.width);
  const n = (v: number) => v.toFixed(3);
  const content = `q ${n(pageW)} 0 0 ${n(pageH)} 0 0 cm /Im0 Do Q\n`;

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === "string" ? strBytes(part) : part;
    chunks.push(bytes);
    pos += bytes.length;
  };
  const startObj = (id: number) => {
    offsets[id] = pos;
    push(`${id} 0 obj\n`);
  };

  push("%PDF-1.4\n");
  startObj(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  startObj(2);
  push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  startObj(3);
  push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pageW)} ${n(pageH)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`);
  startObj(4);
  push(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
  startObj(5);
  push(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  push(jpegBytes);
  push("\nendstream\nendobj\n");

  const xrefPos = pos;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let id = 1; id <= 5; id++) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}
