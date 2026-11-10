import type { CSSProperties } from "react";
import manifest from "../../assets/landing/manifest.json";
import type { Box } from "./story";

const urls = import.meta.glob("../../assets/landing/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const assets = Object.fromEntries(
  manifest.map((asset) => [
    asset.name,
    { ...asset, url: urls[`../../assets/landing/${asset.file}`] },
  ]),
);

/** Scale the original SVG's wrapper; preserve its native root dimensions. */
export function Artwork({
  name,
  box,
  flip = false,
  opacity = 1,
  className = "",
  style,
}: {
  name: string;
  box: Box;
  flip?: boolean;
  opacity?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const asset = assets[name];
  if (!asset) throw new Error(`Missing Figma artwork: ${name}`);
  const width = Number.parseFloat(asset.width || "0");
  const height = Number.parseFloat(asset.height || "0");
  return (
    <div
      className={`landing-art ${className}`}
      aria-hidden="true"
      data-artwork={name}
      style={{
        left: box[0],
        top: box[1],
        width,
        height,
        opacity,
        transform: `scale(${(box[2] / width) * (flip ? -1 : 1)}, ${box[3] / height})`,
        ...style,
      }}
    >
      <img
        src={asset.url}
        alt=""
        width={width}
        height={height}
        draggable={false}
      />
    </div>
  );
}

export function Brand({
  arabic = false,
  compact = false,
}: {
  arabic?: boolean;
  compact?: boolean;
}) {
  if (compact)
    return (
      <span
        className={`landing-brand-compact${arabic ? " landing-brand-compact-ar" : ""}`}
        aria-hidden="true"
      >
        <img src={assets["symbol-compact"].url} width={24} height={24} alt="" />
        <span>
          <span>{arabic ? "صحتي" : "sehaty"}</span>
        </span>
      </span>
    );
  const asset = assets[arabic ? "logo-ar-light" : "logo-en-light"];
  return (
    <img
      className="landing-brand"
      src={asset.url}
      alt=""
      width={arabic ? 131 : 159}
      height={54}
    />
  );
}
