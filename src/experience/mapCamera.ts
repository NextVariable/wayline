import { useEffect, useRef } from "react";

type MapGestureSource = {
  getContainer(): HTMLElement;
  on(event: string, handler: () => void): unknown;
  off(event: string, handler: () => void): unknown;
};

/** Provider results and layout changes may adjust automatic framing until the user takes the camera. */
export function useMapCameraIntent(map: MapGestureSource | null, command: string) {
  const current = useRef(command);
  const manual = useRef<string | null>(null);
  current.current = command;
  useEffect(() => {
    if (!map) return;
    const view = map.getContainer();
    const hold = () => { manual.current = current.current; };
    const touch = (event: TouchEvent) => { if (event.touches.length > 1) hold(); };
    map.on("dragstart", hold);
    view.addEventListener("wheel", hold, {capture:true, passive:true});
    view.addEventListener("touchstart", touch, {passive:true});
    return () => {
      map.off("dragstart", hold);
      view.removeEventListener("wheel", hold, true);
      view.removeEventListener("touchstart", touch);
    };
  }, [map]);
  return manual;
}

export function mapPadding(detail: boolean) {
  const mobile = window.matchMedia("(max-width:700px)").matches;
  const routePanel=document.querySelector<HTMLElement>("[data-direction] .passage-panel");
  if(routePanel){
    const r=routePanel.getBoundingClientRect();
    const left=routePanel.closest("[data-direction=A]");
    if(mobile)return {top:121,bottom:Math.min(innerHeight-215,innerHeight-r.top+60),left:36,right:36};
    if(left && innerWidth<=970)return {top:128,bottom:92,left:r.right+42,right:62};
    return left ? {top:133,bottom:99,left:r.right+80,right:108}
      : {top:147,bottom:innerHeight-r.top+109,left:124,right:124};
  }
  // In the docked workspace the map already excludes the rail and the mobile timeline.
  const viewport = document.querySelector<HTMLElement>(".unified-workspace > .workspace-map");
  if (viewport?.parentElement?.matches(".spatial-workspace")) {
    const map = viewport.getBoundingClientRect();
    const panel = viewport.parentElement.querySelector(viewport.parentElement.matches(".trip-detail-workspace") ? ".business-trips-panel" : ".workspace-sidebar")?.getBoundingClientRect();
    const controls=viewport.querySelector(".map-controls")?.getBoundingClientRect();
    const overview=viewport.querySelector(".day-connections")?.getBoundingClientRect();
    const docked = overview && (!mobile || overview.top > map.top + 170);
    const top=mobile?Math.max(112, ((!docked && overview?.bottom) || controls?.bottom || 0)-map.top+10):90;
    const bottom = docked ? map.bottom - overview.top + 36 :
      mobile && panel ? map.bottom - panel.top + 42 : 48;
    return {top, bottom: Math.max(24, Math.min(map.height - 186, bottom)),
      left: !mobile && panel ? Math.min(panel.right - map.left + 32, map.width * .56) : 32, right: mobile ? 38 : Math.max(72,controls?.width ? map.right-controls.left+20 : 0)};
  }
  if (viewport) {
    const x = Math.min(mobile ? 54 : 112, Math.floor(viewport.clientWidth / 6));
    const y = Math.min(34, Math.floor(viewport.clientHeight / 8));
    return {top:y, bottom:y, left:x, right:x};
  }
  const header = document.querySelector<HTMLElement>(".workspace-header");
  const railInset = header ? parseFloat(getComputedStyle(header).left) || 24 : 24;
  const railWidth =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--sidebar-width",
      ),
    ) || 380;
  return {
    top: mobile ? 152 : 48,
    bottom: mobile
      ? Math.round(window.innerHeight * (detail ? 0.61 : 0.54)) + 64
      : 64,
    left: mobile ? 40 : railWidth + railInset + 24,
    right: mobile ? 72 : 80,
  };
}

export function onMapResize(
  fit: () => void,
  map: {
    on: (type: string, handler: () => void) => unknown;
    off: (type: string, handler: () => void) => unknown;
  },
) {
  let frame = 0;
  const resize = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  };
  window.addEventListener("resize", resize);
  window.addEventListener("wayline:sheet-settled", resize);
  map.on("resize", resize);
  const container = document.querySelector(".workspace-map");
  const initial = container?.getBoundingClientRect();
  let size = initial ? `${initial.width}:${initial.height}` : "";
  const observer = new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (!rect) return;
    const next = `${rect.width}:${rect.height}`;
    if (next !== size) {
      size = next;
      resize();
    }
  });
  if (container) observer.observe(container);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    map.off("resize", resize);
    window.removeEventListener("resize", resize);
    window.removeEventListener("wayline:sheet-settled", resize);
  };
}
