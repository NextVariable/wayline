import { isPublicPreview } from "./publicPreview";

export const spatialMedia = {
  compact: "(max-width: 760px), (pointer: coarse)",
  reduced: "(prefers-reduced-motion: reduce)",
};

export const isShowcase = !isPublicPreview && typeof window !== "undefined" &&
  /^\/showcase\/?$/.test(window.location?.pathname ?? "");

export const isDesktopShowcase = isShowcase &&
  !window.matchMedia?.(spatialMedia.compact).matches;
