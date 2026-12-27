// A clock calculation needs neither routing nor a model estimate.
export function arrivalTime(q:string, selected?:string) {
  if (!/几点|何时|什么时间/.test(q) || !/楼下|门口|到场|到达/.test(q) ||
      /出发|赶上|通勤|公交|地铁|打车|自驾|步行|路程|路况|如果|或者|改为|推迟|明天|昨天|不用|不想|不需要|半小时/.test(q)) return;
  const times = [...q.matchAll(/(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/g)];
  if(times.length>1 || /\d+点|上午|下午|晚上/.test(q))return;
  const time=times[0]?.[0]?.replace("：",":")??selected;
  if(!time||!/^\d{1,2}:\d{2}$/.test(time))return;
  const early=q.match(/提前\s*(\d{1,3})\s*分(?:钟)?\s*到(?:场|达会场|会场)/);
  const extra=q.match(/(?:进楼|入场|安检|上楼)\s*(?:再|还|另)?(?:预留|留|需要|需|要)\s*(\d{1,3})\s*分/);
  if(!early||q.match(/\d+\s*分/g)?.length!==(extra?2:1)||extra&&!/楼下|门口/.test(q))return;
  const [h,m]=time.split(":").map(Number);
  const minutes=h*60+m-Number(early[1])-Number(extra?.[1]??0);
  const format=(n:number)=>String(n).padStart(2,"0");
  if(minutes < -1440)return;
  const at=format(Math.floor((1440+minutes)%1440/60))+":"+format((1440+minutes)%60);
  return "最晚"+(minutes<0?"前一天 ":" ")+at+" 到"+(q.includes("楼下")?"楼下":q.includes("门口")?"门口":"场")+"。"+time+" − "+early[1]+" 分钟"+(extra?" − "+extra[1]+" 分钟":"")+" = "+at+"。";
}
