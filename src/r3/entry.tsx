import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import Workspace from "./Workspace";
import { spatialMedia } from "../lib/spatialMedia";
const Intro =
  new URLSearchParams(location.search).has("showcase") &&
  !matchMedia(spatialMedia.compact).matches &&
  !matchMedia(spatialMedia.reduced).matches
    ? lazy(() =>
        import("../components/SpatialShowcase").then((m) => ({
          default: m.SpatialShowcase,
        })),
      )
    : null;
createRoot(document.getElementById("root")!).render(
  Intro ? (
    <Suspense
      fallback={<div style={{ background: "#292b28", height: "100dvh" }} />}
    >
      <Intro>
        <Workspace />
      </Intro>
    </Suspense>
  ) : (
    <Workspace />
  ),
);
