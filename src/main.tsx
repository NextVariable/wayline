import { isPublicPreview,localExample,preparePublicMapKey } from "./lib/publicPreview";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { isDesktopShowcase, spatialMedia } from "./lib/spatialMedia";
import { ToastProvider } from "./components/Toast";
import "./styles/globals.css";
import "./styles/m3.css";
import "./styles/experience.css";

// 高德 JS API 2.0 安全配置（必须在 SDK 加载前设置）
Object.assign(window, { _AMapSecurityConfig: import.meta.env.MODE==="mac" || import.meta.env.MODE==="hosted" || isPublicPreview || localExample
  ? { serviceHost: new URL("/_AMapService", window.location.origin).href }
  : { securityJsCode: import.meta.env.VITE_AMAP_SECURITY_CODE as string }
});

if (import.meta.env.MODE==="candidate" && localExample && new URLSearchParams(location.search).get("route")!=="r3") {
  // Parallel with initial workspace rendering. Only the candidate reads this chunk.
  preparePublicMapKey();
  void import("./components/MapView");
  if (new URLSearchParams(location.search).get("route")==="plus") void import("./experience/DecisionWorkspace");
}

const SpatialShowcase = import.meta.env.MODE === "public-preview" ? null : lazy(() =>
  import("./components/SpatialShowcase").then(({ SpatialShowcase }) => ({ default: SpatialShowcase })),
);
const showOpening = isDesktopShowcase && !matchMedia(spatialMedia.reduced).matches;

// A reload of the showcase should always begin at the room, even mid-scroll.
if (showOpening) history.scrollRestoration = "manual";
const requestingLive=["r3","personal"].includes(new URLSearchParams(location.search).get("route")??"");
const workspace = requestingLive && (localExample||isPublicPreview)
  ? <main>个人行程仅在私人工作台开放，请从本机启动 Wayline。</main> : <App />;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      {showOpening && SpatialShowcase ? <Suspense fallback={null}><SpatialShowcase>{workspace}</SpatialShowcase></Suspense> : workspace}
    </ToastProvider>
  </StrictMode>,
);
