import { useLayoutEffect, useRef } from "react";
import { CarFront, CarTaxiFront, Footprints, Route, TrainFront } from "lucide-react";
import { legClock } from "../lib/smartRoutes";
import { modeName } from "../lib/todayMap";
import type { TodaySegment } from "./TodayPanel";
import "./DayConnections.css";

const icons = {walking:Footprints, transit:TrainFront, driving:CarTaxiFront, selfDrive:CarFront};

interface Props {
  segments: TodaySegment[];
  next?: string;
  focus?: string | null;
  overview: boolean;
  now: number;
  onOverview: () => void;
  onOpen: (segment: TodaySegment) => void;
}

/** Transfer choices only. Same-venue meetings and booked rides stay in the itinerary. */
export function DayConnections({segments,next,focus,overview,now,onOverview,onOpen}:Props) {
  const list = useRef<HTMLDivElement>(null);
  const legs = segments.filter(({pair}) => !pair.sameSpot);
  const active = focus || (!overview && legs.find(s => s.pair.to.event.id === next)?.pair.id);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const centre = () => {
      const button = el.querySelector<HTMLElement>('[aria-pressed=true]');
      if (!button || !el.clientWidth) return;
      const offset = button.offsetLeft + (button.offsetWidth - el.clientWidth) / 2;
      el.scrollTo({left:offset, behavior:matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth"});
    };
    const observer = new ResizeObserver(centre);
    observer.observe(el);
    centre();
    return () => observer.disconnect();
  },[active,legs.length]);
  if (!legs.length) return null;
  return <nav className="day-connections" aria-label="全天通勤">
    <button type="button" className="day-all" onClick={onOverview} aria-pressed={overview} aria-label="查看全天路线">
      <Route size={19} strokeWidth={1.8} aria-hidden="true" />
      <span>全天路线</span>
    </button>
    <div className="day-track" ref={list} onKeyDown={e=>{
      const row = e.currentTarget;
      const keys = Array.from(row.querySelectorAll("button"));
      const index = keys.indexOf(e.target as HTMLButtonElement);
      if (index < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.key === "ArrowLeft" ? index-1 : e.key === "ArrowRight" ? index+1 :
        e.key === "Home" ? 0 : e.key === "End" ? keys.length-1 : null;
      if (target == null) return;
      e.preventDefault();
      keys[target]?.focus();
    }}>
      {legs.map(segment => {
        const {pair,mode,plan} = segment;
        const {event,place} = pair.to;
        const Icon = icons[mode];
        const past = Date.parse(event.end) <= now;
        const tight = !past && plan.shortBy > 0;
        const time = legClock(event.start);
        const title = event.title || place.name;
        const minutes = segment.result && plan.routeState !== "stale" ? plan.doorToDoorMinutes : null;
        const summary = plan.status === "overlap" ? "时间重叠" : minutes == null ? "待查询" : (plan.reference ? "约 " : "") + minutes + " 分";
        const description = [time, title, pair.from.place.name+" → "+place.name, modeName(mode),summary,
          tight && plan.status !== "overlap" && "时间紧张"].filter(Boolean).join(" · ");
        return <button key={pair.id} type="button" title={description} aria-label={description}
          aria-pressed={active === pair.id} data-past={past} data-tight={tight}
          onClick={()=>onOpen(segment)}>
          <time dateTime={event.start}>{time}</time>
          <strong>{title}</strong>
          <span><Icon size={14} strokeWidth={1.8} aria-hidden="true"/>{summary}</span>
        </button>;
      })}
    </div>
  </nav>;
}
