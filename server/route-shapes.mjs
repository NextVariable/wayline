// GCJ-02 as returned by AMap. Never infer a link between separate step geometries.
function pathOf(polyline) {
  const text=typeof polyline==='string'?polyline:polyline?.polyline;
  if(!text)return [];
  const path=text.split(';').filter(Boolean).map(pair=>pair.split(',').map(x=>x.trim()?Number(x):NaN));
  return path.every(p=>p.length===2 && Math.abs(p[0])<=180 && Math.abs(p[1])<=90) ? path : [];
}

export function routeShapes(paths,mode) {
  return (paths??[]).slice(0,3).flatMap((p,index)=>{
    const duration=Number(p.cost?.duration??p.duration),distance=Number(p.distance);
    if(!(duration>0 && distance>0 && Number.isFinite(duration+distance)))return [];
    const segments=[],traffic=[];
    let missing=0;
    function add(step,kind) {
      const path=pathOf(step.polyline);
      if(path.length<2){missing++;return;}
      const item={path,kind};
      if(kind==='transit'){
        item.line=String(step.name??'').slice(0,100);
        item.stops=[step.departure_stop?.name,step.arrival_stop?.name].filter(Boolean);
      }
      if(step.instruction)item.instruction=String(step.instruction).slice(0,240);
      segments.push(item);
      for(const t of step.tmcs??[]){
        const state=t.tmc_status??t.status,part=pathOf(t.tmc_polyline??t.polyline);
        if(part.length>1 && ['畅通','缓行','拥堵','严重拥堵'].includes(state))traffic.push({path:part,traffic:state,kind:'road'});
      }
    }
    for(const s of p.steps??[])add(s,mode==='walking'?'walk':'road');
    for(const s of p.segments??[]){
      for(const step of s.walking?.steps??[])add(step,'walk');
      if(s.bus?.buslines?.length)add(s.bus.buslines[0],'transit');
      if(s.railway?.name || s.taxi?.distance || s.walking?.distance>0 && !s.walking?.steps?.length)missing++;
    }
    if(!segments.length)return [];
    return [{index,distance,duration,segments,traffic,missing}];
  });
}
