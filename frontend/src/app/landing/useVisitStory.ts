import { useEffect, useRef, useState } from "react";
import { clamp } from "./story";

export function useVisitStory() {
  const track = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    progress: 0,
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
  useEffect(() => {
    let frame = 0;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      frame = 0;
      const bounds = track.current?.getBoundingClientRect();
      setView({
        width: window.innerWidth,
        height: window.innerHeight,
        progress: bounds
          ? clamp(
              -bounds.top / Math.max(1, bounds.height - window.innerHeight),
            ) * 0.79
          : 0,
        reduced: preference.matches,
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    preference.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      preference.removeEventListener("change", schedule);
    };
  }, []);
  return { track, ...view };
}

