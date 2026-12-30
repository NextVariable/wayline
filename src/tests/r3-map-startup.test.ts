import {afterEach,expect,test,vi} from "vitest";
import {sharedSdk, watchMapStage} from "../r3/mapStartup";

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});

test("a preloaded zero-size exhibit waits for layout and gives each visible stage a fresh deadline",()=>{
  vi.useFakeTimers();
  const events=new EventTarget();
  const doc=Object.assign(new EventTarget(),{hidden:false});
  vi.stubGlobal("window",Object.assign(events,{setTimeout}));
  vi.stubGlobal("document",doc);
  let resize=()=>{};
  vi.stubGlobal("ResizeObserver",class {
    constructor(callback:()=>void){resize=callback}
    observe(){}
    disconnect(){}
  });
  const host={clientWidth:0,clientHeight:0};
  const timeout=vi.fn(), mount=vi.fn();
  const clock=watchMapStage(host as HTMLElement,timeout);
  clock.next();
  vi.advanceTimersByTime(60000);
  clock.next(mount);
  expect(mount).not.toHaveBeenCalled();
  Object.assign(host,{clientWidth:1224,clientHeight:660});
  resize();resize();
  expect(mount).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(31000);
  clock.next();
  vi.advanceTimersByTime(31000);
  expect(timeout).not.toHaveBeenCalled();
  doc.hidden=true;
  doc.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(60000);
  expect(timeout).not.toHaveBeenCalled();
  doc.hidden=false;
  resize();
  vi.advanceTimersByTime(32001);
  expect(timeout).toHaveBeenCalledTimes(1);
  clock.stop();resize();
  vi.advanceTimersByTime(60000);
  expect(timeout).toHaveBeenCalledTimes(1);
});

test("late SDK completion serves retries without duplicate scripts; rejection unlocks a clean retry",async()=>{
  const reset=vi.fn();
  let complete!:(value:string)=>void;
  const load=vi.fn(()=>new Promise<string>(resolve=>{complete=resolve})).mockRejectedValueOnce(Error("offline"));
  const acquire=sharedSdk(load,reset);
  await expect(acquire()).rejects.toThrow("offline");
  expect(reset).toHaveBeenCalledTimes(1);
  const first=acquire();
  expect(acquire()).toBe(first);
  complete("ready");
  expect(await acquire()).toBe("ready");
  expect(load).toHaveBeenCalledTimes(2);
});

test("JS API 2.0 day requests are recognized only for the chosen theme and provider",async()=>{
  const {requestedStyle}=await import("../r3/liveMapView");
  const id="a".repeat(32);
  const observed=(name:string)=>requestedStyle([{name,initiatorType:"fetch",startTime:8}],id,7,"https://example.org");
  expect(observed("https://jsapi.amap.com/web/map/sytles?styleId="+id)).toBe(true);
  expect(observed("https://custyle.amap.com/web/rendering/vdata/getMergedStyleData?styleid="+id)).toBe(true);
  expect(observed("https://example.org/web/map/sytles?styleId="+id)).toBe(false);
  expect(observed("https://jsapi.amap.com/web/map/sytles?styleId=dark")).toBe(false);
});

test("a delayed SDK retries only the still active route",async()=>{
  const {onRouteSdkReady,registerRouteSdk,waitingForRouteSdk}=await import("../r3/sdkRoutes");
  const previous=vi.fn(), current=vi.fn();
  expect(waitingForRouteSdk()).toBe(true);
  onRouteSdkReady(previous)();
  onRouteSdkReady(current);
  registerRouteSdk({});
  registerRouteSdk({});
  await Promise.resolve();
  expect(waitingForRouteSdk()).toBe(false);
  expect(previous).not.toHaveBeenCalled();
  expect(current).toHaveBeenCalledTimes(1);
});
