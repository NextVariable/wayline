import stops from '../shared/example-stops.json' with {type:'json'};
import links from '../shared/example-legs.json' with {type:'json'};
import { createTravelServices } from './travel-services.mjs';

// No user coordinates, arbitrary destinations, stored route dumps or private workspace IDs.
export function exampleDirections(amapKey,fetchImpl=fetch) {
  const service=createTravelServices({amapKey,fetchImpl,minRequestIntervalMs:560});
  const memo=new Map();
  let available=36;
  return async (id,mode)=>{
    if(!Object.hasOwn(links,id)|| !['driving','walking','transit'].includes(mode))throw Error('unknown');
    const key=id+'/'+mode;
    const saved=memo.get(key);
    if(saved && saved.until>Date.now())return saved.promise;
    if(!amapKey || available<=0)throw Error('unavailable');
    available--;
    const [weekday,time]=links[id];
    const clock=new Date(Date.now()+28800000);
    clock.setUTCDate(clock.getUTCDate()+((weekday-clock.getUTCDay()+7)%7||7));
    const departure=mode==='transit'?clock.toISOString().slice(0,10)+'T'+time+':00+08:00':undefined;
    const places=id.split('-').map(k=>{
      const [name,city,lat,lng]=stops[k];
      return {name,citycode:city==='上海'?'021':'0512',lat,lng};
    });
    const promise=service.route({places,mode,departure}).then(r=>{
      const alternatives=r.legs[0].alternatives;
      if(!alternatives?.length)throw Error('no shape');
      return {id,mode,source:'amap',observedAt:r.observedAt,departure,alternatives};
    }).catch(e=>{memo.delete(key);throw e});
    memo.set(key,{until:Date.now()+1800000,promise});
    return promise;
  };
}
