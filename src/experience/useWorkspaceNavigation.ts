import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { OverlayPanel } from "./navigation";

interface DeferredTask {
  ready: () => boolean;
  preload: () => Promise<unknown>;
}

export function useWorkspaceNavigation<Workflows extends Record<string, DeferredTask>>(workflows: Workflows, legacyTransition = false) {
  const [activeOverlay, commitOverlay] = useState<OverlayPanel | null>(null);
  const [loadingWorkflow, setLoadingWorkflow] = useState<keyof Workflows | null>(null);
  const workflowRequest = useRef(0);
  const panelTransition = useRef<ViewTransition | null>(null);
  const cancelPendingWorkflow = useCallback(() => {
    workflowRequest.current++;
    setLoadingWorkflow(null);
  }, []);
  const setActiveOverlay = useCallback((panel: OverlayPanel | null) => {
    cancelPendingWorkflow();
    commitOverlay(panel);
  }, [cancelPendingWorkflow]);
  const presentWorkspace = (update: () => void, direction?: "forward" | "back") => {
    cancelPendingWorkflow();
    if (!legacyTransition || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      update();
      return;
    }
    panelTransition.current?.skipTransition();
    const root = document.documentElement;
    root.classList.add("wayline-panel-transition");
    if (direction) root.dataset.waylinePanelDirection = direction;
    else delete root.dataset.waylinePanelDirection;
    const transition = document.startViewTransition(() => {
      if (panelTransition.current === transition) flushSync(update);
    });
    panelTransition.current = transition;
    const cleanup = () => {
      if (panelTransition.current !== transition) return;
      panelTransition.current = null;
      root.classList.remove("wayline-panel-transition");
      delete root.dataset.waylinePanelDirection;
    };
    void transition.finished.then(cleanup, cleanup);
  };
  const openWorkflow = (name: keyof Workflows, update: () => void, direction?: "forward") => {
    const workflow = workflows[name];
    const request = ++workflowRequest.current;
    const show = () => {
      if (workflowRequest.current === request) presentWorkspace(update, direction);
    };
    if (workflow.ready()) show();
    else {
      setLoadingWorkflow(name);
      void workflow.preload().then(show, () => {
        // The existing error boundary supplies recovery for a failed download.
        show();
      });
    }
  };
  useEffect(() => {
    const warm = () => Object.values(workflows).forEach(workflow => { void workflow.preload().catch(() => {}); });
    const timer = window.setTimeout(warm, 400);
    return () => { window.clearTimeout(timer); panelTransition.current?.skipTransition(); };
  }, [workflows]);
  return {activeOverlay, setActiveOverlay, cancelPendingWorkflow, presentWorkspace, openWorkflow, loadingWorkflow};
}
