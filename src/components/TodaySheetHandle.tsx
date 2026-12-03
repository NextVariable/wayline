import { animate } from "framer-motion";
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

type Position = "peek" | "half" | "full";
const positions: Position[] = ["peek", "half", "full"];

function heights(panel: HTMLElement) {
  const peek = panel.querySelector(".today-sheet-grip")?.getAttribute("data-summary") === "true" ? 68 : 48;
  const bottom = Number.parseFloat(getComputedStyle(panel).bottom) || 0;
  const full = Math.max(96, Math.min(panel.parentElement?.clientHeight ?? window.innerHeight,window.visualViewport?.height ?? window.innerHeight) - bottom - 70);
  return { peek, half: Math.min(full, Math.max(300, full * .57)), full };
}

/** Only the grip captures pointers. Map gestures and timeline scrolling stay native. */
interface SheetProps {
  mobile: boolean;
  label?: string;
  summary?: { time: string; title: string; status: string };
}
export function TodaySheetHandle({ mobile, label = "今天的安排", summary }: SheetProps) {
  const grip = useRef<HTMLButtonElement>(null);
  const hasSummary = Boolean(summary);
  const [position, setPosition] = useState<Position>("half");
  const target = useRef<Position>("half");
  const animation = useRef<ReturnType<typeof animate> | null>(null);
  const drag = useRef<{ id:number; y:number; height:number; lastY:number; time:number; velocity:number } | null>(null);
  const moved = useRef(false);
  const settle = useCallback((next: Position, immediate = false) => {
    const panel = grip.current?.parentElement;
    if (!panel) return;
    animation.current?.stop();
    target.current = next;
    setPosition(next);
    panel.dataset.sheet = next;
    const content = panel.querySelector<HTMLElement>(".sidebar-scroll, .trip-panel-scroll");
    if (content) content.inert = next === "peek";
    const finish = () => window.dispatchEvent(new Event("wayline:sheet-settled"));
    if (!mobile) { finish(); return; }
    const apply = (value: number) => panel.parentElement?.style.setProperty("--today-sheet-height", value + "px");
    const end = heights(panel)[next];
    if (immediate || matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(end); finish(); return; }
    animation.current = animate(panel.getBoundingClientRect().height, end, {
      type:"spring", stiffness:410, damping:40, mass:.85, onUpdate:apply, onComplete:finish,
    });
  }, [mobile]);
  useLayoutEffect(() => {
    const panel = grip.current?.parentElement;
    if (!panel) return;
    const resize = () => settle(target.current, true);
    const reveal = () => { if (target.current === "peek") settle("half"); };
    settle("half", true);
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize",resize);
    window.addEventListener("wayline:reveal-today", reveal);
    return () => {
      animation.current?.stop();
      drag.current = null;
      panel.parentElement?.style.removeProperty("--today-sheet-height");
      delete panel.dataset.sheet;
      const content = panel.querySelector<HTMLElement>(".sidebar-scroll, .trip-panel-scroll");
      if (content) content.inert = false;
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize",resize);
      window.removeEventListener("wayline:reveal-today", reveal);
    };
  }, [settle]);
  useLayoutEffect(() => {
    if (target.current === "peek") settle("peek", true);
  }, [hasSummary, settle]);
  function end(e: PointerEvent<HTMLButtonElement>, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (cancel || !moved.current) { if (cancel) settle(target.current); return; }
    const panel = e.currentTarget.parentElement!;
    const sizes = heights(panel);
    const v = e.timeStamp - d.time < 100 ? d.velocity : 0;
    const projected = panel.getBoundingClientRect().height - Math.max(-1.8,Math.min(1.8,v)) * 145;
    settle(positions.reduce((a,b) => Math.abs(sizes[a]-projected) <= Math.abs(sizes[b]-projected) ? a : b));
  }
  return <button ref={grip} className="today-sheet-grip" type="button" data-summary={hasSummary}
    aria-label={mobile && position === "peek" && summary ? [summary.status, summary.time, summary.title, "展开时间线"].join("，") : mobile ? "调整时间线高度" : position === "peek" ? `展开${label}` : `收起${label}`}
    aria-expanded={position !== "peek"} title={mobile ? "拖动或点按调整高度" : undefined}
    onClick={e => { if (!moved.current || e.detail === 0) settle(mobile ? positions[(positions.indexOf(target.current)+1)%3] : target.current === "peek" ? "half" : "peek"); moved.current=false; }}
    onKeyDown={e => { if (!mobile || !["ArrowUp","ArrowDown","Home","End"].includes(e.key)) return;
      e.preventDefault(); settle(e.key==="Home"?"peek":e.key==="End"?"full":positions[Math.max(0,Math.min(2,positions.indexOf(target.current)+(e.key==="ArrowUp"?1:-1)))]); }}
    onPointerDown={e => { moved.current=false; if (!mobile || !e.isPrimary || e.button!==0) return;
      animation.current?.stop(); e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,y:e.clientY,height:e.currentTarget.parentElement!.getBoundingClientRect().height,lastY:e.clientY,time:e.timeStamp,velocity:0}; }}
    onPointerMove={e => { const d=drag.current; if(!d || d.id!==e.pointerId) return;
      const delta=d.y-e.clientY; if(Math.abs(delta)<3 && !moved.current)return;
      moved.current=true;
      const panel=e.currentTarget.parentElement!, sizes=heights(panel);
      d.velocity=(e.clientY-d.lastY)/Math.max(1,e.timeStamp-d.time); d.time=e.timeStamp; d.lastY=e.clientY;
      panel.parentElement?.style.setProperty("--today-sheet-height",Math.max(sizes.peek,Math.min(sizes.full,d.height+delta))+"px"); }}
    onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
    {mobile ? <>
      <span className="sheet-indicator" />
      {position === "peek" && summary && <span className="sheet-next-summary" aria-hidden="true">
        <span>{summary.status}</span><time>{summary.time}</time><strong>{summary.title}</strong><ChevronUp size={16}/>
      </span>}
    </> : position==="peek" ? <ChevronDown size={17}/> : <ChevronUp size={17}/>}
  </button>;
}
