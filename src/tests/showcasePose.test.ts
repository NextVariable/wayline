import { describe, expect, it } from "vitest";
import { showcasePose } from "../lib/showcasePose";

describe("desktop showcase projection", () => {
  it.each([[1440, 900], [1024, 1024], [3440, 1080]])("lands at native size on %i x %i", (w, h) => {
    const at = (p: number) => showcasePose(p, w, h);
    expect(at(-.01)).toEqual(at(0));
    expect(at(1.01)).toEqual(at(1));
    expect(at(0).scale * w).toBeLessThanOrEqual(h * 1.14 + .01);
    expect(at(1)).toMatchObject({ scale: 1, edge: 0, hint: 0 });
    expect(Math.abs(at(1).yaw) + Math.abs(at(1).x) + Math.abs(at(1).y)).toBe(0);
    for (let i = 1; i <= 100; i++) {
      const prev = at((i - 1) / 100), now = at(i / 100);
      expect(now.scale).toBeGreaterThan(prev.scale);
      expect(now.yaw).toBeGreaterThan(prev.yaw);
      expect(now.edge).toBeLessThanOrEqual(prev.edge);
    }
  });
});
