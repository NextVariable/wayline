import {it,expect} from "vitest";
import {timing,minute,offsetLabel,gaps} from "../r3/decisions";
import {conflicts,upcoming,amap,type Visit} from "../r3/personalAgenda";
import {toEvents} from "../r3/PersonalImport";

const target=Date.parse("2030-02-01T00:30:00+08:00");
const sample={start:new Date(target).toISOString(),end:new Date(target+60*minute).toISOString(),city:"城市",name:"会场",title:"会议",location:"门口",lng:110,lat:35};
it("computes deadline and delay without changing an event",()=>{
 const base=timing(target,target-80*minute,30,10);
 expect(offsetLabel(base.latest,"2030-02-01")).toBe("前一天 23:50");
 expect(base.margin).toBe(10);
 expect(timing(target,target-80*minute,30,10,15).margin).toBe(-5);
 expect(timing(target,target-20*minute,30,10).margin).toBe(-10);
});
it("validates owner rows, excludes invalid coordinates and labels their source",()=>{
 const rows=toEvents([sample,{...sample,lng:999}],"2030-01-31");
 expect(rows).toHaveLength(1);
 expect(upcoming(rows,undefined,"2030-02-01")[0].source).toContain("一次导入");
 expect(upcoming(rows,undefined,"2030-02-02")).toHaveLength(0);
});
it("does not assume overlapping alternatives are sequential",()=>{
 const row:Visit={...sample,id:"a",source:"Wayline",where:""};
 const other={...row,id:"b"};
 expect(conflicts([row,other],row)).toEqual([other]);
 expect(conflicts([{...other,start:row.end}],row)).toEqual([]);
 expect(gaps([row],"2030-02-01","2030-02-02")).toContain("住宿");
 expect(gaps([{...row,stay:true}],"2030-02-01","2030-02-02")).not.toContain("住宿");
});
it("hands only places to AMap and honors explicit mode selection",()=>{
 const link=new URL(amap(sample,{...sample,lng:111},"transit"));
 expect(link.host).toBe("uri.amap.com");
 expect(link.searchParams.get("mode")).toBe("bus");
 expect(link.searchParams.get("to")).toBe("110,35,会场");
 expect(decodeURIComponent(link.href)).not.toContain(sample.title);
});
it("retains unmapped entries, provenance and identity across refreshes",()=>{
 const x={...sample,source:"calendar" as const,lng:undefined,lat:undefined};
 const y={...sample,source:"gmail" as const,title:"train"};
 const rows=toEvents([x,y],"2030-01-31");
 expect(rows[0].place).toBeUndefined();
 expect(rows[0].id).toBe(toEvents([y,x],"2030-02-01")[1].id);
 expect(rows.map(r=>r.calendar)).toEqual(["Google 日历","Gmail 订单"]);
});
