import { useCallback, useEffect, useState } from "react";
import { loadReference } from "../lib/exampleRoutes";
import { modeName, type TravelMode } from "../lib/todayMap";
import type { Modes, Selection } from "./decisionPlan";

// Selection is durable per leg. Intent is temporary, and belongs to exactly one
// leg, so a late response can fill the cache but cannot commandeer the map.
export function useRouteSelection(leg: string, options: Modes, initial: TravelMode = "driving") {
  const [saved, save] = useState<Record<string, Selection>>({});
  const [intent, want] = useState<{ leg: string; mode: TravelMode } | null>(null);
  const pending = intent?.leg === leg ? intent.mode : null;
  const { mode, choice: requested } = saved[leg] ?? { mode: initial, choice: 0 };
  const active = options[mode]!;
  const choice = active.alternatives?.[requested] ? requested : 0;
  const desired = pending && options[pending];
  const request = desired || active;
  const transit = options.transit?.referenceKey;
  const commit = useCallback(
    (mode: TravelMode, choice: number) => {
      save((all) => ({ ...all, [leg]: { mode, choice } }));
      want(null);
    },
    [leg],
  );
  useEffect(() => {
    if (active.shapeState === "reference" && !pending && transit && mode !== "walking") {
      const id = setTimeout(() => loadReference(transit), 440);
      return () => clearTimeout(id);
    }
  }, [transit, active.shapeState, pending, mode]);
  useEffect(() => {
    if (request.shapeState === "loading" && request.referenceKey) loadReference(request.referenceKey);
    if (pending && request.shapeState === "reference") commit(pending, 0);
  }, [request.shapeState, request.referenceKey, pending, commit]);
  const select = (target: TravelMode, index = 0) => {
    if (target === mode) want(null);
    else if (active.shapeState !== "reference" || options[target]?.shapeState === "reference") commit(target, index);
    else want({ leg, mode: target });
  };
  const choose = useCallback((n: number) => commit(mode, n), [mode, commit]);
  const key = request.referenceKey;
  const notice =
    pending && desired ? (
      <div className="route-wait" role="status">
        <span>
          {desired.shapeState === "loading" ? "正在查" : "暂时查不到"}
          {modeName(pending)}路线，仍显示{modeName(mode)}
        </span>
        {desired.shapeState === "failed" && key && <button onClick={() => loadReference(key, true)}>重试</button>}
        <button onClick={() => want(null)}>{desired.shapeState === "loading" ? "取消" : "关闭"}</button>
      </div>
    ) : null;
  return { mode, choice, choose, select, notice, pending, saved };
}
