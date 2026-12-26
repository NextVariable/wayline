export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (n: number) => n * n * (3 - 2 * n);

// Keep both axes at the same scale so the map and type never stretch.
// At the end the projected surface coincides with the live viewport.
export function showcasePose(progress: number, width: number, height: number) {
  const p = smooth(clamp(progress));
  const rest = 1 - p;
  const start = Math.min(.473, 1.14 * height / width);
  return {
    scale: start + (1 - start) * p,
    yaw: -22.5 * rest,
    x: width * .064 * rest,
    y: height * -.064 * rest,
    perspective: Math.max(width * 1.05, 960),
    roomScale: 1 + .145 * p,
    edge: 1 - smooth(clamp((p - .64) / .36)),
    reflection: -55 + 110 * p,
    hint: 1 - smooth(clamp(progress / .28)),
  };
}
