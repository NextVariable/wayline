/** Separate build for the public, static portfolio deployment. */
export const isPublicPreview = import.meta.env.MODE === "public-preview";
export const previewClock = Date.parse("2026-12-04T09:10:00+08:00");

let publicMapKey: Promise<string> | undefined;

export function readPublicMapKey() {
  publicMapKey ??= fetch("/_AMapService/config", { signal: AbortSignal.timeout(9500) })
    .then(async response => {
      if (!response.ok) throw new Error("Map configuration unavailable");
      const { key } = await response.json();
      if (typeof key !== "string" || !/^[a-f0-9]{32}$/i.test(key)) throw new Error("Map configuration unavailable");
      return key;
    })
    .catch(error => {
      publicMapKey = undefined;
      throw error;
    });
  return publicMapKey;
}

export const isTimeAwarePreview = isPublicPreview && typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("case") === "time-aware";
