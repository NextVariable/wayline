import {it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {MobilityBrief} from "../components/MobilityBrief";
import {initialUserPlaces} from "./fixtures/userPlaces";
import {assessLeg} from "../lib/smartRoutes";
import {legPairs} from "../lib/todayMap";
import type {CalendarEntry} from "../lib/calendarEvents";

const now=Date.parse("2026-12-30T07:00:00+08:00");
function event(id:string,hour:number):CalendarEntry {
  const place={...initialUserPlaces[0],id,name:id,city:"上海",lat:31+hour/100,lng:121,category:"business" as const};
  return {id,uid:id,place,title:id,location:id,description:"",allDay:false,timezone:"Asia/Shanghai",calendar:"work",
    start:new Date(now+hour*3600000).toISOString(),end:new Date(now+(hour+1)*3600000).toISOString()};
}
const pair=legPairs([event("展厅",-1),event("会议室",2)],"2026-12-30")[0];
const result={mode:"transit" as const,source:"amap" as const,observedAt:now,minutes:40,points:[]};
const plan=assessLeg({pair,route:result,mode:"transit",now});
const input={owner:"a",current:true,demo:false,now,saved:[pair.from.place],stops:[pair.to],
  segments:[{pair,mode:"transit" as const,plan,result}]};
it("shows a departure from a current route",()=>{
  const html=renderToStaticMarkup(<MobilityBrief {...input}/>);
  expect(html).toContain("08:10");expect(html).toContain("跟踪本程");
});
it("asks for the first origin rather than inventing one",()=>{
  const html=renderToStaticMarkup(<MobilityBrief {...input} segments={[]}/>);
  expect(html).toContain("选择收藏地点");expect(html).not.toContain("跟踪本程");
});
it("never arms a demo or an expired route",()=>{
  expect(renderToStaticMarkup(<MobilityBrief {...input} demo/>)).not.toContain("跟踪本程");
  expect(renderToStaticMarkup(<MobilityBrief {...input} now={now+3600000}/>)).not.toContain("跟踪本程");
});
it("removes completed windows",()=>{
  expect(renderToStaticMarkup(<MobilityBrief {...input} now={now+7200000}/>)).toBe("");
});
