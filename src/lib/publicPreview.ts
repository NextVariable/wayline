/** Separate build for the public, static portfolio deployment. */
export const isPublicPreview = import.meta.env.MODE === "public-preview";
export const previewClock = Date.parse("2026-12-04T09:10:00+08:00");
