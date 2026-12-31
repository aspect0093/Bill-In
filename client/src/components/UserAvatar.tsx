import Avatar from "boring-avatars";

const AVATAR_COLORS = ["#ff4500", "#ff8c42", "#ffd166", "#4cc9f0", "#b388ff"];

export default function UserAvatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-muted"
      style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", clipPath: "circle(50% at 50% 50%)", lineHeight: 0, flexShrink: 0 }}
      aria-label={`${name || "User"} avatar`}
    >
      <Avatar name={name || "User"} size={size} variant="beam" colors={AVATAR_COLORS} square={false} />
    </span>
  );
}
