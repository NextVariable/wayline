import { CalendarDays, ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import { Control } from "./Controls";

export function DateNavigator({ date, today, label, dates, onChange, onManage }: {
  date: string; today: string; label: string;
  dates: { key: string; label: string }[];
  onChange: (date: string) => void; onManage: () => void;
}) {
  const popover = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss=(event:PointerEvent)=>{
      const menu=popover.current;
      if(menu?.open && !event.composedPath().includes(menu))menu.open=false;
    };
    document.addEventListener("pointerdown",dismiss,true);
    return ()=>document.removeEventListener("pointerdown",dismiss,true);
  },[]);
  const choose = (key: string) => {
    if (popover.current) popover.current.open = false;
    onChange(key);
    popover.current?.querySelector("summary")?.focus({ preventScroll: true });
  };
  return <details ref={popover} className="today-date-browser"
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }}
    onKeyDown={event => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
    <summary><CalendarDays size={16} aria-hidden="true" />{label}<ChevronDown size={13} aria-hidden="true" /></summary>
    <div className="today-date-menu experience-popover">
      <label className="v2-date-input">日期<input aria-label="跳到指定日期" type="date" value={date}
        onChange={event => { if (event.target.value) choose(event.target.value); }} /></label>
      <div className="workspace-date-strip" role="group" aria-label="选择日期">
        {dates.map(option => <Control key={option.key} aria-pressed={option.key === date} onClick={() => choose(option.key)}>
          {option.key === today ? `今天 · ${option.label}` : option.label}
        </Control>)}
        {date !== today && !dates.some(option => option.key === today) && <Control onClick={() => choose(today)}>回到今天</Control>}
      </div>
      <Control onClick={() => { if (popover.current) popover.current.open = false; onManage(); }}>编辑与筛选日程</Control>
    </div>
  </details>;
}
