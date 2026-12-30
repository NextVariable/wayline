import { afterEach, describe, expect, it, vi } from "vitest";
import { mountPreviewBaseMap } from "../lib/previewBaseMap";
import type { AMapInstance } from "../lib/amapTypes";

class TestTile extends EventTarget {
  complete = false;
  naturalWidth = 0;
  style = {};
  dataset: Record<string, string> = {};
  remove = vi.fn();

  finish(loaded: boolean) {
    this.complete = true;
    this.naturalWidth = loaded ? 256 : 0;
    this.dispatchEvent(new Event(loaded ? "load" : "error"));
  }
}

function mountTiles() {
  const tiles: TestTile[] = [];
  const host = { clientWidth: 420, clientHeight: 360, prepend: vi.fn(), dataset: {} };
  const layer = { append: vi.fn((tile: TestTile) => tiles.push(tile)), setAttribute: vi.fn(), remove: vi.fn() };
  let draw: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { draw = callback; return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("document", { createElement: (element: string) => element === "img" ? new TestTile() : layer, referrer: "" });
  vi.stubGlobal("window", { setTimeout, clearTimeout });
  const map = { getContainer: () => host, getZoom: () => 10, getCenter: () => ({lat: 31.2, lng: 121.4}), on: vi.fn(), off: vi.fn() };
  const onStatus = vi.fn();
  const mount = () => {
    const stop = mountPreviewBaseMap(map as unknown as AMapInstance, onStatus);
    draw?.(0);
    return stop;
  };
  return { mount, tiles, onStatus, host };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("public AMap basemap readiness", () => {
  it("waits for decoded tiles and reports failure only after every requested tile fails", () => {
    vi.useFakeTimers();
    const { mount, tiles, onStatus } = mountTiles();
    mount();
    expect(tiles.length).toBeGreaterThan(1);
    tiles[0].finish(false);
    expect(onStatus).not.toHaveBeenCalled();
    for (const tile of tiles.slice(1)) tile.finish(false);
    expect(onStatus).toHaveBeenCalledExactlyOnceWith("failed");
  });

  it("restores readiness by mounting fresh tiles on the same map", () => {
    vi.useFakeTimers();
    const { mount, tiles, onStatus, host } = mountTiles();
    const cleanup = mount();
    for (const tile of tiles) tile.finish(false);
    expect(host.dataset).toEqual({baseMapReady: "false"});
    cleanup();
    expect(host.dataset).toEqual({});
    const firstNewTile = tiles.length;
    mount();
    tiles[firstNewTile].finish(true);
    expect(host.dataset).toEqual({baseMapReady:"false"});
    expect(onStatus).toHaveBeenLastCalledWith("partial");
    for (const tile of tiles.slice(firstNewTile+1)) tile.finish(true);
    expect(onStatus.mock.calls).toEqual([["failed"], ["partial"], ["ready"]]);
    expect(host.dataset).toEqual({baseMapReady: "true"});
  });

  it("times out a stalled viewport and ignores events after disposal", () => {
    vi.useFakeTimers();
    const { mount, tiles, onStatus } = mountTiles();
    const cleanup = mount();
    vi.advanceTimersByTime(12000);
    expect(onStatus).toHaveBeenCalledExactlyOnceWith("failed");
    cleanup();
    tiles[0].finish(true);
    expect(onStatus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
