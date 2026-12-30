import {routeShapes} from './route-shapes.mjs';
// ETD returns timestamps in milliseconds and durations in minutes, unlike v5.
const MINUTE = 60000;
const STEP = 15 * MINUTE;
const HORIZON = 7 * 24 * 60 * MINUTE;
const REQUEST_BUDGET = 30;
export const forecastSlot = (value, now) => {
  const time = Date.parse(value ?? '');
  return time > now && time <= now + HORIZON ? Math.ceil(time / MINUTE) * MINUTE : undefined;
};

export function createRoadForecast(get, key) {
  let attempts = [];
  let retryAfter = 0;
  return async (a, b, requested, now) => {
    const slot = forecastSlot(requested, now);
    if (!key || !slot || slot > now + HORIZON || now < retryAfter) return;
    attempts = attempts.filter(time => time > now - 60 * MINUTE);
    if (attempts.length >= REQUEST_BUDGET) return;
    attempts.push(now);
    const count = Math.min(3, 1 + Math.floor((now + HORIZON - slot) / STEP));
    const coordinates = p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`;
    const params = new URLSearchParams({ key, origin:coordinates(a), destination:coordinates(b),
      strategy:'1', firsttime:String(slot/1000), interval:String(STEP/1000), count:String(count) });
    try {
      const raw = await get('https://restapi.amap.com/v4/etd/driving?' + params);
      if (String(raw?.errcode) !== '0') {
        retryAfter = now + 15 * MINUTE;
        return;
      }
      const times = Array.isArray(raw.data?.time_infos) ? raw.data.time_infos : [];
      const samples = Array.from({length:count}, (_, i) => slot + i * STEP).flatMap(time => {
        const row = times.find(item => Number(item?.starttime) === time);
        const selected = row?.elements?.[0];
        const minutes = number(selected?.duration);
        const pathIndex = number(selected?.pathindex);
        const path = pathIndex !== undefined && raw.data?.paths?.[pathIndex];
        return minutes > 0 && path ? [{ time, minutes, path }] : [];
      });
      const first = samples.find(sample => sample.time === slot);
      if (!first) return;
      const points = first.path.steps?.flatMap(step => String(step.polyline ?? '').split(';').filter(Boolean).map(pair => {
        const [longitude, latitude, extra] = pair.split(',').map(number);
        if (extra !== undefined || longitude === undefined || latitude === undefined || Math.abs(longitude)>180 || Math.abs(latitude)>90)
          throw Error('Invalid ETD shape');
        return { longitude, latitude };
      }));
      const distance = number(first.path.distance);
      if (!points || points.length < 2 || distance === undefined || distance < 0) return;
      const durations = samples.map(sample => Math.ceil(sample.minutes));
      return {
        leg:{from:a.name,to:b.name,duration:first.minutes*60,distance,points,alternatives:routeShapes([{...first.path,cost:{duration:first.minutes*60}}],'driving'),endpointAnchors:[a.anchor,b.anchor]},
        prediction:{departure:new Date(slot).toISOString(),
          ...(durations.length > 1 && {sampleRange:{min:Math.min(...durations),max:Math.max(...durations),
            count:durations.length,until:new Date(samples.at(-1).time).toISOString()}})},
      };
    } catch {
      retryAfter = now + MINUTE;
    }
  };
}

function number(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}
