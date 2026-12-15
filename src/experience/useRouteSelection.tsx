import { useCallback, useEffect, useState } from "react";
import { loadReference } from "../lib/exampleRoutes";
import { modeName, type TravelMode } from "../lib/todayMap";
import type { RouteEvidence } from "../lib/tripDomain";

type Modes = Partial<Record<TravelMode, RouteEvidence>>;

// Keep a committed (leg, mode, alternative) until the requested geometry is usable.
// Async results update the reference cache only. They cannot override a later tap.
export function useRouteSelection(leg: string, options: Modes) {
  const initial = { leg, mode: "driving" as TravelMode, choice: 0, pending: null as TravelMode | null };
  const [state, set] = useState(initial);
  const current = state.leg === leg ? state : initial;
  const { mode, choice, pending } = current;
  const active = options[mode]!;
  const desired = pending && options[pending];
  const request = desired || active;
  const transit = options.transit?.referenceKey;
  useEffect(() => {
    if (transit) loadReference(transit);
  }, [transit]);
  useEffect(() => {
    if (request.shapeState === "loading" && request.referenceKey) loadReference(request.referenceKey);
    if (pending && request.shapeState === "reference")
      set((s) => (s.leg === leg && s.pending === pending ? { ...s, mode: pending, choice: 0, pending: null } : s));
  }, [request.shapeState, request.referenceKey, pending, leg]);
  const select = (target: TravelMode) => {
    if (target === mode) set({ ...current, pending: null });
    else if (active.shapeState !== "reference" || options[target]?.shapeState === "reference")
      set({ ...initial, mode: target });
    else set({ ...current, pending: target });
  };
  const choose = useCallback(
    (n: number) => set((s) => (s.leg === leg ? { ...s, choice: n, pending: null } : s)),
    [leg],
  );
  const key = request.referenceKey;
  const notice =
    pending && desired ? (
      <div className="route-wait" role="status">
        <span>
          {desired.shapeState === "loading" ? "正在查" : "暂时查不到"}
          {modeName(pending)}路线，仍显示{modeName(mode)}
        </span>
        {desired.shapeState === "failed" && key && <button onClick={() => loadReference(key, true)}>重试</button>}
        <button onClick={() => select(mode)}>{desired.shapeState === "loading" ? "取消" : "关闭"}</button>
      </div>
    ) : null;
  return { mode, choice, choose, select, notice, pending };
}
