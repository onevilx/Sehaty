import { SAvatar } from "../components/ui/SAvatar";
import type { CircleUser } from "./types";

export function CircleAvatar({
  user,
  size = 44,
}: {
  user: CircleUser;
  size?: number;
}) {
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join("");
  return (
    <SAvatar
      initials={initials}
      src={user.avatar_url}
      alt=""
      size={size}
      style={{ background: "#ddec94", color: "#104f46" }}
    />
  );
}

