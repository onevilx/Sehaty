import React from "react";

interface SAvatarProps {
  initials: string;
  src?: string | null;
  alt?: string;
  size?: number;
  presence?: "online" | "offline" | "away";
  style?: React.CSSProperties;
}

export function SAvatar({
  initials,
  src,
  alt = "",
  size = 32,
  presence,
  style,
}: SAvatarProps) {
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [src]);

  const showImage = Boolean(src) && !imageFailed;

  return (
    <div
      style={{
        position: "relative",
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        borderRadius: "50%",
        background: "var(--color-neutral-300)",
        color: "var(--color-neutral-800)",
        display: "grid",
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
            setImageFailed(true);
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
        initials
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
    </div>
  );
}
