import {MapConnection} from "./MapConnection";
import {Preferences,Recap} from "./DecisionPanels";
import {useState} from "react";
import {ArrowLeft,CalendarDays,ChevronRight,CircleCheck,LocateFixed,Mail,MapPin,Settings2,History,BriefcaseBusiness,Plus,Layers,UserRound} from "lucide-react";
import {Wordmark} from "../experience/WorkspaceHeader";
import type { BusinessTrip } from "../lib/businessTrips";
import {clock,dayOf} from "./personalAgenda";
import type {Props} from "./PersonalLive";

export function Welcome({p,done,locate,located,busy,warning}:{
 p:Props;done:()=>void;locate:()=>void;located:boolean;busy:boolean;warning:string;
}) {
 const cal=p.calendar?.connected&&!p.calendar.needsReconnect;
 const mail=p.mail?.connected&&!p.mail.needsReconnect;
 const canLink=p.calendar?.configured;
 const canRestore=!!(window as Window & {waylineSetupOwner?:boolean}).waylineSetupOwner&&canLink===false;
 const restore=()=>window.location.assign("/api/r3/google-setup");
 const rows=[
   {icon:CalendarDays,title:"Google 日历",note:"读取会议、时间和地点",active:cal,off:!canLink,action:canRestore?restore:p.sources},
   {icon:Mail,title:"Gmail",note:"查找车票和住宿订单",active:mail,off:p.mail?.enabled===false||!canLink,action:canRestore?restore:p.sources},
   {icon:LocateFixed,title:"使用期间的位置",note:"估算从这里到下一站的时间",active:located,off:false,action:locate},
   {icon:MapPin,title:"常驻城市",note:"将外地安排归为同一趟出行",active:!!p.home,off:false,action:p.preferences}
 ];
 return <main className="r3 r-live atlas-welcome">
   <div className="atlas-brand"><Wordmark onHome={done}/></div>
   <section aria-label="开始使用 Wayline" className="atlas-intro">
     <div className="atlas-id"><Wordmark onHome={done}/><small>个人空间</small></div>
     <h1>把出差安排放到地图上</h1>
     <p>{canLink?"只读日历就能开始，其他权限可以稍后开启。":canRestore?"恢复 Google 配置后，可分别授权日历和邮箱。也可以直接添加安排。":"可以先添加安排，稍后再连接日历和邮箱。"}</p>
     <div className="atlas-list">{rows.map(({icon:Icon,title,note,active,action,off},i)=>
       <button key={title} onClick={()=>{if(i!==2&&!off)done();action()}} disabled={(i===2&&busy)||(off&&!canRestore)}>
        <Icon/><span><b>{title}</b><small>{note}</small></span>
        {active?<strong className="green"><CircleCheck/>{i===3?p.home:i===2?"已定位":"已连接"}</strong>:
        <strong className={off?"":"blue"}>{off?(canRestore?"配置":canLink===undefined?"检查中":"未启用"):i===3?"设置":i===2?(busy?"定位中":"定位"):"连接"}<ChevronRight/></strong>}
       </button>
     )}</div>
     <p role="status">{warning||"仅在你点击定位时获取位置，5 分钟后失效。"}</p>
     <button className="primary" onClick={()=>{if(canRestore)return restore();done();if(!canLink&&!cal)p.add();else if(!cal)p.sources()}}>{cal?"查看行程":canRestore?"恢复 Google 配置":canLink?"连接 Google 日历":"添加第一项安排"}</button>
     <button className="r-link" onClick={done}>稍后设置</button>
     <MapConnection/>
   </section>
 </main>
}
const md=(s:string)=>s.slice(5).replace("-",".");
const range=(t:BusinessTrip)=>md(t.days[0].date)+(t.days.length>1?" — "+md(t.days.at(-1)!.date):"");
export type Page="space"|"trips"|"past";
export function Atlas({p,page,go,close,sources,select,dark}:{p:Props;page:Page;go:(q:Page)=>void;close:()=>void;sources:()=>void;select:(day:string,id:string)=>void;dark:boolean}){
 const past=page==="past";
 const list=past?p.past:p.planned;
 const [focus,set]=useState("");
 const trip=list.find(t=>t.id===focus)??list[0];
 const events=trip?.days.flatMap(d=>d.events)??[];
 const tabs=[{id:"trips",title:"跨城行程",icon:BriefcaseBusiness},{id:"past",title:"出行回顾",icon:History},{id:"space",title:"个人空间",icon:UserRound}] as const;
 const manage=past?p.history:p.trips;
 return <main className={"r3 r-live atlas-page"+(dark?" dark":"")}>
   <div className="atlas-brand"><Wordmark onHome={close}/><button onClick={close}><ArrowLeft/>返回地图</button></div>
   <section className="atlas-frame">
     <div className="atlas-index">
       <h1>个人空间</h1><p>{p.home?"常驻 "+p.home:"管理你的行程与偏好"}</p>
       <nav>{tabs.map(({id,title,icon:Icon})=><button key={id} aria-current={id===page?"page":undefined} onClick={()=>{set("");go(id)}}><Icon/>{title}</button>)}</nav>
       {page!=="space"&&list.length>1&&<div className="atlas-trip-list">{list.map(t=><button key={t.id} aria-current={t.id===trip?.id?"true":undefined} onClick={()=>set(t.id)}>{t.cities.join(" · ")}<small>{range(t)}</small></button>)}</div>}
     </div>
     <div className="atlas-detail" key={page+focus}>
       {page==="space"?<>
         <h1>账号与偏好</h1><p>管理日历、订单和出行设置。</p>
         <div className="atlas-paper atlas-list">
         {[
          {icon:Layers,title:"信息来源",note:"日历、邮箱、地图与助手",action:sources},
          {icon:MapPin,title:"出行偏好",note:p.home||"设置常驻城市和行程分组",action:p.preferences},
          {icon:UserRound,title:"账号与空间",note:"查看当前账号",action:p.accountPage},
          {icon:Settings2,title:"全部设置",note:"数据、备份与隐私",action:p.settings}
         ].map(({icon:Icon,title,note,action})=><button key={title} onClick={action}><Icon/><span><b>{title}</b><small>{note}</small></span><ChevronRight/></button>)}
         </div>
         <Preferences owner={p.owner}/>
         <button className="r-link" onClick={p.search}>搜索与收藏</button>
       </>:<>
         <h1>{trip?trip.cities.join(" · "):past?"出行回顾":"跨城行程"}</h1>
         <p>{trip?trip.days[0].date.slice(0,4)+" 年　"+range(trip)+"　·　"+events.length+" 项安排":past?"已结束的跨城安排会保存在这里。":"按日期查看外地会议、交通和住宿。"}</p>
         <div className="atlas-paper">

           <div className="atlas-record">
           {trip?<>
             {events.map(e=><button key={e.id} onClick={()=>past||dayOf(e.start)<p.today?manage():select(e.start,e.id)}>
               <time>{md(dayOf(e.start))}<small>{clock(e.start)}</small></time>
               <span><b>{e.title}</b><small>{e.place?.name||e.location||"地点待定"}</small></span>{past?<small>计划</small>:<ChevronRight/>}
             </button>)}
             {past&&<Recap key={trip.id} owner={p.owner} tripId={trip.id} city={trip.cities.join(" · ")} dates={trip.days[0].date.slice(0,4)+" · "+range(trip)} days={trip.days.length} items={events}/>}
           </>:<>
             <h3>{p.home?(past?"还没有过往行程":"还没有跨城安排"):"从常驻城市开始"}</h3>
             <p>{!p.home?"设置后，Wayline 会按日期把异地安排合为一趟旅程。":past?"回顾只记录已有的计划和订单。":"添加带有时间和地点的安排，或连接日历。"}</p>
             <button className="primary" onClick={!p.home?p.preferences:past?sources:p.add}>{!p.home?"设置常驻城市":past?"查看信息来源":<><Plus/>添加安排</>}</button>
           </>}
           </div>
         </div>
         <button className="r-link" onClick={manage}>{past?"搜索历史与订单":"管理行程与订单"}</button>
       </>}
     </div>
   </section>
 </main>
}
