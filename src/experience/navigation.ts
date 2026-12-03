export type MainArea = "today" | "trips" | "history";
export type OverlayPanel = "account" | "schedule" | "footprints" | "business-trips" | "history";

export type WorkspaceSurface =
  | { kind: "map"; area: MainArea; timeline: "today" | "trip" | null }
  | { kind: "library"; area: "trips" | "history" }
  | { kind: "task"; area: MainArea; panel: "account" | "schedule" }
  | { kind: "search"; area: "today" }
  | { kind: "legacy"; area: "today" };

export function workspaceSurface({
  overlay, trip, historyMap, search, today, origin,
}: {
  overlay: OverlayPanel | null;
  trip: boolean;
  historyMap: boolean;
  search: boolean;
  today: boolean;
  origin: MainArea;
}): WorkspaceSurface {
  switch (overlay) {
    case "business-trips": return trip ? { kind: "map", area: "trips", timeline: "trip" } : { kind: "library", area: "trips" };
    case "history": return historyMap ? { kind: "map", area: "history", timeline: null } : { kind: "library", area: "history" };
    case "schedule":
    case "account": return { kind: "task", area: origin, panel: overlay };
    case "footprints": return { kind: "legacy", area: "today" };
    default: return search ? { kind: "search", area: "today" } : { kind: "map", area: "today", timeline: today ? "today" : null };
  }
}
