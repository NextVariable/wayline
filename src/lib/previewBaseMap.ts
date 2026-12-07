import type { AMapInstance } from "./amapTypes";

const TILE_SIZE = 256;
const cameraEvents = ["mapmove", "zoomchange", "moveend", "zoomend"];
const maxLatitude = 85.05112878;
const toRadians = Math.PI / 180;
const exhibitParentOrigins = new Set([
  "https://francis-site.pages.dev",
  "https://wayline-exhibit-check.francis-site.pages.dev",
]);

function projectTileCenter(lng: number, lat: number, tileCount: number) {
  const radians = Math.max(-maxLatitude, Math.min(maxLatitude, lat)) * toRadians;
  return {
    x: ((lng + 180) / 360) * tileCount,
    y: ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * tileCount,
  };
}

// AMap's official raster imagery is aligned to the existing AMap camera in GCJ-02.
// Markers, route overlays and input continue to run in the JS API.
export function mountPreviewBaseMap(map: AMapInstance) {
  const host = map.getContainer();
  const layer = document.createElement("div");
  layer.className = "preview-amap-basemap";
  layer.setAttribute("aria-hidden", "true");
  host.prepend(layer);
  const images = new Map<string, HTMLImageElement>();
  const referrer = document.referrer ? new URL(document.referrer).origin : "";
  const embedded = window.parent !== window && exhibitParentOrigins.has(referrer);
  let reported = false;
  let animation = 0;

  function reportReady() {
    if (reported) return;
    reported = true;
    host.dataset.baseMapReady = "true";
    if (embedded) window.parent.postMessage({ type: "wayline-exhibit-ready" }, referrer);
  }

  function draw() {
    animation = 0;
    const zoom = map.getZoom();
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!Number.isFinite(zoom) || !width || !height) return;

    // The nearest tile level avoids nearly doubling baked-in text between zoom levels.
    const integerZoom = Math.round(zoom);
    const tileCount = 2 ** integerZoom;
    const pixels = TILE_SIZE * 2 ** (zoom - integerZoom);
    const { lng, lat } = map.getCenter();
    const center = projectTileCenter(lng, lat, tileCount);
    const left = center.x - width / (2 * pixels);
    const top = center.y - height / (2 * pixels);
    const currentTiles = new Set<string>();

    for (let y = Math.max(0, Math.floor(top)); y < Math.min(tileCount, Math.ceil(top + height / pixels)); y++) {
      for (let x = Math.floor(left); x < Math.ceil(left + width / pixels); x++) {
        const id = `${integerZoom}/${x}/${y}`;
        currentTiles.add(id);
        let image = images.get(id);
        if (!image) {
          image = document.createElement("img");
          image.alt = "";
          image.draggable = false;
          const column = ((x % tileCount) + tileCount) % tileCount;
          const shard = 1 + ((column + y) % 4);
          image.addEventListener("load", reportReady, { once: true });
          image.src = `https://wprd0${shard}.is.autonavi.com/appmaptile?x=${column}&y=${y}&z=${integerZoom}&size=1&scl=1&style=7`;
          layer.append(image);
          images.set(id, image);
        }
        image.style.width = image.style.height = `${Math.ceil(pixels)}px`;
        image.style.transform = `translate(${Math.round((x - left) * pixels)}px,${Math.round((y - top) * pixels)}px)`;
      }
    }

    for (const [id, image] of images) {
      if (currentTiles.has(id)) continue;
      image.remove();
      images.delete(id);
    }
  }

  function schedule() {
    if (!animation) animation = requestAnimationFrame(draw);
  }

  const resize = new ResizeObserver(schedule);
  resize.observe(host);
  cameraEvents.forEach(event => map.on(event, schedule));
  schedule();

  return () => {
    resize.disconnect();
    cameraEvents.forEach(event => map.off(event, schedule));
    cancelAnimationFrame(animation);
    layer.remove();
    delete host.dataset.baseMapReady;
  };
}
