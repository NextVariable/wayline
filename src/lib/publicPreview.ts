import { TIME_AWARE_CLOCK } from "./timeAwareCase";

/** Separate build for the public, static portfolio deployment. */
export const isPublicPreview = import.meta.env.MODE === "public-preview";
/** Every visitor replays the same 12/5–12/6 case, so the demo clock is fixed. */
export const previewClock = TIME_AWARE_CLOCK;

export const localExample=typeof document!=="undefined" && typeof document.querySelector==="function" && !!document.querySelector('meta[name="wayline-example"][content="local"]');
let publicMapKey: Promise<string> | undefined;

// Hand the first bootstrap result (including failure) to the map exactly once.
// A failed preload must not trigger an implicit retry before the user can recover.
let prepared: Promise<string> | undefined;
export function preparePublicMapKey(){
  if(!localExample || prepared)return;
  prepared=readPublicMapKey();
  void prepared.catch(()=>undefined);
}
export function readPublicMapKey():Promise<string> {
  if(prepared){const result=prepared;prepared=undefined;return result;}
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
