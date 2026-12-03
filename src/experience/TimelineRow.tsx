import type { ReactNode } from "react";
import { Control } from "./Controls";

interface TimelineRowProps {
  time: ReactNode;
  title: string;
  detail?: ReactNode;
  marker?: ReactNode;
  className?: string;
  selection?: { id: string; scope: "today" | "trip"; selected: boolean; action: () => void };
  featured?: boolean;
  state?: string;
  badge?: string;
  children?: ReactNode;
}

export function TimelineRow({ time, title, detail, marker, className = "", selection, featured, state, badge, children }: TimelineRowProps) {
  const content = <><span className="experience-timeline-text">
    {badge && <span className="stop-next">{badge}</span>}
    <strong>{title}</strong>{detail}
  </span>{marker}</>;
  return <li className={`timeline-item ${className}`} data-state={state} aria-current={featured ? "step" : undefined}>
    <span className="tl-time">{time}</span>
    <span className="tl-rail" aria-hidden="true" />
    {selection ? <Control className={`tl-body ${selection.scope === "today" ? "stop-row" : "business-trip-event"}`}
      aria-pressed={selection.selected}
      data-calendar-stop={selection.scope === "today" ? selection.id : undefined}
      data-trip-event={selection.scope === "trip" ? selection.id : undefined}
      onClick={selection.action}>{content}</Control> : <span className="tl-body">{content}</span>}
    {children}
  </li>;
}
