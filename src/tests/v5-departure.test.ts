import { describe, expect, it } from "vitest";
import { itineraryAnswer } from "../lib/itineraryAnswer";
import type { CopilotCommuteInput } from "../lib/aiContext";

const day = "2026-12-05";
const time = (clock: string) => day + "T" + clock + ":00+08:00";
const events = [
  { id: "a", title: "展览", placeName: "西岸", start: time("13:15"), end: time("16:15") },
  { id: "b", title: "参访", placeName: "张江", start: time("17:20"), end: time("18:00") },
];
const road: CopilotCommuteInput = {
  fromEventId: "a", toEventId: "b", mode: "driving", status: "ok",
  availableMinutes: 65, routeMinutes: 28, accessMinutes: 8, bufferMinutes: 10,
  remainingMinutes: 19, latestDeparture: time("16:34"), source: "synthetic",
};
function ask(message:string, leg = road, date = day, at = "16:15") {
  return itineraryAnswer(message, { events, bookings: [], actions: [], commutes: [leg] }, Date.parse(time(at)), date);
}

describe("local travel decisions", () => {
  it("identifies the example and counts access once, keeping reserve separate", () => {
    const response = ask("我现在应该出发吗？");
    expect(response).toContain("模拟");
    expect(response).toContain("36 分钟");
    expect(response?.match(/16:34/g)).toHaveLength(1);
    expect(ask("哪段路最紧张？")).toContain("余 19 分钟");
    expect(ask("现在该走吗", road, day, "16:36")).toContain("已过建议出发时间");
  });
  it.each([{ pending:true }, {status:"stale"}, { remainingMinutes:null }, { latestDeparture:"invalid" }])(
    "does not offer a departure or rank a transfer with %j", patch => {
      expect(ask("现在要出发吗", {...road,...patch})).toContain("不能确定");
      expect(ask("哪段通勤风险最大", {...road,...patch})).toContain("还没有");
    });
  it("does not use a selected future day for now", () => {
    expect(ask("现在出发吗", road, "2026-12-06")).toContain("回到今天");
  });
});
