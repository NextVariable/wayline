import type { ReactNode, Ref } from "react";
import { JourneyIcon } from "./JourneyIcon";
import { Control } from "./Controls";
import type { MainArea } from "./navigation";

const areas = [
  { key: "today", label: "今天" },
  { key: "trips", label: "行程" },
  { key: "history", label: "历史" },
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
  current?: MainArea;
  onArea: (area: MainArea) => void;
  onSearch: () => void;
  onAdd: () => void;
  onAsk: () => void;
  onSettings: () => void;
  settingsOpen: boolean;
  searching: boolean;
  asking: boolean;
  loading: boolean;
  assistantRef: Ref<HTMLButtonElement>;
  children?: ReactNode;
}

export function WorkspaceHeader({ current, onArea, onSearch, onAdd, onAsk, onSettings, settingsOpen, searching, asking, loading, assistantRef, children }: HeaderProps) {
  return <header className="workspace-header experience-header waypoint">
    {loading && <span className="workspace-loading-indicator" role="status"><span className="sr-only">正在打开页面</span></span>}
    <Wordmark onHome={() => onArea("today")} />
    <nav className="workspace-nav" aria-label="工作区">
      {areas.map(({ key, label }) =>
        <Control key={key} aria-label={label} aria-current={key === current ? "page" : undefined} onClick={() => onArea(key)}>
          <JourneyIcon name={key} /><span>{label}</span>
        </Control>
      )}
    </nav>
    {children}
    <div className="workspace-main-actions">
      <Control tone="icon" className="workspace-search-entry" aria-label="搜索与收藏" aria-pressed={searching} onClick={onSearch}><JourneyIcon name="search" /><span>搜索</span></Control>
      <Control tone="accent" className="workspace-add" aria-label="添加安排" onClick={onAdd}><JourneyIcon name="add" /><span>添加安排</span></Control>
      <Control ref={assistantRef} tone="icon" className="workspace-assistant-entry" aria-label="问 Wayline" aria-expanded={asking} onClick={onAsk}><JourneyIcon name="ask" /><span>助手</span></Control>
      <Control tone="icon" className="workspace-settings" aria-label="设置" aria-expanded={settingsOpen} onClick={onSettings}><JourneyIcon name="settings" /><span>设置</span></Control>
    </div>
  </header>;
}
