import { afterEach, expect, it, vi } from "vitest";
// @ts-expect-error Executed directly by the Node server.
import { createTravelServices } from "../../server/travel-services.mjs";
// @ts-expect-error Executed directly by the Node server.
import { cacheTravelServices } from "../../server/research-cache.mjs";
import { assessLeg, trafficChange } from "../lib/smartRoutes";
import { legQueryTimes } from "../lib/useTodayLegs";
import { legPairs } from "../lib/todayMap";
import { initialUserPlaces } from "./fixtures/userPlaces";
import type { CalendarEntry } from "../lib/calendarEvents";

const now = Date.parse("2026-12-05T12:00:00+08:00");
const start = Date.parse("2026-12-05T16:23:00+08:00");
const coordinates = [{lat:31.162193,lng:121.463315},{lat:31.186512,lng:121.617523}];
const regular = {status:"1",route:{paths:[{distance:1,cost:{duration:1680},steps:[{polyline:"121.46,31.16;121.62,31.19"}]}]}};
const reply = (body:unknown) => ({ok:true,json:async()=>body});
const path = (longitude:number) => ({distance:9000,steps:[{polyline:`121.46,31.16;${longitude},31.17;121.62,31.19`}]});
const sample = (time:number, pathindex:number, duration:number) => ({starttime:time,elements:[{pathindex,duration}]});
afterEach(() => vi.restoreAllMocks());

it("uses the echoed ETD departure, its paired geometry, minute units and only returned neighbouring samples", async () => {
  vi.spyOn(Date,"now").mockReturnValue(now);
  const fetchImpl = vi.fn(async (value:string) => {
    const url=new URL(value);
    const time=Number(url.searchParams.get("firsttime"))*1000;
    return reply({errcode:0,data:{paths:[path(121.49),path(121.53)],time_infos:[
      sample(time+900000,0,28),sample(time,1,40),
    ]}});
  });
  const api = createTravelServices({amapKey:"basic",amapEtdKey:"entitled",fetchImpl});
  const routes = cacheTravelServices(api,{now:()=>now});
  const request = {places:coordinates,mode:"driving",roadDeparture:new Date(start).toISOString()};
  const [result,shared] = await Promise.all([routes.route(request),routes.route(request)]);
  expect(result).toBe(shared);
  expect(result).toMatchObject({timing:"forecast-road",duration:2400,prediction:{
    departure:request.roadDeparture,sampleRange:{min:28,max:40,count:2},
  }});
  expect(result.legs[0].points[1].longitude).toBe(121.53);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  await routes.route({...request,roadDeparture:new Date(start+3600000).toISOString()});
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it("degrades to the ordinary route on entitlement failures, never requesting ETD for a historical route", async () => {
  vi.spyOn(Date,"now").mockReturnValue(now);
  const requests:string[]=[];
  const api = createTravelServices({amapKey:"basic",amapEtdKey:"entitled",fetchImpl:async(value:string)=>{
    const {pathname}=new URL(value);
    requests.push(pathname);
    return reply(pathname.includes("/etd/")?{errcode:10012}:regular);
  }});
  for(const departure of [now-60000,start,start+60000]) {
    const result=await api.route({places:coordinates,mode:"driving",roadDeparture:new Date(departure).toISOString()});
    expect(result.timing).toBe("query-time-road");
    expect(result.prediction).toBeUndefined();
  }
  expect(requests.filter(pathname=>pathname.includes("/etd/"))).toHaveLength(1);
});

it("recomputes the West Bund connection and targets the site visit, separating road, wait and safety", () => {
  const events=coordinates.map((point,i)=>({
    id:String(i),uid:String(i),title:i ? "张江企业参访" : "西岸产业展览",
    start:i ? "2026-12-05T17:20:00+08:00" : "2026-12-05T13:15:00+08:00",
    end:i ? "2026-12-05T18:20:00+08:00" : "2026-12-05T16:15:00+08:00",
    description:"", calendar:"合成",location:"合成",allDay:false,timezone:"Asia/Shanghai",
    place:{...initialUserPlaces[0],...point,id:String(i),city:"上海",name:i ? "张江科学之门" : "西岸国际会展中心",category:"business"},
  } satisfies CalendarEntry));
  const [pair] = legPairs(events,"2026-12-05");
  const {roadDeparture}=legQueryTimes(pair,"driving");
  expect(roadDeparture).toBe(new Date(start).toISOString());
  const baseline={source:"synthetic",mode:"driving",minutes:28,points:[],observedAt:now} as const;
  const before=assessLeg({pair,mode:"driving",now,route:{...baseline,points:[]}});
  const route={...baseline,points:[],minutes:40,previousMinutes:28};
  const after=assessLeg({pair,mode:"driving",now,route});
  expect(before).toMatchObject({remainingMinutes:19,latestDeparture:"2026-12-05T08:34:00.000Z"});
  expect(after).toMatchObject({remainingMinutes:7,latestDeparture:"2026-12-05T08:22:00.000Z",doorToDoorMinutes:48,bufferMinutes:10});
  expect(trafficChange(route,after,events[1].title)).toContain("建议出发 16:34 → 16:22 · 张江企业参访 · 约余 7 分钟");
});
