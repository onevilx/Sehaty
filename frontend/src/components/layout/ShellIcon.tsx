import type { CSSProperties } from "react";

const icons = import.meta.glob("../../assets/shell/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export function ShellIcon({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const url = icons[`../../assets/shell/${name}.svg`];
  return (
    <span
      aria-hidden="true"
      className={`shell-icon ${className}`}
      style={{ "--shell-icon": `url("${url}")` } as CSSProperties}
    />
  );
}

