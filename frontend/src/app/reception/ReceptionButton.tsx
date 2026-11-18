import type { ComponentProps, CSSProperties } from "react";
import { SButton } from "../../components/ui/SButton";

type ReceptionButtonProps = ComponentProps<typeof SButton> & {
  size?: "default" | "compact" | "toolbar" | "table";
};

const sizes: Record<
  NonNullable<ReceptionButtonProps["size"]>,
  CSSProperties
> = {
  default: {
    minHeight: 44,
    padding: "10px 16px",
    fontSize: 15,
    lineHeight: "20px",
  },
  compact: {
    minHeight: 40,
    padding: "9px 16px",
    fontSize: 14,
    lineHeight: "20px",
  },
  toolbar: {
    minHeight: 36,
    padding: "7px 12px",
    fontSize: 13,
    lineHeight: "20px",
  },
  table: {
    minHeight: 32,
    maxWidth: "100%",
    whiteSpace: "normal",
    padding: "6px 12px",
    fontSize: 13,
    lineHeight: "18px",
  },
};

/** Shared app button, with explicit sizes for page, toolbar and table actions. */
export function ReceptionButton({
  size = "default",
  variant = "primary",
  style,
  ...props
}: ReceptionButtonProps) {
  return (
    <SButton
      {...props}
      variant={variant}
      style={{
        ...sizes[size],
        height: "auto",
        ...(variant === "ghost"
          ? { textDecoration: "none", paddingInline: 12 }
          : {}),
        ...style,
      }}
    />
  );
}
