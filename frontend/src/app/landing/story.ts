import layouts from "./figma-layouts.json";

export type Box = [number, number, number, number];
export type Layout = Record<string, Box>;
export type StoryVariant = keyof typeof layouts;
export const storyMoments = [
  [0, "PlayA", "hero"],
  [0.07, "PlayBTime", "prepare"],
  [0.115, "PlayBSelected", "prepare"],
  [0.19, "PlayBReady", "prepare"],
  [0.2, "PlayCReady", "request"],
  [0.23, "PlayCPress", "request"],
  [0.26, "PlayCSent", "sent"],
  [0.28, "PlayDReceive", "reception"],
  [0.34, "PlayDChat", "reception"],
  [0.4, "PlayDPress", "reception"],
  [0.43, "PlayDApproved", "reception"],
  [0.5, "PlayE", "confirmed"],
  [0.59, "F", "arrival"],
  [0.62, "GCalled", "called"],
  [0.7, "G", "consultation"],
  [0.79, "H", "completed"],
] as const;
export type Moment = (typeof storyMoments)[number];

export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

/** Positions come from the four source layouts, rather than reflecting the EN UI. */
export function storyAt(progress: number, variant: StoryVariant) {
  const p = clamp(progress, 0, 0.79);
  const current = storyMoments.findLastIndex(([at]) => p >= at);
  const from = storyMoments[Math.max(0, current)];
  const to = storyMoments[Math.min(current + 1, storyMoments.length - 1)];
  const mix = from === to ? 0 : clamp((p - from[0]) / (to[0] - from[0]));
  const source = layouts[variant] as unknown as Record<string, Layout>;
  const start = source[from[1]];
  const finish = source[to[1]];
  const boxes: Layout = {};
  for (const key of new Set([...Object.keys(start), ...Object.keys(finish)])) {
    const a = start[key] || finish[key];
    const b = finish[key] || a;
    boxes[key] = a.map((n, i) => n + (b[i] - n) * mix) as Box;
  }
  return { moment: from, next: to, mix, boxes, progress: p };
}

export function poseFor(state: Moment[1]) {
  if (state === "PlayA" || state === "PlayBTime") return "patient-browse";
  if (state === "PlayBSelected") return "patient-select";
  if (state === "PlayBReady") return "patient-attach";
  if (state === "PlayCReady" || state === "PlayCPress" || state === "PlayCSent")
    return "patient-send";
  if (state === "PlayE" || state === "PlayDApproved") return "patient-relief";
  return "patient-read";
}
