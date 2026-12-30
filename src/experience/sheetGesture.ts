export type SheetPosition = "peek" | "half" | "full";
export const sheetPositions: SheetPosition[] = ["peek", "half", "full"];

export function sheetDetents(panel: HTMLElement, summary: boolean) {
  const bottom = Number.parseFloat(getComputedStyle(panel).bottom) || 0;
  const full = Math.max(96, Math.min(panel.parentElement?.clientHeight ?? window.innerHeight, window.visualViewport?.height ?? window.innerHeight) - bottom - 70);
  return { peek: summary ? 68 : 48, half: Math.min(full, Math.max(300, full * .57)), full };
}

type Detents = ReturnType<typeof sheetDetents>;

export function snapSheet(detents: Detents, height: number, velocity: number) {
  const projected = height + Math.max(-1.8, Math.min(1.8, velocity)) * 145;
  return sheetPositions.reduce((a, b) => Math.abs(detents[a] - projected) <= Math.abs(detents[b] - projected) ? a : b);
}

export function sheetTakesScroll(delta: number, scrollTop: number, height: number, full: number) {
  return (delta < 0 && scrollTop <= 1) || (delta > 0 && height < full - 1);
}
