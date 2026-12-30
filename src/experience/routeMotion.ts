import type { AMapInstance } from "../lib/amapTypes";
import type { MapStroke } from "../lib/spatialMap";

// Only the accent travels. Keep all provider vertices resident and selectable,
// including disconnected transfer spans, even on the very first frame.
export function routeCursor(strokes: MapStroke[]) {
  let distance = 0;
  const spans = strokes
    .filter((s) => s.focus === "active" && !s.traffic && s.kind !== "relation")
    .flatMap((s) => {
      const ends = s.path.map(([x, y], i) => {
        if (i)
          distance += Math.hypot((x - s.path[i - 1][0]) * Math.cos((y * Math.PI) / 180), y - s.path[i - 1][1]);
        return distance;
      });
      return s.path.length > 1 ? [{ path: s.path, ends }] : [];
    });
  if (!distance) return;
  return (fraction: number): [number, number] => {
    const d = Math.max(0, Math.min(1, fraction)) * distance;
    const { path, ends } = spans.find((s) => s.ends.at(-1)! >= d)!;
    let lo = 1,
      hi = ends.length - 1;
    while (lo < hi) {
      const mid = (hi + lo) >> 1;
      if (ends[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const t = (d - ends[lo - 1]) / (ends[lo] - ends[lo - 1] || 1);
    const [x, y] = path[lo - 1];
    return [x + (path[lo][0] - x) * t, y + (path[lo][1] - y) * t];
  };
}
export function traceSelection(map: AMapInstance, strokes: MapStroke[]) {
  const panel = map.getContainer().parentElement;
  if (
    !panel?.closest(".decision, .spatial-workspace") ||
    !map.lngLatToContainer ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const sample = routeCursor(strokes);
  if (!sample) return;
  const dot = document.createElement("i");
  dot.className = "route-cursor";
  dot.setAttribute("aria-hidden", "true");
  panel.append(dot);
  let frame = 0;
  const start = performance.now();
  function stop() {
    cancelAnimationFrame(frame);
    panel?.removeEventListener("pointerdown", stop, true);
    panel?.removeEventListener("wheel", stop, true);
    dot.remove();
  }
  function draw(now: number) {
    const t = Math.max(0, (now - start) / 590);
    if (t >= 1 || !dot.isConnected) return stop();
    const { x, y } = map.lngLatToContainer!(sample!(t * t * (3 - 2 * t)));
    dot.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    dot.style.opacity = String(Math.min(1, t * 6, (1 - t) * 5));
    frame = requestAnimationFrame(draw);
  }
  panel.addEventListener("pointerdown", stop, true);
  panel.addEventListener("wheel", stop, { passive: true, capture: true });
  frame = requestAnimationFrame(draw);
  return stop;
}
