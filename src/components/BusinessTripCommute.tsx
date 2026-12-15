import {useReferences,referenceModes,chosenReading,loadReference} from "../lib/exampleRoutes";
import { presentRoute } from "../lib/routePresentation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Trip } from "../lib/tripDomain";
import { assessCommute, type Freshness } from "../lib/tripFeasibility";
import { pairDeparture, useTodayLegs } from "../lib/useTodayLegs";
import { placePairKey, routeProviderMode, type TodayLegPair, type TravelMode } from "../lib/todayMap";
import { routeMapLink } from "../lib/navigationLinks";
import { roadAccessMode, sourceLabel, type RoadAccessMode } from "../lib/smartRoutes";
import { copilotCommute, type CopilotCommuteInput } from "../lib/aiContext";
import { demoLegResults, isDemoCongestionLeg } from "../lib/demoWorkspace";
import { RouteLeg } from "./RouteLeg";

export type CommuteChoice = { id:string; mode:TravelMode; index?:number };

export function BusinessTripCommute({ trip, onRoute, preferred, initialChoice, onChoice, onNavigate, freshness, owner, bufferOverrides = {}, accessOverrides, onBufferChange, onAccessChange, onAssessment, renderRows, demoCongestion = false, onDemoCongestion }: {
  trip: Trip;
  demoCongestion?: boolean;
  onDemoCongestion?: () => void;
  renderRows: (rows: ReadonlyMap<string, ReactNode>) => ReactNode;
  freshness:Freshness;
  owner:string;
  accessOverrides?: Partial<Record<RoadAccessMode, number>>;
  onAssessment?: (commute:CopilotCommuteInput | undefined) => void;
  onAccessChange?: (mode:RoadAccessMode, minutes:number | undefined) => void;
  onBufferChange?: (pair:TodayLegPair, minutes:number | undefined) => void;
  initialChoice?: CommuteChoice;
  preferred?: (pair: TodayLegPair)=>CommuteChoice;
  onChoice?:(choice:CommuteChoice|undefined)=>void;
  onNavigate: (choice:CommuteChoice) => void;
  onRoute: (route: import("../lib/spatialMap").MapRoute | null) => void;
  bufferOverrides?: Record<string,number>;
}) {
  const [selection, updateSelection] = useState<CommuteChoice | undefined>(initialChoice);
  const setSelection = (choice:CommuteChoice|undefined) => {updateSelection(choice);onChoice?.(choice);};
  const [retry,setRetry] = useState(0);
  const latestRoute = useRef(onRoute);
  latestRoute.current = onRoute;
  const segment = selection && trip.segments.find(segment => segment.kind === "commute" && segment.id === selection.id);
  const pair = segment?.kind === "commute" ? segment.pair : undefined;
  const {legs,loading} = useTodayLegs({
    pairs: pair && !owner.startsWith("demo:") ? [pair] : [], owner, retryCount:retry, accessOverrides,
    choices:pair && selection ? {[pair.id]:selection.mode} : {}, compare:pair?.id,
  });
  const demo = owner.startsWith("demo:");
  const demonstration = useMemo(() => pair && demo ? demoLegResults([pair],freshness.now,demoCongestion)[pair.id] : undefined, [pair,demo,freshness.now,demoCongestion]);
  const refs=useReferences(demo);
  const choose=(index:number)=>{if(selection)setSelection({...selection,index});};
  const latestChoice=useRef(choose);
  latestChoice.current=choose;
  const values=useMemo(()=>{
    if(!pair)return;
    const all=demonstration ? referenceModes(pair,demonstration,refs) : legs[pair.id];
    const active=selection && all?.[selection.mode];
    return active && selection?.index ? {...all,[selection.mode]:chosenReading(active,selection.index)} : all;
  },[pair,demonstration,refs,legs,selection]);
  const result = selection && (values?.[selection.mode] ?? values?.[routeProviderMode(selection.mode)]);
  useEffect(()=>{
    if(result?.referenceKey && result.shapeState==="loading")loadReference(result.referenceKey);
  },[result]);
  const safety = pair ? bufferOverrides[placePairKey(pair)] : undefined;
  const access = selection && roadAccessMode(selection.mode) ? accessOverrides?.[selection.mode] : undefined;
  const assessment = useMemo(() => pair && selection
    ? assessCommute(pair,Object.values(values ?? {}),selection.mode,freshness,{bufferOverride:safety,accessOverride:access})
    : undefined, [pair,selection,values,freshness,safety,access]);
  const reportAssessment=useRef(onAssessment);
  reportAssessment.current=onAssessment;
  useEffect(() => {
    reportAssessment.current?.(pair && assessment ? copilotCommute(pair,assessment.plan,result) : undefined);
  },[pair,assessment,result]);
  const plan = assessment?.plan;
  const risk = assessment?.risk;
  const activeId = pair?.id;
  const routeState = plan?.routeState;
  const late = plan?.status === "insufficient" || plan?.status === "overlap";
  useEffect(() => {
    if(selection && (!result && loading || result?.shapeState==="loading"))return;
    latestRoute.current(result && pair && selection && activeId && (routeState === "fresh" || routeState === "reference")
      ? {...presentRoute(pair,result,selection.mode,late,demo), selectOption:index=>latestChoice.current(index)} : null);
  }, [result, activeId, late, routeState, pair, selection, demo,loading]);
  const links = trip.segments.flatMap(segment => segment.kind === "commute" && !segment.pair.sameSpot ? [segment.pair] : []);
  const rows = new Map(links.map(pair => {
      const current = selection?.id === pair.id ? selection : undefined;
      const currentPlan = current ? plan : undefined;
      const routeRisk = current ? risk : undefined;
      const currentResult = current ? result : undefined;
      const link = current && currentResult ? routeMapLink(pair.from.place, pair.to.place, current.mode) : null;
      return [pair.from.event.id, <div className="trip-leg-row" data-trip-segment={pair.id}>
        <p className="trip-leg-route">{pair.from.place.name}<span aria-hidden="true"> → </span>{pair.to.place.name}</p>
        <RouteLeg previousEnd={pair.from.event.end} endpoints={pair.from.place.name+" → "+pair.to.place.name}
          mode={current?.mode ?? "transit"}
          minutes={currentResult?.minutes}
          plan={currentPlan}
          loading={Boolean(current && loading && !currentResult)}
          failed={Boolean(current && !loading && !currentResult && !owner.startsWith("demo:"))}
          focused={Boolean(current)}
          risk={routeRisk}
          source={current && currentResult ? sourceLabel(currentResult, current.mode) : undefined}
          observedAt={currentResult?.observedAt}
          plannedAt={pairDeparture(pair)}
          route={currentResult} destination={pair.to.event.title}
          bufferOverride={pair ? bufferOverrides[placePairKey(pair)] : undefined}
          options={(["walking","transit","driving","selfDrive"] as const).map(mode => ({
            mode,
            indicative: values?.[mode]?.source==="estimate" && !values?.[mode]?.shapeAt,
            accessMinutes: roadAccessMode(mode) ? accessOverrides?.[mode] : 0,
            minutes: current ? (values?.[mode] ?? values?.[routeProviderMode(mode)])?.minutes : undefined,
          }))}
          onAlternative={choose}
          onChooseMode={mode => { setSelection({ id: pair.id, mode }); }}
          accessOverride={current && roadAccessMode(current.mode) ? accessOverrides?.[current.mode] : undefined}
          onBufferChange={onBufferChange && (minutes => onBufferChange(pair,minutes))}
          onAccessChange={onAccessChange}
          simulateTraffic={demo && !currentResult?.choice && current?.mode === "driving" && isDemoCongestionLeg(pair)}
          onRetry={() => {
            if (demo && current?.mode === "driving" && isDemoCongestionLeg(pair)) onDemoCongestion?.();
            else { setSelection({ id: pair.id, mode: current?.mode ?? pair.defaultMode }); setRetry(value => value+1); }
          }}
          onToggle={open => {
            if (open && !current) {
              setSelection(preferred?.(pair) ?? {id:pair.id,mode:pair.defaultMode});
              window.dispatchEvent(new CustomEvent("wayline:trip-open",{detail:pair.id}));
            }
            if (!open && current) { setSelection(undefined); onRoute(null); }
          }}
          navigation={link ? { href: link.href, label: "导航", target: link.target } : null}
          onNavigate={() => { if (current && !link?.target) onNavigate({ id: pair.id, mode: current.mode }); }}
          note={demo && !currentResult ? <p className="leg-note">此段暂无演示路线。</p> : null}
        />
      </div>] as const;
  }));
  return renderRows(rows);
}
