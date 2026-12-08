import React from "react";

interface SAvatarProps {
  initials?: string;
  fallback?: React.ReactNode;
  className?: string;
  src?: string | null;
  alt?: string;
  size?: number;
  presence?: "online" | "offline" | "away";
  style?: React.CSSProperties;
}

export function SAvatar({
  initials,
  fallback,
  className,
  src,
  alt = "",
  size = 32,
  presence,
  style,
}: SAvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const showImage = Boolean(src) && src !== failedSrc;

  return (
    <span
      className={className}
      aria-hidden={alt ? undefined : true}
      style={{
        position: "relative",
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        borderRadius: "50%",
        background: "var(--color-neutral-300)",
        color: "var(--color-neutral-800)",
        display: "inline-grid",
        placeItems: "center",
        fontSize: `${size * 0.375}px`,
        fontWeight: 600,
        fontFamily: "var(--font-heading)",
        ...style,
      }}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={alt}
          onError={() => {
            setFailedSrc(src ?? null);
          }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            maxWidth: "none",
            display: "block",
            borderRadius: "50%",
            objectFit: "cover",
          }}
        />
      ) : (
        (fallback ?? initials)
      )}

      {presence && (
        <span
          style={{
            position: "absolute",
            bottom: "-1px",
            insetInlineEnd: "-1px",
            width: "9px",
            height: "9px",
            borderRadius: "50%",
            background:
              presence === "online"
                ? "var(--color-accent)"
                : "var(--color-neutral-400)",
            boxShadow: "0 0 0 2px var(--color-bg)",
          }}
        />
      )}
    </span>
  );
}

