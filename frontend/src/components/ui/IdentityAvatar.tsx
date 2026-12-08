import type { ReactNode } from "react";
import { Activity, Building2, UserRound } from "lucide-react";
import { SAvatar } from "./SAvatar";
import "./IdentityAvatar.css";

interface IdentityAvatarProps {
  name?: string | null;
  src?: string | null;
  type?: string | null;
  size?: number;
  fallback?: ReactNode;
}

export function IdentityAvatar({
  name,
  src,
  type,
  size = 32,
  fallback,
}: IdentityAvatarProps) {
  const initials = (name ?? "")
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toLocaleUpperCase())
    .join("");
  const iconProps = {
    size: Math.round(size * 0.55),
    "aria-hidden": true as const,
  };
  const defaultFallback =
    type === "MACHINE" ? (
      <Activity {...iconProps} />
    ) : type === "CLINIC" ? (
      <Building2 {...iconProps} />
    ) : (
      initials || <UserRound {...iconProps} />
    );

  return (
    <SAvatar
      src={src}
      size={size}
      fallback={fallback ?? defaultFallback}
      className="identity-avatar"
    />
  );
}

export function IdentityLabel({
  children,
  ...avatar
}: IdentityAvatarProps & { children?: ReactNode }) {
  return (
    <span className="identity-label">
      <IdentityAvatar {...avatar} />
      <span className="identity-label__text" dir="auto">
        {children ?? avatar.name}
      </span>
    </span>
  );
}

