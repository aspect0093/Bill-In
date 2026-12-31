export default function Tag({ label, color, textColor }: { label: string; color?: string; textColor?: string }) {
  return (
    <span
      className="inline-block px-2 py-0.5 rounded text-xs font-semibold capitalize"
      style={{ backgroundColor: color || "#ff4500", color: textColor || "#ffffff" }}
    >
      {label}
    </span>
  );
}
