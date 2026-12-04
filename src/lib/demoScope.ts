import { isPublicPreview } from "./publicPreview";
import { isShowcase } from "./spatialMedia";

const DEMO_FLAG = "wayline.demo.active";
let unsavedMode: boolean | undefined;

export function readDemoMode() {
  if (isPublicPreview || isShowcase) return true;
  if (unsavedMode !== undefined) return unsavedMode;
  try { return sessionStorage.getItem(DEMO_FLAG) === "1"; } catch { return false; }
}

export function setDemoFlag(on: boolean) {
  if (isPublicPreview || isShowcase) return;
  try {
    if (on) sessionStorage.setItem(DEMO_FLAG, "1");
    else sessionStorage.removeItem(DEMO_FLAG);
    unsavedMode = undefined;
  } catch { unsavedMode = on; }
}
