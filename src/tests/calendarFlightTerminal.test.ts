import { describe, expect, it } from "vitest";
import { namedRoute, orderKind } from "../../shared/travel-order.mjs";

describe("transport numbers beside terminal identifiers", () => {
  it("keeps both terminals in a flight itinerary", () => {
    const title = "航班 AB4321｜甲城机场 T1 → 乙城机场 T2";
    expect(orderKind(title)).toBe("flight");
    expect(namedRoute(title)).toEqual(["甲城机场 T1", "乙城机场 T2"]);
  });
  it("continues to parse a T-series train", () => {
    const title = "车次 T12 甲站 → 乙站";
    expect(orderKind(title)).toBe("rail");
    expect(namedRoute(title)).toEqual(["甲站", "乙站"]);
  });
});
