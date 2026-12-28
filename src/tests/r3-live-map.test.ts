import { expect, test } from "vitest";
import { dayStyle, describeStyle, fitInsets, labelOffset, requestedStyle } from "../r3/liveMapView";

const id = "a".repeat(32);
const origin = "https://wayline.example.com";
const resource = {name:origin + "/_AMapService/v4/map/styles?styleid=" + id, startTime:10, initiatorType:"xmlhttprequest"};

test("day and night statuses distinguish a selected style from its delivery and browser fallback", () => {
  expect(dayStyle(" amap://styles/" + id)).toBe(id);
  expect(dayStyle("amap://styles/invalid")).toBe("normal");
  expect(dayStyle()).toBe("normal");
  expect(describeStyle(id, id, false, true)).toContain("标准底图");
  expect(describeStyle(id, "amap://styles/normal", true, true)).toContain("标准底图");
  expect(describeStyle(id, undefined, true, true)).toContain("尚未确认");
  expect(describeStyle(id, "amap://styles/" + id, true, false)).toContain("未核实");
  expect(describeStyle(id, id, true, true)).toContain("已检测到样式请求");
  expect(describeStyle("dark", "amap://styles/dark", true, false)).toContain("夜间");
});
test("observations from other maps, prior themes, unrelated URLs and diagnostic checks do not certify the current style", () => {
  expect(requestedStyle([resource], id, 10, origin)).toBe(true);
  expect(requestedStyle([resource], id, 11, origin)).toBe(false);
  expect(requestedStyle([resource], "b".repeat(32), 0, origin)).toBe(false);
  expect(requestedStyle([{...resource,initiatorType:"fetch"}], id, 0, origin)).toBe(false);
  expect(requestedStyle([resource], id, 0, "https://other.example.com")).toBe(false);
  expect(requestedStyle([{...resource,name:"not a URL"}], id, 0, origin)).toBe(false);
});
test("fit avoids tools and duration label without consuming a raised sheet's entire map", () => {
  for(const [width,height] of [[320,92],[390,158],[390,358],[1024,800]]){
    const [top,bottom,left,right] = fitInsets(width,height,width<760,height>=300,60);
    expect(top+bottom).toBeLessThan(height);
    expect(left+right).toBeLessThan(width);
    if(height>300)expect(bottom).toBeGreaterThan(90);
  }
});
test("a long destination name stays in the visible map when the pin touches either edge", () => {
  expect(labelOffset(36,320,190)).toBe(69);
  expect(labelOffset(284,320,190)).toBe(-69);
  expect(labelOffset(160,320,190)).toBe(0);
});
