import { TIME_AWARE_DAYS, TIME_AWARE_EVENTS, TIME_AWARE_PLACES } from "./timeAwareCase";
import { isPublicPreview, isTimeAwarePreview } from "./publicPreview";
import { isShowcase } from "./spatialMedia";
import { demoRoute } from "./demoRoute";
import type { CalendarEntry, PlaceResolution } from "./calendarEvents";
import { calendarKey, readCalendarEntries } from "./calendarEvents";
import type { BusinessTripSettings } from "./businessTrips";
import { writeBusinessTripSettings } from "./businessTrips";
import type { Mailbox } from "./useTripMailbox";
import type { AppUser } from "./userStorage";
import type { Place } from "../types/place";
import type { LegResult } from "./useTodayLegs";
import { ALL_MODES } from "./useTodayLegs";
import type { TodayLegPair, TravelMode } from "./todayMap";
import type { BookingChange, RailOrder } from "./businessOrders";

/** A local-only owner. Nothing here is ever written to a signed-in account. */
export const DEMO_OWNER = isTimeAwarePreview ? "demo:time-aware" : isPublicPreview ? "demo:public" : isShowcase ? "demo:showcase" : "demo:wayline";
export const DEMO_USER: AppUser = { id: DEMO_OWNER, label: "演示工作区", method: "local" };
export const DEMO_HOME = isTimeAwarePreview ? "苏州" : "上海";
import { setDemoFlag } from "./demoScope";
export { readDemoMode } from "./demoScope";

const pad = (value: number) => String(value).padStart(2, "0");
const DEMO_UTC_OFFSET_MS = 8 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** Demo dates always follow Asia/Shanghai, so hosts in other zones see the same scenario days. */
export function demoDay(offset: number, now = Date.now()) {
  const date = new Date(now + DEMO_UTC_OFFSET_MS + offset * DAY_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
const at = (day: string, time: string) => `${day}T${time}:00+08:00`;

function place(id: string, name: string, city: string, lat: number, lng: number, address: string, category: Place["category"] = "business"): Place {
  return {
    id, name, city, category, type: "system", source: "system", lat, lng, address,
    openingHours: "", description: "演示工作区合成地点", tags: [], reason: "演示数据",
    status: "saved", isSaved: false, distanceText: "", externalLinks: {},
  };
}

const pudong = place("demo-pudong", "陆家嘴会议中心", DEMO_HOME, 31.245, 121.505, "浦东新区陆家嘴环路", "business");
const peoplesSquare = place("demo-peoples", "人民广场会议厅", DEMO_HOME, 31.232, 121.475, "黄浦区人民大道", "business");
const hongqiao = place("demo-hongqiao", "虹桥商务区", DEMO_HOME, 31.2, 121.32, "闵行区申长路", "business");
const shanghaiStation = place("demo-sh-station", "上海站", DEMO_HOME, 31.249, 121.455, "静安区秣陵路", "transport");
const suzhouStation = place("demo-sz-station", "苏州站", "苏州", 31.33, 120.61, "姑苏区苏站路", "transport");
const suzhouCenter = place("demo-sz-center", "苏州中心", "苏州", 31.32, 120.67, "工业园区苏绣路", "business");
const suzhouHighTech = place("demo-sz-high-tech", "苏州高新区管委会", "苏州", 31.3, 120.55, "虎丘区科普路", "business");
const jinjiLake = place("demo-jinji", "金鸡湖", "苏州", 31.31, 120.7, "工业园区金鸡湖大道", "food");
const sipGeneric = place("demo-sip", "苏州工业园区", "苏州", 31.31, 120.72, "工业园区（地点待确认）", "business");
const expo = place("demo-sip-expo", "苏州国际博览中心", "苏州", 31.315, 120.72, "工业园区苏州大道东", "business");
const culture = place("demo-sip-culture", "苏州文化艺术中心", "苏州", 31.32, 120.7, "工业园区观枫街", "business");
const demoHotel = place("demo-sz-hotel", "园区示例酒店", "苏州", 31.314, 120.690, "金鸡湖西侧示例地点");
const trainPlatform = place("demo-sz-north", "苏州北站", "苏州", 31.421, 120.647, "相城区南天成路", "transport");
const ambiguousPlace: PlaceResolution = { status: "ambiguous", text: "苏州工业园区某中心", candidates: [expo, culture] };

interface DemoEventInput {
  id: string; title: string; day: string; start: string; end: string;
  location: string; place?: Place; resolution?: PlaceResolution; description?: string;
}
function event(input: DemoEventInput): CalendarEntry {
  return {
    id: input.id, uid: input.id, title: input.title, location: input.location,
    description: input.description ?? "演示工作区合成日程",
    start: at(input.day, input.start), end: at(input.day, input.end),
    allDay: false, timezone: "Asia/Shanghai", calendar: "演示日历",
    ...(input.place && { place: input.place }),
    ...(input.resolution && { placeResolution: input.resolution }),
  };
}

/** Synthetic calendar. Dates are relative to the day the demo is opened. */
export function demoCalendarEntries(now = Date.now(), publicPreview = isPublicPreview): CalendarEntry[] {
  if (isTimeAwarePreview) return timeAwareEntries();
  if (publicPreview) return publicCalendarEntries(now);
  const today = demoDay(0, now);
  const tomorrow = demoDay(1, now);
  const dayAfter = demoDay(2, now);
  return [
    event({ id: "demo-d0-1", title: "客户例会", day: today, start: "09:30", end: "10:30", location: "陆家嘴会议中心", place: pudong }),
    event({ id: "demo-d0-2", title: "产品评审", day: today, start: "11:00", end: "12:00", location: "人民广场会议厅", place: peoplesSquare }),
    event({ id: "demo-d0-3", title: "签约会", day: today, start: "11:45", end: "12:45", location: "虹桥商务区", place: hongqiao }),
    event({ id: "demo-d1-train", title: "G7002 上海→苏州", day: tomorrow, start: "07:30", end: "08:10", location: "上海站", place: shanghaiStation, description: "演示用铁路行程，同时存在于 Gmail 订单中" }),
    event({ id: "demo-d1-1", title: "苏州园区客户拜访", day: tomorrow, start: "10:00", end: "11:30", location: "苏州工业园区某中心", place: sipGeneric, resolution: ambiguousPlace }),
    event({ id: "demo-d1-2", title: "方案评审", day: tomorrow, start: "14:00", end: "15:30", location: "苏州中心", place: suzhouCenter }),
    event({ id: "demo-d1-3", title: "客户晚宴", day: tomorrow, start: "18:30", end: "20:00", location: "金鸡湖", place: jinjiLake }),
    event({ id: "demo-d2-1", title: "项目复盘", day: dayAfter, start: "09:30", end: "10:30", location: "苏州中心", place: suzhouCenter }),
    event({ id: "demo-d2-2", title: "供应商会议", day: dayAfter, start: "11:00", end: "12:00", location: "苏州高新区管委会", place: suzhouHighTech }),
    event({ id: "demo-d2-3", title: "收尾沟通", day: dayAfter, start: "17:00", end: "18:00", location: "苏州中心", place: suzhouCenter }),
  ].sort((a, b) => a.start.localeCompare(b.start));
}

function timeAwareEntries() {
  return TIME_AWARE_EVENTS.map(([id, day, start, end, key, title]) => {
    const [name, city, lat, lng, address, category] = TIME_AWARE_PLACES[key];
    return event({id:`demo-time-${id}`,day:TIME_AWARE_DAYS[day],start,end,title,location:name,
      place:place(`demo-time-${key}`,name,city,lat,lng,address,category),
      description:id === "lunch" || id === "dinner" ? "餐厅待定，以附近活动地点为通勤锚点。" : undefined});
  });
}

/** All names, dates, addresses and orders here are independent fictional samples. */
function publicCalendarEntries(now: number): CalendarEntry[] {
  const [first, second, third] = [0, 1, 2].map(offset => demoDay(offset, now));
  const rows = [
    event({ id:"demo-public-arrival", title:"G7302 抵达苏州", day:first, start:"08:25", end:"08:30", location:suzhouStation.name, place:suzhouStation }),
    event({ id:"demo-public-bags", title:"到酒店寄存行李", day:first, start:"08:55", end:"09:10", location:demoHotel.name, place:demoHotel }),
    event({ id:"demo-public-open", title:"布展与设备交接", day:first, start:"09:35", end:"10:15", location:expo.name, place:expo }),
    event({ id:"demo-public-client", title:"客户演示前对接", day:first, start:"10:40", end:"11:15", location:culture.name, place:culture }),
    event({ id:"demo-public-venue", title:"合作方临时碰面", day:first, start:"11:45", end:"12:15", location:ambiguousPlace.text, resolution:ambiguousPlace }),
    event({ id:"demo-public-afternoon", title:"下午场方案评审", day:first, start:"14:20", end:"15:30", location:suzhouCenter.name, place:suzhouCenter }),
    event({ id:"demo-public-hotel", title:"回酒店办理入住", day:first, start:"18:15", end:"18:30", location:demoHotel.name, place:demoHotel }),
    event({ id:"demo-public-morning", title:"酒店出发前碰头", day:second, start:"08:10", end:"08:30", location:demoHotel.name, place:demoHotel }),
    event({ id:"demo-public-review", title:"高新区供应商联调", day:second, start:"09:35", end:"11:00", location:suzhouHighTech.name, place:suzhouHighTech }),
    event({ id:"demo-public-return-east", title:"回园区参加产品工作坊", day:second, start:"13:10", end:"15:30", location:expo.name, place:expo }),
    event({ id:"demo-public-online", title:"线上同步联调问题", day:second, start:"19:20", end:"19:50", location:"线上会议" }),
    event({ id:"demo-public-checkout", title:"退房并寄存行李", day:third, start:"08:40", end:"09:00", location:demoHotel.name, place:demoHotel }),
    event({ id:"demo-public-delivery", title:"展品验收与交接", day:third, start:"10:10", end:"11:40", location:expo.name, place:expo }),
    event({ id:"demo-public-wrap", title:"客户复盘延后", day:third, start:"15:50", end:"16:40", location:culture.name, place:culture }),
    event({ id:"demo-public-bag-pickup", title:"取回行李再去车站", day:third, start:"17:05", end:"17:20", location:demoHotel.name, place:demoHotel }),
    event({ id:"demo-public-station", title:"返程进站", day:third, start:"18:05", end:"18:20", location:trainPlatform.name, place:trainPlatform }),
    event({ id:"demo-public-past-1", title:"前序场地勘查", day:demoDay(-10, now), start:"13:10", end:"14:40", location:suzhouCenter.name, place:suzhouCenter }),
    event({ id:"demo-public-past-2", title:"接驳点复核", day:demoDay(-9, now), start:"10:20", end:"11:25", location:expo.name, place:expo }),
  ];
  return rows.sort((a, b) => a.start.localeCompare(b.start));
}

export const demoBusinessSettings: BusinessTripSettings = { home: DEMO_HOME, boundaries: {} };

export function createDemoMailbox(now = Date.now(), publicPreview = isPublicPreview): Mailbox {
  if (isTimeAwarePreview) {
    const [first,second] = TIME_AWARE_DAYS;
    return {connected:true,lastSync:now,changes:[],singleSample:false,
      orders:[
        {id:"demo-time-outbound",train:"G7209",origin:"苏州园区站",destination:"上海站",departAt:at(first,"07:36"),arriveAt:at(first,"08:06")},
        {id:"demo-time-return",train:"G7376",origin:"上海虹桥站",destination:"苏州园区站",departAt:at(second,"16:36"),arriveAt:at(second,"17:00")},
      ],
      bookings:[{id:"demo-time-stay",kind:"stay",city:"上海",to:TIME_AWARE_PLACES.hotel[0],start:at(first,"20:45"),end:at(second,"08:45")}],
    };
  }
  if (publicPreview) {
    const [first, third] = [0, 2].map(offset => demoDay(offset, now));
    const orders: RailOrder[] = [
      { id:"demo-public-outbound", train:"G7302", origin:"上海站", destination:"苏州站", departAt:at(first,"07:40"), arriveAt:at(first,"08:25") },
      { id:"demo-public-return", train:"G7316", origin:"苏州北站", destination:"上海站", departAt:at(third,"18:42"), arriveAt:at(third,"19:18") },
    ];
    const changes: BookingChange[] = [{
      id:"demo-public-rebooked", kind:"rail", state:"changed", replacementId:"demo-public-return", number:"G7312",
      from:"苏州北站", to:"上海站", start:at(third,"17:15"), observedAt:now - 120_000,
    }];
    return { connected:true, lastSync:now - 60_000, orders, changes, singleSample:false,
      bookings:[{ id:"demo-public-stay", kind:"stay", city:"苏州", to:demoHotel.name, start:at(first,"15:00"), end:at(third,"09:00") }],
    };
  }
  const tomorrow = demoDay(1, now);
  const dayAfter = demoDay(2, now);
  const orders: RailOrder[] = [
    { id: "demo-order-g7002", train: "G7002", origin: "上海", destination: "苏州", departAt: at(tomorrow, "07:30"), arriveAt: at(tomorrow, "08:10") },
    { id: "demo-order-g7010", train: "G7010", origin: "苏州", destination: "上海", departAt: at(dayAfter, "16:00"), arriveAt: at(dayAfter, "16:45") },
    { id: "demo-order-g7026", train: "G7026", origin: "苏州", destination: "上海", departAt: at(dayAfter, "17:30"), arriveAt: at(dayAfter, "18:15") },
  ];
  const changes: BookingChange[] = [
    { id: "demo-change-g7010", kind: "rail", state: "cancelled",
      observedAt: now - 30_000, from: "苏州", to: "上海", number: "G7010", start: at(dayAfter, "16:00") },
  ];
  return { connected: true, lastSync: now - 60_000, orders, bookings: [], changes, singleSample: false };
}

/** Demo routes are estimates and cannot confirm that someone will be late. */
export function demoLegResults(pairs: TodayLegPair[], now = Date.now(), congestion = false): Record<string, Partial<Record<TravelMode, LegResult>>> {
  return Object.fromEntries(pairs.map(pair => [pair.id, Object.fromEntries(
    [...ALL_MODES, "selfDrive" as const].map(mode => {
      const route = demoRoute(pair.from.place, pair.to.place, mode, now, pair.sameSpot);
      if (isTimeAwarePreview && pair.from.event.id === "demo-time-expo" && pair.to.event.id === "demo-time-visit" && mode === "driving")
        return [mode,{...route,source:"synthetic",minutes:congestion ? 40 : 28,previousMinutes:congestion ? 28 : undefined}];
      return [mode,route];
    }),
  )]));
}

function removeDemoKeys() {
  try {
    // 覆盖所有以演示 owner 结尾的键（含 whereto:city-view:demo:wayline 这类非点号分隔的键）。
    const keys = Object.keys(localStorage).filter(key => key.endsWith(DEMO_OWNER));
    for (const key of keys) localStorage.removeItem(key);
  } catch { /* storage may be blocked; demo still runs in memory */ }
}

/** Writes only demo-owned keys. Safe to call repeatedly. */
export function seedDemoWorkspace(now = Date.now()) {
  const events = demoCalendarEntries(now);
  localStorage.setItem(calendarKey(DEMO_OWNER), JSON.stringify(events));
  writeBusinessTripSettings(DEMO_OWNER, demoBusinessSettings);
  try { localStorage.removeItem(`whatto.userPlaces.${DEMO_OWNER}`); } catch { /* ignore */ }
  return events;
}

export function ensurePublicDemoWorkspace(now: number) {
  const current = readCalendarEntries(DEMO_OWNER);
  if (current.some(event => event.id === (isTimeAwarePreview ? "demo-time-competition" : "demo-public-arrival"))) return;
  const retained = current.filter(event => !event.id.startsWith("demo-"));
  localStorage.setItem(calendarKey(DEMO_OWNER), JSON.stringify([...demoCalendarEntries(now,true), ...retained]));
  if (!current.length) writeBusinessTripSettings(DEMO_OWNER, demoBusinessSettings);
}

export function enterDemo(now = Date.now()) {
  seedDemoWorkspace(now);
  setDemoFlag(true);
}

export function resetDemo(now = Date.now()) {
  removeDemoKeys();
  const events = seedDemoWorkspace(now);
  setDemoFlag(true);
  return events;
}

export function exitDemo() {
  removeDemoKeys();
  setDemoFlag(false);
}
