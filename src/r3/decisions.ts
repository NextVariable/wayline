import {dayOf,clock,type Visit} from "./personalAgenda";
export const minute=60000;
export function timing(target:number,available:number,duration:number,reserve:number,delay=0){
  const latest=target-(duration+reserve)*minute;
  const start=Math.max(available,latest)+delay*minute;
  const eta=start+duration*minute;
  return {latest,start,eta,margin:Math.floor((target-eta)/minute)};
}
export function offsetLabel(value:number,day:string){
  const iso=new Date(value).toISOString();
  const offset=(Date.parse(dayOf(iso))-Date.parse(day))/86400000;
  return (offset===0?"":offset===1?"次日 ":offset===-1?"前一天 ":dayOf(iso).slice(5)+" ")+clock(iso);
}
export function gaps(visits:Visit[],start:string,end:string){
  const orders=visits.filter(v=>!v.review&&dayOf(v.start)>=start&&dayOf(v.start)<=end);
  const rail=orders.filter(v=>v.terminal&&v.exit);
  const missing=[];
  if(!rail.some(v=>dayOf(v.start)===start))missing.push("去程");
  if(start!==end&&!orders.some(v=>v.stay))missing.push("住宿");
  if(!rail.some(v=>dayOf(v.start)===end&&(start!==end||rail.length>1)))missing.push("返程");
  return missing;
}
export function readPref(owner:string,name:string){
  try{return localStorage.getItem("wayline.r3."+encodeURIComponent(owner)+":"+name)}catch{return null}
}
export function setPref(owner:string,name:string,value:string|null){
  try{
    const id="wayline.r3."+encodeURIComponent(owner)+":"+name;
    if(value===null)localStorage.removeItem(id);else localStorage.setItem(id,value);
    return true;
  }catch{return false}
}
export function readPad(owner:string){
  const value=Number(readPref(owner,"reserve"));
  return [5,10,15,20,30].includes(value)?value:undefined;
}
export const isSite = (globalThis as unknown as Window & {waylineSite?:boolean}).waylineSite===true;
export const routesAvailable = (globalThis as unknown as Window & {waylineRoutes?:boolean}).waylineRoutes!==false;
