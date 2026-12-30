import { symbols } from "./symbols";

export function JourneyIcon({name,size=20}:{name:keyof typeof symbols|"transit";size?:number}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={size<18?1.9:1.72} strokeLinecap="round" strokeLinejoin="round">
    <path d={symbols[name==="transit"?"rail":name]} />
  </svg>;
}
