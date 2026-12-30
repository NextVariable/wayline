import { afterEach, expect, it } from "vitest";
import { DEMO_NOW, createDemoMailbox, demoCalendarEntries, demoDay } from "../lib/demoWorkspace";
import { eventDay } from "../lib/tripDay";

const originalTZ = process.env.TZ;

afterEach(() => {
  process.env.TZ = originalTZ;
});

for (const zone of ["Asia/Shanghai", "Asia/Tokyo", "America/Los_Angeles"]) {
  it(`keeps demo days, timeline and grouping aligned in ${zone}`, () => {
    process.env.TZ = zone;
    // The case is anchored to Shanghai no matter where the host clock is.
    expect(demoDay(0)).toBe("2026-12-05");
    expect(demoDay(1)).toBe("2026-12-06");
    expect(DEMO_NOW).toBe(Date.parse("2026-12-05T08:10:00+08:00"));

    const events = demoCalendarEntries();
    const counts = new Map<string, number>();
    for (const event of events) {
      const key = eventDay(event);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    // Grouping follows the event timezone, so the host zone cannot split or merge a demo day.
    expect([...counts.keys()].sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-05", "2026-12-06"]);
    expect([counts.get("2026-12-01"), counts.get("2026-12-02"), counts.get("2026-12-05"), counts.get("2026-12-06")]).toEqual([1, 1, 9, 5]);
    expect(events.map(event => event.start)).toEqual([...events.map(event => event.start)].sort());
    expect(events.every(event => event.timezone === "Asia/Shanghai")).toBe(true);

    const mailbox = createDemoMailbox();
    expect(mailbox.orders.map(order => eventDay({ start: order.departAt, timezone: "Asia/Shanghai" })))
      .toEqual(["2026-12-05", "2026-12-06"]);
  });
}
