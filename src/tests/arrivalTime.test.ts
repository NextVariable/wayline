import {expect,it} from "vitest";
import {arrivalTime} from "../r3/arrivalTime";
it("calculates building arrival from one explicit or selected event",()=>{
  const q="我要提前15分钟到场，进楼再留8分钟，最晚几点到楼下？";
  expect(arrivalTime("当前这场活动18:30开始。"+q+"只给时间和简短计算，不改行程。")).toContain("18:07");
  expect(arrivalTime(q,"00:10")).toContain("前一天 23:47");
  for(const v of ["打车","18:30或19:00","安检再留8分钟","明天","不需要"])expect(arrivalTime(v+q,"18:30")).toBeUndefined();
  expect(arrivalTime(q)).toBeUndefined();
});
