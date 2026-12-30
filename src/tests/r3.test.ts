import { it, expect, vi, afterEach } from "vitest";
import {
  combine,
  events,
  legs,
  hm,
  calc,
  stops,
  queryRoute,
} from "../r3/journey";
import {
  analyze,
  answer,
  offset,
  night,
  classify,
  type Input,
} from "../r3/assistant";
const leg = "west-zhangjiang";
const options = combine([], leg);
const c: Input = {
  leg,
  options,
  chosen: options[0],
  reserve: 10,
  start: 975,
  deadline: 1040,
  now: 965,
  agenda: stops,
  delay: 0,
  jam: 0,
  prep: 45,
  sleep: 8,
  checkout: 15,
  all: { [leg]: options[0] },
};
afterEach(() => vi.unstubAllGlobals());
it("keeps both modes and a matching schedule for all eight transfers", () => {
  expect(legs).toHaveLength(8);
  for (const key of legs) {
    const [s, e] = events(key);
    expect(s.day).toEqual(e.day);
    expect(new Set(combine([], key).map((o) => o.mode)).size).toEqual(2);
    for (const opt of combine([], key)) {
      expect(opt.mins).toBeGreaterThan(0);
      if (opt.stages) expect(opt.stages.length).toEqual(opt.via.length + 1);
    }
  }
});
it("separates deadline, reserve and reversible delays", () => {
  expect(hm(calc(975, 1040, 33, 10).latest)).toBe("16:37");
  expect(calc(975, 1040, 41, 10, 15)).toMatchObject({
    eta: 1031,
    margin: 9,
    slack: -1,
  });
  expect(analyze({ ...c, jam: 8 }).detail).toContain("16:29");
  expect(analyze({ ...c, chosen: undefined }).headline).toContain("由你来选");
});
it.each([
  ["我再晚走二十五分钟还赶得及吗", "later"],
  ["出发的时间怎么算的", "why"],
  ["明早最晚什么时候起床", "night"],
  ["换地铁呢", "compare"],
  ["今天哪一段最紧张", "risk"],
  ["明天还有什么安排", "schedule"],
  ["中午有空吃饭吗", "meal"],
  ["购买了去程车票吗", "ticket"],
  ["现在该动身了吗", "leave"],
  ["火星为什么是红色", "unknown"],
])("recognizes %s", (q, intent) => expect(classify(q)).toBe(intent));
it("grounds follow-up mode changes, exact times and clocks in the current leg", () => {
  expect(offset("推迟二十五分钟", 975)).toEqual(25);
  expect(answer("晚走二十分钟呢", c)).toContain("17:08");
  expect(answer("换地铁呢", { ...c, delay: 20 })).toContain("17:40");
  expect(answer("16:50才出发呢", c)).toContain("17:23");
  expect(answer("今天哪段时间最紧？", c)).toContain("最紧");
  expect(answer("明天还有什么安排", c)).toContain("长江商学院");
  expect(answer("为什么？", c)).toContain("16:37");
  expect(answer("我现在该走了吗", c)).toContain("16:37");
});
it("does not move the morning departure for longer checkout", () => {
  const a = night(c),
    b = night({ ...c, checkout: 30 });
  expect(b.up).toEqual(a.up - 15);
  expect(b.depart).toEqual(a.depart);
});
it("requests the Wayline service, validates source, geometry and freshness", async () => {
  const path = [
    [121.46, 31.162],
    [121.617, 31.186],
  ];
  const payload = {
    observedAt: Date.now(),
    source: "amap",
    id:leg, mode:"driving",
    alternatives: [
          {
            segments: [{ path, kind: "road" }],
            index: 0,
            duration: 1928,
            distance: 18962,
            traffic: [],
            missing: 0,
          },
    ],
  };
  const mock = vi.fn(async () => Response.json(payload));
  vi.stubGlobal("fetch", mock);
  const signal = new AbortController().signal;
  const result = await queryRoute(leg, "driving", signal);
  expect(result[0].shape?.segments[0].path).toEqual(path);
  expect(mock).toHaveBeenCalledWith(
    `/_AMapService/route/${leg}/driving`,
    expect.objectContaining({ signal }),
  );
  await expect(queryRoute(leg, "transit", signal)).rejects.toThrow("wrong leg");
  payload.mode="transit";
  payload.observedAt = Date.now() - 1800001;
  await expect(queryRoute(leg, "transit", signal)).rejects.toThrow();
  payload.observedAt = Date.now();
  payload.mode="driving";
  payload.source = "mock";
  await expect(queryRoute(leg, "driving", signal)).rejects.toThrow();
});
it("explains transfers and distinguishes the upcoming connection from the current one", () => {
  expect(answer("具体怎么换乘", c)).toContain("御桥");
  expect(answer("下一程到酒店多久", c)).toContain("虹桥中心酒店");
  expect(
    answer("时间冲突吗", {
      ...c,
      agenda: [...stops, { ...stops[6], title: "新约" }],
    }),
  ).toContain("新约");
  expect(answer("为什么？", { ...c, delay: 20 })).toContain("16:35");
});
