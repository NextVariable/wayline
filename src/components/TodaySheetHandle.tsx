import { animate } from "framer-motion";
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Control } from "../experience/Controls";
import { sheetDetents, sheetPositions, sheetTakesScroll, snapSheet, type SheetPosition } from "../experience/sheetGesture";

interface SheetProps {
  mobile: boolean;
  label?: string;
  initialPosition?: SheetPosition;
  onPositionChange?: (position: SheetPosition) => void;
  summary?: { time: string; title: string; status: string };
}
interface Drag {
  id: number;
  y: number;
  height: number;
  lastY: number;
  time: number;
  velocity: number;
  sizes: ReturnType<typeof sheetDetents>;
  moved: boolean;
}
const scrollable = ".sidebar-scroll, .trip-panel-scroll";

export function TodaySheetHandle({ mobile, label = "今天的安排", summary, initialPosition = "half", onPositionChange }: SheetProps) {
  const grip = useRef<HTMLButtonElement>(null);
  const hasSummary = Boolean(summary);
  const [position, setPosition] = useState<SheetPosition>(initialPosition);
  const target = useRef<SheetPosition>(initialPosition);
  const reportPosition = useRef(onPositionChange);
  reportPosition.current = onPositionChange;
  const animation = useRef<ReturnType<typeof animate> | null>(null);
  const drag = useRef<Drag | null>(null);
  const cancelClick = useRef(false);
  const frame = useRef(0);
  const height = useRef(0);

  const apply = useCallback((value: number) => {
    height.current = value;
    grip.current?.parentElement?.parentElement?.style.setProperty("--today-sheet-height", value + "px");
  }, []);
  const settle = useCallback((next: SheetPosition, immediate = false) => {
    const panel = grip.current?.parentElement;
    if (!panel) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    animation.current?.stop();
    target.current = next;
    setPosition(next);
    reportPosition.current?.(next);
    panel.dataset.sheet = next;
    const content = panel.querySelector<HTMLElement>(scrollable);
    if (content) content.inert = next === "peek";
    const finish = () => window.dispatchEvent(new Event("wayline:sheet-settled"));
    if (!mobile) { finish(); return; }
    const end = sheetDetents(panel, hasSummary)[next];
    if (immediate || matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(end); finish(); return; }
    animation.current = animate(panel.getBoundingClientRect().height, end, {
      type: "spring", stiffness: 410, damping: 40, mass: .85, onUpdate: apply, onComplete: finish,
    });
  }, [apply, hasSummary, mobile]);

  const begin = useCallback((panel: HTMLElement, id: number, y: number, time: number): Drag => {
    animation.current?.stop();
    return { id, y, lastY: y, time, height: panel.getBoundingClientRect().height, velocity: 0, moved: false, sizes: sheetDetents(panel, hasSummary) };
  }, [hasSummary]);
  const move = useCallback((d: Drag, y: number, time: number) => {
    const delta = d.y - y;
    if (!d.moved && Math.abs(delta) < 5) return 0;
    d.moved = true;
    d.velocity = (d.lastY - y) / Math.max(1, time - d.time);
    d.lastY = y;
    d.time = time;
    height.current = Math.max(d.sizes.peek, Math.min(d.sizes.full, d.height + delta));
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      apply(height.current);
    });
    return Math.max(0, d.height + delta - d.sizes.full);
  }, [apply]);
  const end = useCallback((d: Drag, time: number, cancel = false) => {
    if (cancel || !d.moved) settle(target.current);
    else settle(snapSheet(d.sizes, height.current, time - d.time < 110 ? d.velocity : 0));
  }, [settle]);

  useLayoutEffect(() => {
    const panel = grip.current?.parentElement;
    if (!panel) return;
    const resize = () => { if (!drag.current) settle(target.current, true); };
    const reveal = () => { if (target.current === "peek") settle("half"); };
    settle(target.current, true);
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    window.addEventListener("wayline:reveal-today", reveal);
    return () => {
      animation.current?.stop();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      drag.current = null;
      panel.parentElement?.style.removeProperty("--today-sheet-height");
      delete panel.dataset.sheet;
      const content = panel.querySelector<HTMLElement>(scrollable);
      if (content) content.inert = false;
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.removeEventListener("wayline:reveal-today", reveal);
    };
  }, [settle]);

  // Touches that begin on content scroll normally at full height.
  // At the scroll boundary the same gesture can resize the sheet, then use remaining travel to scroll.
  useLayoutEffect(() => {
    const panel = grip.current?.parentElement;
    const content = panel?.querySelector<HTMLElement>(scrollable);
    if (!mobile || !panel || !content) return;
    let start: { id: number; x: number; y: number } | null = null;
    let contentDrag: Drag | null = null;
    let scrollBefore = 0;
    const startTouch = (event: TouchEvent) => {
      const t = event.touches[0];
      const el = event.target instanceof HTMLElement ? event.target : null;
      if (event.touches.length !== 1 || !t || el?.closest("input, textarea, select, [contenteditable=true]")) return;
      start = {id:t.identifier, x:t.clientX, y:t.clientY};
    };
    const moveTouch = (event: TouchEvent) => {
      if (!start || event.touches.length !== 1 || !event.cancelable) return;
      const t = Array.from(event.touches).find(item => item.identifier === start?.id);
      if (!t) return;
      const delta = start.y - t.clientY;
      if (!contentDrag) {
        if (Math.abs(delta) < 8 || Math.abs(delta) < Math.abs(t.clientX - start.x)) return;
        const current = panel.getBoundingClientRect().height;
        if (!sheetTakesScroll(delta, content.scrollTop, current, sheetDetents(panel, hasSummary).full)) {
          // Start a possible resize from the most recent native scroll position.
          start.y = t.clientY;
          return;
        }
        scrollBefore = content.scrollTop;
        contentDrag = begin(panel, t.identifier, start.y, event.timeStamp);
      }
      event.preventDefault();
      content.scrollTop = scrollBefore + move(contentDrag, t.clientY, event.timeStamp);
    };
    const finish = (event: TouchEvent) => {
      if (contentDrag) end(contentDrag, event.timeStamp, event.type === "touchcancel");
      start = null;
      contentDrag = null;
    };
    content.addEventListener("touchstart", startTouch, {passive:true});
    content.addEventListener("touchmove", moveTouch, {passive:false});
    content.addEventListener("touchend", finish, {passive:true});
    content.addEventListener("touchcancel", finish, {passive:true});
    return () => {
      content.removeEventListener("touchstart", startTouch);
      content.removeEventListener("touchmove", moveTouch);
      content.removeEventListener("touchend", finish);
      content.removeEventListener("touchcancel", finish);
    };
  }, [begin, end, hasSummary, mobile, move]);

  function finishGrip(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    cancelClick.current = d.moved;
    end(d, event.timeStamp, cancel);
  }

  return <Control ref={grip} className="today-sheet-grip" data-summary={hasSummary}
    aria-label={mobile && position === "peek" && summary ? [summary.status, summary.time, summary.title, "展开时间线"].filter(Boolean).join("，") : mobile ? "调整时间线高度" : position === "peek" ? `展开${label}` : `收起${label}`}
    aria-expanded={position !== "peek"} title={mobile ? "拖动或点按调整高度" : undefined}
    onClick={event => {
      if (!cancelClick.current || event.detail === 0) settle(mobile ? sheetPositions[(sheetPositions.indexOf(target.current) + 1) % 3] : target.current === "peek" ? "half" : "peek");
      cancelClick.current = false;
    }}
    onKeyDown={event => {
      if (!mobile || !["ArrowUp","ArrowDown","Home","End"].includes(event.key)) return;
      event.preventDefault();
      settle(event.key === "Home" ? "peek" : event.key === "End" ? "full" :
        sheetPositions[Math.max(0, Math.min(2, sheetPositions.indexOf(target.current) + (event.key === "ArrowUp" ? 1 : -1)))]);
    }}
    onPointerDown={event => {
      cancelClick.current = false;
      const panel = event.currentTarget.parentElement;
      if (!panel || !mobile || !event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = begin(panel, event.pointerId, event.clientY, event.timeStamp);
    }}
    onPointerMove={event => { if (drag.current?.id === event.pointerId) move(drag.current, event.clientY, event.timeStamp); }}
    onPointerUp={event => finishGrip(event)} onPointerCancel={event => finishGrip(event, true)} onLostPointerCapture={event => finishGrip(event, true)}>
    {mobile ? <>
      <span className="sheet-indicator" />
      {position === "peek" && summary && <span className="sheet-next-summary" aria-hidden="true">
        <span>{summary.status}</span>{summary.time && <time>{summary.time}</time>}<strong>{summary.title}</strong><ChevronUp size={16} />
      </span>}
    </> : position === "peek" ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
  </Control>;
}
