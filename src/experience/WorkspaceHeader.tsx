import type { ReactNode, Ref } from "react";
import { CalendarDays, History, MessageCircle, Plus, Search, Settings2, BriefcaseBusiness } from "lucide-react";
import { ActionMenu } from "../components/ActionMenu";
import { Control } from "./Controls";
import type { MainArea } from "./navigation";

const areas = [
  { key: "today", label: "今天", Icon: CalendarDays },
  { key: "trips", label: "行程", Icon: BriefcaseBusiness },
  { key: "history", label: "历史", Icon: History },
] as const;

export function Wordmark({ onHome }: { onHome: () => void }) {
  return <a className="wordmark" href="#" onClick={event => { event.preventDefault(); onHome(); }}>
    <svg className="wordmark-icon" aria-hidden="true" width="22" height="17" viewBox="0 1 32 23" fill="currentColor">
      <path d="M1.5 7.25 11.8 3l8.15 4.25v8l-1.25.5V8l-6.95-3.6L2.75 8v12l9.65-3.75 9.35 4.15 7.5-3.25V4.8l-8.3 3.15.58-1.47L30.5 3v15l-8.78 3.8-9.34-4.16L1.5 21.9Z" />
    </svg>
    <span>Wayline</span>
  </a>;
}

interface HeaderProps {
  current: MainArea;
  onArea: (area: MainArea) => void;
  onSearch: () => void;
  onAdd: () => void;
  onAsk: () => void;
  settings: { label: string; onSelect: () => void }[];
  searching: boolean;
  asking: boolean;
  loading: boolean;
  assistantRef: Ref<HTMLButtonElement>;
  children?: ReactNode;
}

export function WorkspaceHeader({ current, onArea, onSearch, onAdd, onAsk, settings, searching, asking, loading, assistantRef, children }: HeaderProps) {
  return <header className="workspace-header experience-header">
    {loading && <span className="workspace-loading-indicator" role="status"><span className="sr-only">正在打开页面</span></span>}
    <Wordmark onHome={() => onArea("today")} />
    <nav className="workspace-nav" aria-label="工作区">
      {areas.map(({ key, label, Icon }) =>
        <Control key={key} aria-label={label} aria-current={key === current ? "page" : undefined} onClick={() => onArea(key)}>
          <Icon size={18} strokeWidth={1.7} aria-hidden="true" /><span>{label}</span>
        </Control>
      )}
    </nav>
    {children}
    <div className="workspace-main-actions">
      <Control tone="icon" className="workspace-search-entry" aria-label="搜索与收藏" aria-pressed={searching} onClick={onSearch}><Search size={18} aria-hidden="true" /></Control>
      <Control tone="accent" className="workspace-add" aria-label="添加安排" onClick={onAdd}><Plus size={18} aria-hidden="true" /><span>添加安排</span></Control>
      <Control ref={assistantRef} tone="icon" className="workspace-assistant-entry" aria-label="问 Wayline" aria-expanded={asking} onClick={onAsk}><MessageCircle size={18} aria-hidden="true" /></Control>
      <ActionMenu label="账号与设置" className="workspace-settings" actions={settings}><Settings2 size={18} aria-hidden="true" /></ActionMenu>
    </div>
  </header>;
}
