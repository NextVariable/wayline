import { isMapId, styleId } from "./mapConfigFields";

export function dayStyle(value?: string) {
  const id = styleId(value || "");
  return isMapId(id) ? id : "normal";
}

// Limit evidence to the current map/style selection. The manual endpoint check
// in StyleCheck uses fetch and must never count as proof of an SDK request.
export function requestedStyle(
  entries: Pick<PerformanceResourceTiming, "name" | "startTime" | "initiatorType">[],
  selected: string,
  since: number,
  origin: string,
) {
  if (!isMapId(selected)) return false;
  return entries.some(entry => {
    if (entry.startTime < since) return false;
    try {
      const url = new URL(entry.name);
      // JS API 2.0 fetches these directly (the first path is spelled "sytles" by AMap).
      if(url.origin==="https://jsapi.amap.com" && url.pathname==="/web/map/sytles")
        return url.searchParams.get("styleId")===selected;
      if(url.origin==="https://custyle.amap.com" && url.pathname==="/web/rendering/vdata/getMergedStyleData")
        return url.searchParams.get("styleid")===selected;
      if(entry.initiatorType==="fetch")return false;
      return ((url.origin === origin && url.pathname === "/_AMapService/v4/map/styles")
        || (url.origin === "https://webapi.amap.com" && url.pathname === "/v4/map/styles"))
        && url.searchParams.get("styleid") === selected;
    } catch {
      return false;
    }
  });
}

export function describeStyle(
  selected: string, reported: string | undefined, webgl: boolean | undefined, requested: boolean,
) {
  if (webgl === false) return "标准底图 · 当前设备未启用 WebGL，可开启浏览器图形加速后重试";
  const actual = styleId(reported || "");
  if (selected === "normal") return "标准底图 · 未配置专属样式";
  if (actual === "normal") return "高德正在使用标准底图";
  if (actual !== selected) return "尚未确认当前底图样式";
  if (selected === "dark") return "已选择夜间底图";
  return requested ? "已选择专属日间样式 · 已检测到样式请求" : "已选择专属日间样式 · 未核实样式请求";
}

// AMap order is top, bottom, left, right. Shrinking the phone sheet must
// always leave the SDK a positive visible rectangle, even in landscape.
export function fitInsets(width: number, height: number, mobile: boolean, badge: boolean, headerEnd: number) {
  const top = Math.min(Math.ceil(headerEnd) + (height < 260 ? 24 : 65), Math.floor(height * .44));
  const bottom = Math.min(badge ? 110 : mobile ? 54 : 42, Math.floor(height * .34));
  const left = Math.min(44, Math.floor(width * .18));
  const right = Math.min(mobile ? 44 : 103, Math.floor(width * .24));
  return [top, bottom, left, right];
}

export function labelOffset(x: number, width: number, labelWidth: number) {
  const gap = Math.min(width / 2, labelWidth / 2 + 10);
  return Math.round(Math.max(gap, Math.min(width - gap, x)) - x);
}
