import { TIME_AWARE_CLOCK } from "./timeAwareCase";

/** Separate build for the public, static portfolio deployment. */
export const isPublicPreview = import.meta.env.MODE === "public-preview";
/** Every visitor replays the same 12/5–12/6 case, so the demo clock is fixed. */
export const previewClock = TIME_AWARE_CLOCK;

export const localExample=typeof document!=="undefined" && typeof document.querySelector==="function" && !!document.querySelector('meta[name="wayline-example"][content="local"]');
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
