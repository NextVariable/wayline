// Public POIs verified with AMap. The events and booking records are synthetic.
export const TIME_AWARE_CLOCK = Date.parse("2026-12-05T08:10:00+08:00");
export const TIME_AWARE_DAYS = ["2026-12-05", "2026-12-06"] as const;
export const TIME_AWARE_PLACES = {
  campus:["西交利物浦大学","苏州",31.272138,120.740448,"仁爱路111号","business"],
  sip:["苏州园区站","苏州",31.341215,120.711549,"至和西路南侧","transport"],
  station:["上海站","上海",31.249650,121.455768,"秣陵路303号","transport"],
  hku:["港大经管学院上海中心","上海",31.230157,121.492742,"新开河北路10号外滩SOHO","business"],
  west:["西岸国际会展中心","上海",31.162193,121.463315,"龙耀路7号","business"],
  zhangjiang:["张江科学之门","上海",31.186512,121.617523,"卓闻路与中科路交叉口","business"],
  hotel:["城际上海虹桥中心酒店","上海",31.179244,121.381313,"合川路3098号1幢","business"],
  ckgsb:["长江商学院上海校区","上海",31.196102,121.315171,"申长路虹桥万科中心5号楼","business"],
  hongqiao:["上海虹桥站","上海",31.193964,121.320081,"申贵路1500号","transport"],
} as const;

/** The two days before the trip, so History has a finished itinerary to show. */
export const TIME_AWARE_PAST_EVENTS = [
  ["past-site", "2026-12-01", "14:00", "15:30", "west", "西岸展前踏勘"],
  ["past-brief", "2026-12-02", "10:00", "11:00", "hku", "港大经管赛前对接"],
] as const;

export const TIME_AWARE_EVENTS = [
  ["campus-out",0,"06:15","06:30","campus","从西浦出发"],
  ["sip-depart",0,"07:36","07:36","sip","G7209 苏州园区站 → 上海站"],
  ["sh-arrive",0,"08:06","08:06","station","G7209 · 抵达上海站"],
  ["competition",0,"08:50","11:50","hku","港大经管学院比赛"],
  ["lunch",0,"12:00","12:30","hku","附近午餐"],
  ["expo",0,"13:15","16:15","west","西岸产业展览"],
  ["visit",0,"17:20","18:20","zhangjiang","张江企业参访"],
  ["dinner",0,"18:40","19:40","zhangjiang","附近朋友聚餐"],
  ["checkin",0,"20:45","21:00","hotel","酒店入住"],
  ["checkout",1,"08:30","08:45","hotel","酒店退房"],
  ["course",1,"10:00","15:35","ckgsb","长江商学院课程"],
  ["sh-depart",1,"16:36","16:36","hongqiao","G7376 上海虹桥站 → 苏州园区站"],
  ["sip-arrive",1,"17:00","17:00","sip","G7376 · 抵达苏州园区"],
  ["campus-back",1,"18:00","18:00","campus","返回西浦"],
] as const;
