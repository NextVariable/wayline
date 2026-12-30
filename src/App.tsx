import { MobilityBrief } from "./components/MobilityBrief";
import { liveEntry } from "./lib/liveEntry";
import {setDemoFlag} from "./lib/demoScope";
import { JourneyIcon } from "./experience/JourneyIcon";
import { JourneyPreview } from "./experience/JourneyPreview";
import { presentRoute } from "./lib/routePresentation";
import type { MapRoute } from "./lib/spatialMap";
import { UserRound, TrainFront, CalendarDays as SourceCalendar, ArchiveRestore } from "lucide-react";
import { isPublicPreview,localExample } from "./lib/publicPreview";
import { classifyLocation } from "./lib/calendarPlaces";
import { isDesktopShowcase, isShowcase } from "./lib/spatialMedia";
import { DateNavigator } from "./experience/DateNavigator";
import { WorkspaceHeader, Wordmark } from "./experience/WorkspaceHeader";
import { workspaceSurface, type MainArea, type OverlayPanel } from "./experience/navigation";
import { useWorkspaceNavigation } from "./experience/useWorkspaceNavigation";
import type { SheetPosition } from "./experience/sheetGesture";
import type { ScheduleView } from "./components/ScheduleAssistant";
import { planCalendarImport } from "./lib/calendarImportPlan";
import type { RoadAccessMode } from "./lib/smartRoutes";
import type { CommuteChoice } from "./components/BusinessTripCommute";
import { BusinessTripConnections } from "./components/BusinessTripConnections";
import { tripTransfers } from "./lib/tripTransfers";
import { buildTravelWorkspace, tripTimeline } from "./lib/tripIntelligence";
import { assignTripBookings, collectTripBookings } from "./lib/businessOrders";
import { assessCommute, assessTrip, calendarRisks } from "./lib/tripFeasibility";
import { useBookingPlaces, bookingPlaceKey } from "./lib/useBookingPlaces";
import { useTripMailbox } from "./lib/useTripMailbox";
import {storedPlaceCity} from "./lib/placeCity";
import { useGoogleCalendar } from "./lib/useGoogleCalendar";
import { mergeGoogleSnapshot, reconcileCalendarRoute, persistCalendarState, suppressCalendarEntry } from "./lib/googleCalendarSync";
import { useWorkspaceMotion } from "./lib/useWorkspaceMotion";
import { mapPopoverPosition } from "./lib/mapPopoverPosition";
import { readCalendarEntries, mergeCalendarEntries } from "./lib/calendarEvents";
import { readPlaceAliases, writePlaceAliases, type PlaceAliases } from "./lib/placeAliases";
import { useCalendarPlaces } from "./lib/useCalendarPlaces";
import { calendarMapPlaces, pendingPlaces, confirmPlace, acceptSuggestion, rejectSuggestion, ignorePlace } from "./lib/calendarPlaces";
import { GoogleCalendarConnection } from "./components/GoogleCalendarConnection";
import { CalendarPlaceHint, SearchPlace } from "./components/CalendarPlaceHint";
import { useWorkspaceBack } from "./lib/useWorkspaceBack";
import { TodaySheetHandle } from "./components/TodaySheetHandle";
import { DayConnections } from "./components/DayConnections";
import { TodayPanel, revealConnection, type TodaySegment } from "./components/TodayPanel";
import { revealBooking } from "./components/TripBookingRow";
import { CopilotPanel } from "./components/CopilotPanel";
import { OFFLINE_AI_STATUS, fetchAiStatus, type AiProposal, type AiStatus } from "./lib/aiClient";
import { buildCopilotContext, copilotCommute, type CopilotCommuteInput } from "./lib/aiContext";
import { OfflineNotice } from "./components/OfflineNotice";
import {useReferences,referenceModes,loadReference,chosenReading} from "./lib/exampleRoutes";
import {demoRoute} from "./lib/demoRoute";
import { legPairs, continuesOnDay, outsideMainlandStop, localDateKey, placePairKey, routeProviderMode, type TodayLegPair, type TravelMode } from "./lib/todayMap";
import { legQueryTimes, pairDeparture, useTodayLegs, type LegResult } from "./lib/useTodayLegs";
import { BusinessTripsPanel } from "./components/BusinessTripsPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { groupBusinessTrips, readBusinessTripSettings, tripPlaces, writeBusinessTripSettings, type BusinessTripSettings } from "./lib/businessTrips";
import { DEMO_USER, DEMO_HOME, DEMO_NOW, createDemoMailbox, demoDay, demoLegResults, isDemoCongestionLeg, enterDemo, exitDemo, readDemoMode, resetDemo, ensureDemoWorkspace } from "./lib/demoWorkspace";
import { eventDay } from "./lib/tripDay";
import { buildTripActions, type TripAction } from "./lib/actionItems";
import { deleteAccount } from "./lib/account";
import { localScheduleEvent, mergeWorkspaceEvents } from "./lib/scheduleEvents";
import { addDays } from "./lib/smartIntake";
import { moveToTrash, restoreFromTrash, TRASH_DAYS } from "./lib/deletion";
const calendarLayerKey = (owner: string) => `whatto.mapCalendarLayer.${owner}`;
const readCalendarLayer = (owner: string) => { try { return localStorage.getItem(calendarLayerKey(owner)) !== "off"; } catch { return true; } };
const dayLabel = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" });

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MapZoomState } from "./lib/mapZoom";
import { MapCompass } from "./components/MapCompass";
import { MapDisplayOptions } from "./components/MapDisplayOptions";
import { MapBoundary } from "./components/MapBoundary";
import { PlaceCard } from "./components/PlaceCard";
import { accountUser, chooseActiveUser, useAccount } from "./lib/account";
import { useWorkspaceSync } from "./lib/workspaceSync";
import { openFootprintStore } from "./lib/footprintStore";
import { CityPicker } from "./components/CityPicker";
import { DeferredWorkflow, preloadableWorkflow } from "./components/DeferredWorkflow";
import { Sidebar, type UserFilter } from "./components/Sidebar";
import { useToast } from "./components/Toast";
import {

  Navigation,
  Loader2,

  MessageCircle,
  Minus,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { usePanelFocus } from "./lib/usePanelFocus";
import { useHoverPopover } from "./lib/useHoverPopover";
import { useMapAppearance } from "./lib/useMapAppearance";
import { useCurrentLocation } from "./lib/useCurrentLocation";
import { shouldApplyLocation } from "./lib/currentLocation";
import type { City } from "./types/place";
import { useFootprints } from "./lib/useFootprints";
import { localDate } from "./lib/footprints";
import { gcjToWgs, wgsToGcj } from "./lib/trackCoordinates";
import type { FootprintSelection } from "./components/FootprintsPanel";
import { isSchedule, samePlace } from "./lib/placeIdentity";
import {
  useTripDraft,
  
  useUserCities,
} from "./lib/tripWorkspace";
import { cities, cityCatalog } from "./data/cities";
import { cityKey, cityScopeNames, uniqueCities } from "./lib/citySelection";
import { useCityView } from "./lib/useCityView";
import { officialAddressByName } from "./data/systemPlaces";
import {
  
  getCitiesGuideCategoriesPlaces,
  getCitiesPlacesByType,
  getCitiesGuidePlaces,
  
} from "./lib/guideFilters";
import { searchCitySystemPlaces } from "./lib/resourceSearch";
import { calendarSearchCity, reverseGeocodeAddress, searchPlaceCandidates, suggestPlaceCandidates, cachedPlaceSuggestions } from "./lib/geoSearch";
import {
  loadActiveUser,
  loadUserPlaces,
  saveActiveUser,
  saveUserPlaces,
  type AppUser,
} from "./lib/userStorage";
import type {
  CityName,
  MapMode,
  Place,
  SystemLayer,
} from "./types/place";

const DecisionWorkspace = import.meta.env.MODE === "candidate" ? lazy(()=>import("./experience/DecisionWorkspace")) : null;
const Passage = import.meta.env.MODE === "candidate" ? lazy(()=>import("./experience/Passage")) : null;
const MapView = lazy(() =>
  import("./components/MapView").then((m) => ({ default: m.MapView })),
);
const scheduleWorkflow = preloadableWorkflow(async () =>
  (await import("./components/ScheduleAssistant")).ScheduleAssistant,
);

const accountWorkflow = preloadableWorkflow(async () =>
  (await import("./components/AuthPanel")).AuthPanel,
);
const PlaceEditor = lazy(() =>
  import("./components/PlaceEditor").then((m) => ({ default: m.PlaceEditor })),
);
const footprintsWorkflow = preloadableWorkflow(async () =>
  (await import("./components/FootprintsPanel")).FootprintsPanel,
);
const { View: ScheduleAssistant } = scheduleWorkflow;
const { View: AuthPanel } = accountWorkflow;
const { View: FootprintsPanel } = footprintsWorkflow;
const workspaceWorkflows = { schedule: scheduleWorkflow, account: accountWorkflow, footprints: footprintsWorkflow };

const defaultFilter: UserFilter = {
  kind: "status",
  value: "all",
  label: "地点",
};
const PersonalLive = lazy(()=>import('./r3/PersonalLive'));

export default function App() {
  const mode = useMapAppearance();
  const [mapMode, setMapMode] = useState<MapMode>("explore");

  const [todayPin, setTodayPin] = useState<{ owner: string; event: string } | null>(null);
  const unifiedWorkspace = !isDesktopShowcase;
  const [personalOpen] = useState(() => {
    if (isPublicPreview || localExample || isShowcase) return false;
    const url=new URL(location.href);
    if (import.meta.env.MODE === "hosted" || (import.meta.env.MODE === "mac" && url.pathname === "/")) return true;
    try {return liveEntry(url,sessionStorage)} catch {return liveEntry(url)}
  });
  const [pickedDay, setPickedDay] = useState<string>();
  const [mapCompact, setMapCompact] = useState(false);
  const [miniMapOpen, setMiniMapOpen] = useState(false);
  const [scheduleEntry, setScheduleEntry] = useState<ScheduleView>("agenda");
  const [copilotOpen, setCopilotOpen] = useState(false);
  const mobileAssistant = useRef<HTMLButtonElement>(null);
  const [copilotStatus, setCopilotStatus] = useState<AiStatus>(OFFLINE_AI_STATUS);
  const [copilotSeed, setCopilotSeed] = useState<{ id: number; text: string; example?: string } | null>(null);
  const appliedProposals = useRef<Set<string>>(new Set());
  const { activeOverlay, setActiveOverlay, cancelPendingWorkflow, presentWorkspace, openWorkflow, loadingWorkflow } =
    useWorkspaceNavigation(workspaceWorkflows, !unifiedWorkspace);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [workspaceCollapsed, setWorkspaceCollapsed] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);
  useWorkspaceMotion(workspaceRef,workspaceCollapsed);
  useLayoutEffect(()=>{
    // Hidden panels stop accepting keyboard input immediately, while their exit is still visible.
    for(const child of Array.from(workspaceRef.current?.children ?? [])) {
      if(child instanceof HTMLElement && child.matches(".workspace-header,.workspace-nav,.workspace-sidebar,.workspace-panel")) child.inert=workspaceCollapsed;
    }
  },[workspaceCollapsed]);
  const [guidesHomeRequest, setGuidesHomeRequest] = useState(0);
  const settingsHoverOrigin = useRef(false);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const settingsRef = usePanelFocus<HTMLDivElement>(settingsOpen && !settingsHoverOrigin.current);
  const settingsHover = useHoverPopover(settingsOpen, setSettingsOpen, settingsTrigger, settingsRef, settingsHoverOrigin);
  const closeMapSettings = useCallback(() => {
    setSettingsOpen(false);
    settingsTrigger.current?.focus({ preventScroll: true });
  }, []);
  const [settingsPosition, setSettingsPosition] = useState({left:0,top:0});
  useLayoutEffect(()=>{
    if(!settingsOpen || !settingsTrigger.current || !settingsRef.current)return;
    const update=()=>{
      if(!settingsTrigger.current || !settingsRef.current)return;
      const next=mapPopoverPosition(settingsTrigger.current.getBoundingClientRect(),{width:settingsRef.current.offsetWidth,height:settingsRef.current.offsetHeight},{width:window.innerWidth,height:window.innerHeight});
      setSettingsPosition(previous=>previous.left===next.left&&previous.top===next.top?previous:next);
    };
    update();
    const observer=new ResizeObserver(update);
    observer.observe(settingsRef.current);observer.observe(settingsTrigger.current);
    window.addEventListener("resize",update);window.visualViewport?.addEventListener("resize",update);
    return ()=>{observer.disconnect();window.removeEventListener("resize",update);window.visualViewport?.removeEventListener("resize",update);};
  }, [settingsOpen, settingsRef]);
  const [editPlace, setEditPlace] = useState<Place | null>(null);
  const [storageHealthy, setStorageHealthy] = useState(true);
  const [detailOrigin, setDetailOrigin] = useState<
    "schedule" | null
  >(null);
  const [scheduleEdit, setScheduleEdit] = useState<Place | null>(null);
  const [scheduleOrigin, setScheduleOrigin] = useState<OverlayPanel | null>(
    null,
  );
  useEffect(() => {
    if (!settingsOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest(".settings-popover, [data-map-settings]"))
        setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [settingsOpen]);
  const account = useAccount(!localExample && !isPublicPreview && !isShowcase);
  const [localUser, setActiveUser] = useState<AppUser>(() => localExample || isPublicPreview || isShowcase ? DEMO_USER : loadActiveUser());
  const [showLocalSpace, setShowLocalSpace] = useState(false);
  const [demoBoot] = useState(() => {
    if (personalOpen) setDemoFlag(false);
    const active = !personalOpen && readDemoMode();
    // 演示时钟固定在 12/5 08:10，任何时候打开都回放同一段行程。
    if (active) ensureDemoWorkspace();
    return { active, now: DEMO_NOW };
  });
  const [demoActive, setDemoActive] = useState(demoBoot.active);
  const [demoNow, setDemoNow] = useState(demoBoot.now);
  // 手机上的底部面板会随内容长高盖住地图角标，缺地点提示因此移入面板内渲染。
  const [compactLayout, setCompactLayout] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const sync = () => setCompactLayout(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  // Signed in → the account's own owner; otherwise the local space or guest (never a stale account).
  const accountKey = account.status === "signed-in" ? account.account.id : "";
  const accountEmail = account.status === "signed-in" ? account.account.email : "";
  const signedInUser = useMemo(() => accountKey ? accountUser({ id: accountKey, email: accountEmail }) : null,
    [accountKey, accountEmail]);
  // Bumped whenever the shown owner's data changes; drives the debounced cloud push.
  const [dataRevision, setDataRevision] = useState(0);
  const workspaceSync = useWorkspaceSync({
    account: signedInUser,
    pausePush: showLocalSpace || demoActive,
    changeKey: String(dataRevision),
    readFootprints: async owner => { const store = await openFootprintStore(owner); try { return await store.load(); } finally { store.close(); } },
    writeFootprints: async (owner, data) => { const store = await openFootprintStore(owner); try { await store.importData(data); } finally { store.close(); } },
    onReloaded: () => { try { sessionStorage.setItem("wayline.syncNotice", "1"); } catch { /* notice is optional */ } window.location.reload(); },
    onSignedOut: () => void account.refresh(),
  });
  // The account becomes the shown owner only once its cloud copy is in local storage.
  const accountReady = !!signedInUser && workspaceSync.readyOwner === signedInUser.id;
  const activeUser = demoActive
    ? DEMO_USER
    : accountReady && !showLocalSpace && signedInUser
      ? signedInUser
      : chooseActiveUser({status: "loading"}, localUser);
  const { status: liveMailbox, refresh: refreshMailbox } = useTripMailbox(!demoActive && activeUser.method === "google" ? activeUser.id : undefined);
  const demoMailbox = useMemo(() => demoActive ? createDemoMailbox(demoNow) : undefined, [demoActive, demoNow]);
  const mailbox = demoActive ? demoMailbox : liveMailbox?.connected ? liveMailbox : undefined;
  const [calendarState, setCalendarState] = useState(() => ({ owner:activeUser.id, events:readCalendarEntries(activeUser.id) }));
  const calendarEvents = useMemo(() => calendarState.owner === activeUser.id
    ? calendarState.events : readCalendarEntries(activeUser.id), [calendarState, activeUser.id]);
  const [tripSettingsOverride, setTripSettingsOverride] = useState<{ owner: string; settings: BusinessTripSettings }>();
  const [businessSelection, setBusinessSelection] = useState<{ owner: string; id: string } | null>(null);
  const [historySelection, setHistorySelection] = useState<{ owner: string; id: string } | null>(null);
  const businessSettings = useMemo(() => tripSettingsOverride?.owner === activeUser.id
    ? tripSettingsOverride.settings : readBusinessTripSettings(activeUser.id), [activeUser.id, tripSettingsOverride]);
  const saveBusinessSettings = (settings: BusinessTripSettings) => {
    try { writeBusinessTripSettings(activeUser.id, settings); }
    catch { addToast("出差设置暂时无法保存，关闭页面后可能丢失", "error"); }
    setTripSettingsOverride({ owner: activeUser.id, settings });
    if (activeUser.method === "google") setDataRevision(value => value + 1);
  };
  const [todayKey, setTodayKey] = useState(() => localDateKey(new Date()));
  // 演示工作区固定按 Asia/Shanghai 生成与归组，避免宿主时区把同一天拆到不同的本地日期。
  const effectiveTodayKey = demoActive ? demoDay(0, demoNow) : todayKey;
  useEffect(() => {
    const update = () => setTodayKey(localDateKey(new Date()));
    const timer = window.setInterval(update, 30_000);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, []);
  const [legPreference, setLegPreference] = useState<{ owner: string; values: Record<string, TravelMode> }>();
  const [roadAccessPreference, setRoadAccessPreference] = useState<{owner:string; values:Partial<Record<RoadAccessMode, number>>}>();
  const [bufferPreference, setBufferPreference] = useState<{ owner: string; values: Record<string, number> }>();
  const [compareLeg, setCompareLeg] = useState<string | null>(null);
  const [legFocus, setLegFocus] = useState<{ owner: string; id: string | null }>();
  const legFocusKey = `whatto.legFocus.${activeUser.id}`;
  const restoredLegFocus = useMemo(() => {
    try { return sessionStorage.getItem(legFocusKey); } catch { return null; }
  }, [legFocusKey]);
  const requestedLegFocus = legFocus?.owner === activeUser.id ? legFocus.id : restoredLegFocus;
  const rememberLegFocus = useCallback((id: string | null) => {
    setLegFocus({owner:activeUser.id, id});
    try { if (id) sessionStorage.setItem(legFocusKey, id); else sessionStorage.removeItem(legFocusKey); } catch { /* keep the in-page focus */ }
  },[activeUser.id,legFocusKey]);
  const [retryTodayRoutes, setRetryTodayRoutes] = useState(0);
  const [demoCongestion, setDemoCongestion] = useState(false);
  // Phrases the user pinned to a place ("公司" → 国贸大厦). Pulled cloud data reloads the page, so reading here stays current.
  const [placeAliases, setPlaceAliases] = useState(()=>readPlaceAliases(activeUser.id));
  // The 日程地点 map layer, per account, on unless turned off.
  const [calendarLayer, setCalendarLayer] = useState(()=>readCalendarLayer(activeUser.id));
  const changeCalendarLayer = (on: boolean) => { setCalendarLayer(on); try { localStorage.setItem(calendarLayerKey(activeUser.id), on ? "on" : "off"); } catch { /* the choice still applies for this visit */ } };
  const [placeLayers, setPlaceLayers] = useState({ saved: true, visited: false, booked: true });
  const [footprintSelection, setFootprintSelection] =
    useState<FootprintSelection>({ id: null, date: "", nonce: 0 });
  useEffect(
    () => setFootprintSelection({ id: null, date: "", nonce: 0 }),
    [activeUser.id],
  );
  const {
    activeCity,
    scope: cityScope,
    setActiveCity,
    setCityScope,
    selectedCities: selectedCityNames,
    selectCities,
    restored: cityRestored,
  } = useCityView(activeUser.id);
  const [userPlaces, setUserPlaces] = useState<Place[]>(() =>
    loadUserPlaces(activeUser),
  );
  // Local schedules join synced calendar events as workspace events, keeping
  // their Wayline identity instead of pretending to be external calendar data.
  const workspaceEvents = useMemo(
    () => mergeWorkspaceEvents(calendarEvents, userPlaces),
    [calendarEvents, userPlaces],
  );
  useEffect(() => {
    if (!demoActive) return;
    setActiveCity(DEMO_HOME);
    setCityScope("current");
  }, [demoActive, setActiveCity, setCityScope]);
  const footprints = useFootprints(activeUser.id, userPlaces);
  const visitedResourcePlaces = useMemo(() => footprints.snapshot.visits
    .filter(v => !v.deletedAt)
    .filter((v, i, rows) => rows.findIndex(q => q.name === v.name && q.city === v.city && Math.abs(q.lat-v.lat) < .001 && Math.abs(q.lng-v.lng) < .001) === i)
    .map((v): Place => ({ id: v.placeId, name: v.name, city: v.city,
      lat: v.lat, lng: v.lng, category: "custom", type: "user", source: "manual",
      status: "visited", isSaved: false, address: "", openingHours: "", description: "",
      tags: [], reason: "", distanceText: "", externalLinks: {} })), [footprints.snapshot.visits]);
  const [routePlaces, setRoutePlaces, routeSaved] = useTripDraft(activeUser.id);
  useEffect(() => { setDataRevision(value => value + 1); }, [userPlaces, routePlaces, calendarEvents, placeAliases, footprints.snapshot]);
  const skipNextPersist = useRef(false);
  const [activeFilter, setActiveFilter] = useState<UserFilter>(defaultFilter);
  const [activeLayers, setActiveLayers] = useState<SystemLayer[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [zoomCommand, setZoomCommand] = useState(0);
  const [northCommand, setNorthCommand] = useState(0);
  const [mapRotation, setMapRotation] = useState<number | null>(null);
  const [zoomState, setZoomState] = useState<MapZoomState>({ canZoomIn: false, canZoomOut: false });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [customCities, setCustomCities, citiesSaved] =
    useUserCities(activeUser);
  
  const currentLocation = useCurrentLocation(!demoActive && !personalOpen);
  const userLocation = useMemo(
    () =>
      currentLocation.position
        ? {
            lat: currentLocation.position.lat,
            lng: currentLocation.position.lng,
            label: "你",
          }
        : null,
    [currentLocation.position],
  );
  const [detectedCity, setDetectedCity] = useState<City | null>(null);
  const [locationFocus, setLocationFocus] = useState(0);
  const appliedLocation = useRef("");
  const locationIntent = useRef<{ id: number; apply: boolean; manualAt: number; overlay: string | null } | null>(null);
  const explicitLocation = useRef(false);
  const manualCityAt = useRef(cityRestored ? Infinity : 0);
  const { addToast } = useToast();
  // One-off notices around sign-in and sync.
  useEffect(() => {
    if (isShowcase) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("signin") === "denied") {
      addToast("已取消登录", "info");
      url.searchParams.delete("signin");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    try {
      if (sessionStorage.getItem("wayline.syncNotice")) {
 sessionStorage.removeItem("wayline.syncNotice");
        addToast("另一台设备有更新，已载入最新内容", "info");
      }
    } catch { /* storage unavailable */ }
  }, [addToast]);
  const { offerMigration, dismissMigration, migrateGuest } = workspaceSync;
  useEffect(() => {
    if (!offerMigration) return;
    dismissMigration();
    addToast("这台浏览器里有游客数据，要迁入你的账号吗？", "info", { label: "迁入", onClick: () => void migrateGuest(), dismissLabel: "不用" });
  }, [offerMigration, dismissMigration, migrateGuest, addToast]);
  useEffect(() => {
    if (workspaceSync.state !== "conflict") return;
    addToast("云端有更新。本机修改已保留，可在「资料与备份」处理。", "info");
  }, [workspaceSync.state, addToast]);

  const allCities = useMemo(
    () =>
      uniqueCities([
        ...cityCatalog,
        ...customCities,
        ...(detectedCity ? [detectedCity] : []),
        ...[...userPlaces, ...routePlaces].map((place) => ({
          name: place.city,
          lat: place.lat,
          lng: place.lng,
          zoom: 12,
        })),
      ]),
    [customCities, detectedCity, userPlaces, routePlaces],
  );
  const selectedCities = useMemo(
    () =>
      cityScopeNames(cityScope, activeCity, [
        ...allCities.map((item) => item.name),
        ...userPlaces.map((place) => place.city),
      ], selectedCityNames),
    [cityScope, activeCity, allCities, userPlaces, selectedCityNames],
  );
  const [cityResources, setCityResources] = useState<{
    city: string;
    layers: Partial<Record<SystemLayer, { places: Place[]; message: string }>>;
  }>({ city: "", layers: {} });
  const displayedDay = pickedDay ?? effectiveTodayKey;
  const [manualScopeDay, setManualScopeDay] = useState("");
  const dayScope = JSON.stringify([activeUser.id,displayedDay]);
  const dayCities = new Set(workspaceEvents.filter(event => !event.google?.stale && !event.google?.deletedAt &&
    (demoActive ? eventDay(event) : localDateKey(event.start)) === displayedDay).map(event => event.place?.city).filter(Boolean));
  const contextualCity = unifiedWorkspace && !activeOverlay && cityScope === "current" && manualScopeDay !== dayScope && dayCities.size === 1
    ? [...dayCities][0] : undefined;
  const city =
    (contextualCity ? allCities.find(item => cityKey(item.name) === cityKey(contextualCity)) : undefined) ??
    allCities.find((item) => cityKey(item.name) === cityKey(activeCity)) ??
    cities[3];
  const calendarCurrent=useRef({owner:activeUser.id,events:calendarEvents,route:routePlaces,city});
  calendarCurrent.current={owner:activeUser.id,events:calendarEvents,route:routePlaces,city};
  const commitCalendarEvents=(events:typeof calendarEvents,route=calendarCurrent.current.route)=>{
    const current=calendarCurrent.current;
    const next=reconcileCalendarRoute(route,current.events,events);
    persistCalendarState(current.owner,next.events,next.route);
    calendarCurrent.current={...current,...{events:next.events,route:next.route}};
    setCalendarState({owner:current.owner, events:next.events});setRoutePlaces(next.route);
  };
  // Hosted providers are account-scoped. The local placeholder is not the session owner.
  const providersReady = import.meta.env.MODE !== "hosted" || activeUser.method === "google";
  const googleCalendar=useGoogleCalendar(activeUser.id,async(incoming,connectionId,signal,deleted)=>{
    if(signal.aborted)return;
    // Places are resolved afterwards by useCalendarPlaces; a changed location drops its old coordinates in the merge.
    const current=calendarCurrent.current;
    const next=mergeGoogleSnapshot(current.events,incoming,connectionId,deleted);
    if(JSON.stringify(next)!==JSON.stringify(current.events)||JSON.stringify(reconcileCalendarRoute(current.route,current.events,next).route)!==JSON.stringify(current.route))commitCalendarEvents(next);
  },providersReady);
  const awaitingFirstSync = useRef<string | null>(null);
  const calendarStatus = googleCalendar.status;
  useEffect(() => {
    if (!calendarStatus?.connected) {
      awaitingFirstSync.current = null;
    } else if (!calendarStatus.lastSync) {
      awaitingFirstSync.current = activeUser.id;
    } else if (awaitingFirstSync.current === activeUser.id && !googleCalendar.error) {
      awaitingFirstSync.current = null;
      if (calendarStatus.events?.length) addToast("Google 日历已同步", "success");
    }
  }, [calendarStatus, activeUser.id, addToast, googleCalendar.error]);
  useEffect(() => {
    if (!selectedPlace?.calendarEventIds?.length) return;
    const eventIds = selectedPlace.calendarEventIds.filter(id =>
      workspaceEvents.some(event => event.id === id && event.place && samePlace(event.place, selectedPlace)));
    if (!eventIds.length) {
      setSelectedPlace(null);
      setDetailOrigin(null);
    } else if (eventIds.length !== selectedPlace.calendarEventIds.length) {
      setSelectedPlace({ ...selectedPlace, calendarEventIds: eventIds });
    }
  }, [workspaceEvents, selectedPlace]);
  const dateOptions = [-1, 0, 1].map(offset => {
    const date = new Date(displayedDay + "T12:00:00");
    date.setDate(date.getDate() + offset);
    return { key: localDateKey(date), label: dayLabel.format(date) };
  });
  const todayDate = useMemo(() => new Date(`${effectiveTodayKey}T00:00:00`), [effectiveTodayKey]);
  useCalendarPlaces({owner:activeUser.id,events:calendarEvents,aliases:placeAliases,city:String(city.name),day:effectiveTodayKey,commit:events=>commitCalendarEvents(events)});
  const pendingCalendarPlaces = useMemo(() => pendingPlaces(calendarEvents, { now: todayDate }), [calendarEvents, todayDate]);
  // Fixing a place writes the calendar and, when a phrase is remembered, the aliases; a failed write is reported, never hidden.
  const fixCalendarPlace = (update: (events: typeof calendarEvents) => { events: typeof calendarEvents; aliases?: PlaceAliases }) => {
    try {
      const next = update(calendarCurrent.current.events);
      if (next.aliases) { writePlaceAliases(activeUser.id, next.aliases); setPlaceAliases(next.aliases); }
      commitCalendarEvents(next.events);
      return true;
    } catch (error) {
      addToast(error instanceof Error ? error.message : "未能保存，请重试", "error");
      return false;
    }
  };
  useEffect(()=>{
    const url=new URL(window.location.href);
    // The schedule remounts on an owner change. Only consume the return URL
    // once the account workspace is active, or it opens an empty guest agenda.
    if (account.status === "loading" || (account.status === "signed-in" && !accountReady)) return;
    const gmailResult = url.searchParams.get("gmail");
    const calendarResult = url.searchParams.get("calendar");
    if (calendarResult === "denied") addToast("未连接 Google 日历，可重新授权", "info");
    if (calendarResult || gmailResult || url.searchParams.get("sources")==="google") {
      url.searchParams.delete("sources");
      setScheduleEntry("sources");
      setActiveOverlay("schedule");
      if (gmailResult) {
        if (!personalOpen) setScheduleOrigin("business-trips");
        if (gmailResult === "denied") addToast("未连接 Gmail", "info");
      }
      url.searchParams.delete("calendar");
      url.searchParams.delete("gmail");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, [account.status, accountReady, personalOpen, addToast, setActiveOverlay]);
  useEffect(() => {
    if (activeUser.method !== "google" || account.status !== "signed-in") return;
    try {
      if (sessionStorage.getItem("wayline.returnToSources") !== "1") return;
      sessionStorage.removeItem("wayline.returnToSources");
    } catch { return; }
    setScheduleEntry("sources");
    setActiveOverlay("schedule");
  },[activeUser.method,account.status,setActiveOverlay]);
  const resourceCity = cityScope === "current" && activeOverlay !== "footprints" ? city.name : "";
  useEffect(() => {
    if (demoActive) return;
    if (!resourceCity || !activeLayers.length) return;
    const controller = new AbortController();
    setCityResources(previous => previous.city === resourceCity ? previous : { city: resourceCity, layers: {} });
    for (const layer of activeLayers) {
      const label = layer === "business" ? "商务中心" : "交通枢纽";
      const update = (places: Place[], message: string) => {
        if (!controller.signal.aborted) setCityResources(previous => ({
          city: resourceCity,
          layers: { ...(previous.city === resourceCity ? previous.layers : {}), [layer]: { places, message } },
        }));
      };
      void searchCitySystemPlaces(resourceCity, layer, controller.signal).then(({ places, incomplete }) => {
        update(places, incomplete ? `部分${label}暂时无法加载` :
          places.length ? "" : `本市暂无可显示的${label}`);
      }).catch(() => update([], `${label}暂时无法加载`));
    }
    return () => controller.abort();
  }, [resourceCity, activeLayers, demoActive]);
  const resourceSearchError = cityResources.city === resourceCity
    ? activeLayers.map(layer => cityResources.layers[layer]?.message).filter(Boolean).join("。")
    : "";
  const auxiliaryOrigin = useRef<
    {
      overlay: OverlayPanel | null;
      place: Place | null;
      detail: "schedule" | null;
    }[]
  >([]);
  useEffect(() => {
    // A city change starts a new location context; never reopen an old city's detail.
    auxiliaryOrigin.current = auxiliaryOrigin.current.map((origin) => ({
      ...origin,
      place: null,
      detail: null,
    }));
  }, [activeCity]);
  const closeAuxiliary = useCallback(() => {
    const origin = auxiliaryOrigin.current.pop();
    setActiveOverlay(origin?.overlay ?? null);
    setSelectedPlace(origin?.place ?? null);
    setDetailOrigin(origin?.detail ?? null);
  }, [setActiveOverlay]);
  const openOverlay = () => openWorkflow("account", () => {
    const panel = "account";
    setWorkspaceCollapsed(false);
    setSettingsOpen(false);
    if (activeOverlay === panel) {
      closeAuxiliary();
      return;
    }
    auxiliaryOrigin.current.push({
      overlay: activeOverlay,
      place: selectedPlace,
      detail: detailOrigin,
    });
    setSelectedPlace(null);
    setActiveOverlay(panel);
  });
  const savedLocations = useMemo(
    () => userPlaces.filter((p) => !isSchedule(p) && p.isSaved !== false),
    [userPlaces],
  );
  const visibleUserPlaces = useMemo(() => {
    if (activeFilter.kind === "category")
      return getCitiesPlacesByType(
        savedLocations,
        selectedCities,
        activeFilter.value,
      );
    
    if (activeFilter.kind === "combined")
      return getCitiesGuideCategoriesPlaces(
        savedLocations,
        selectedCities,
        activeFilter.categories,
      );
    if (activeFilter.kind === "status" && activeFilter.value === "visited")
      return getCitiesGuidePlaces(
        [...savedLocations.filter(p => !visitedResourcePlaces.some(v => samePlace(v, p))), ...visitedResourcePlaces],
        selectedCities,
      ).filter((place) => place.status === "visited");
    if (activeFilter.kind === "status" && activeFilter.value !== "all")
      return getCitiesGuidePlaces(savedLocations, selectedCities).filter(
        (place) => place.status === activeFilter.value,
      );
    if (activeFilter.kind === "routes") return [];
    return getCitiesGuidePlaces(savedLocations, selectedCities);
  }, [activeFilter, selectedCities, savedLocations, visitedResourcePlaces]);

  const visibleSystemPlaces = useMemo(() => {
    if (!resourceCity || cityResources.city !== resourceCity) return [];
    return activeLayers.flatMap(layer => cityResources.layers[layer]?.places ?? []).map(place => {
      const visited = visitedResourcePlaces.some(item => samePlace(item, place));
      return visited ? { ...place, status: "visited" as const } : place;
    });
  }, [resourceCity, activeLayers, cityResources, visitedResourcePlaces]);


  const tripActive =
    activeOverlay === "schedule" ||
    !!(selectedPlace && detailOrigin) ||
    (activeOverlay === "account" && auxiliaryOrigin.current.some( (origin) =>
          origin.overlay === "schedule" ||
          !!origin.detail,
      ));


  const bookingCities = useMemo(() => allCities.map(city => city.name), [allCities]);
  const model = useMemo(() => buildTravelWorkspace({events:workspaceEvents,settings:businessSettings,day:todayDate,mailbox:mailbox?.singleSample ? undefined : mailbox,cities:bookingCities,todayKey:effectiveTodayKey,selectedDayKey:unifiedWorkspace ? displayedDay : undefined,dayOf:demoActive ? eventDay : undefined}),
    [workspaceEvents,businessSettings,todayDate,effectiveTodayKey,unifiedWorkspace,displayedDay,demoActive,mailbox,bookingCities]);
  const {today,stops:todayStops,pairs,trips:businessTrips,plans:bookingPlan} = model;
  const effectiveBusinessSettings = {...businessSettings,home:model.home};
  const [clockNow, setClockNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setClockNow(Date.now());
    const timer = window.setInterval(update,30_000);
    document.addEventListener("visibilitychange",update);
    return () => {window.clearInterval(timer); document.removeEventListener("visibilitychange",update);};
  }, []);
  const focusedTodayLeg = pairs.some(pair => pair.id === requestedLegFocus) ? requestedLegFocus : null;
  const legModeKey = `whatto.legModes.${activeUser.id}`;
  const preferences = useMemo(() => {
    if (legPreference?.owner === activeUser.id) return legPreference.values;
    try {
      const stored = JSON.parse(localStorage.getItem(legModeKey) ?? "{}");
      return Object.fromEntries(Object.entries(stored ?? {}).filter(([, mode]) =>
        mode === "walking" || mode === "transit" || mode === "driving" || mode === "selfDrive")) as Record<string, TravelMode>;
    } catch { return {}; }
  }, [legPreference, legModeKey, activeUser.id]);
  const choices = useMemo(() => Object.fromEntries(pairs.map(pair =>
    [pair.id, preferences[placePairKey(pair)] ?? pair.defaultMode])), [pairs, preferences]);
  const bufferKey = `wayline.routeBuffers.${activeUser.id}`;
  const bufferOverrides = useMemo(() => {
    if (bufferPreference?.owner === activeUser.id) return bufferPreference.values;
    try {
      const stored = JSON.parse(localStorage.getItem(bufferKey) ?? "{}");
      return Object.fromEntries(Object.entries(stored ?? {}).filter(([, minutes]) =>
        typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0 && minutes <= 360)) as Record<string, number>;
    } catch { return {}; }
  }, [bufferPreference, bufferKey, activeUser.id]);
  const roadAccessKey = `wayline.roadAccess.${activeUser.id}`;
  const roadAccessMinutes = useMemo(() => {
    if (roadAccessPreference?.owner === activeUser.id) return roadAccessPreference.values;
    try {
      const stored = JSON.parse(localStorage.getItem(roadAccessKey) ?? "{}");
      return Object.fromEntries(Object.entries(stored ?? {}).filter(([mode, value]) =>
        (mode === "driving" || mode === "selfDrive") && typeof value === "number" &&
        Number.isInteger(value) && value >= 0 && value <= 120)) as Partial<Record<RoadAccessMode, number>>;
    } catch { return {}; }
  }, [roadAccessKey, roadAccessPreference, activeUser.id]);
  const chooseRoadAccess = (mode:RoadAccessMode, minutes:number | undefined) => {
    const values = { ...roadAccessMinutes };
    if (minutes === undefined) delete values[mode]; else values[mode] = minutes;
    setRoadAccessPreference({owner:activeUser.id, values});
    try { localStorage.setItem(roadAccessKey, JSON.stringify(values)); } catch { /* session only */ }
  };
  const chooseBuffer = (pair: TodayLegPair, minutes: number | undefined) => {
    const values = { ...bufferOverrides };
    const key = placePairKey(pair);
    if (minutes === undefined) delete values[key]; else values[key] = minutes;
    setBufferPreference({ owner: activeUser.id, values });
    try { localStorage.setItem(bufferKey, JSON.stringify(values)); } catch { /* retain the selection for this session */ }
  };
  const chooseTodayMode = (pair: TodayLegPair, mode: TravelMode) => {
    const values = { ...preferences, [placePairKey(pair)]: mode };
    setLegPreference({ owner: activeUser.id, values });
    try { localStorage.setItem(legModeKey, JSON.stringify(values)); } catch { /* retain the selection for this session */ }
  };
  const [searchView, setSearchView] = useState(false);
  const [searchResult, setSearchResult] = useState<Place | null>(null);
  const todayVisible = !activeOverlay && !tripActive;
  const closeSearchView = useCallback(() => {
    setSearchView(false);
    setSearchResult(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".experience-header [aria-label='搜索与收藏']")?.focus());
  }, []);
  const { legs: liveTodayLegs, loading: todayLoading } = useTodayLegs({
    pairs: todayVisible && !demoActive && !personalOpen ? pairs : [], choices, owner: activeUser.id, retryCount: retryTodayRoutes, compare: compareLeg, accessOverrides:roadAccessMinutes,
  });
  const demoTodayLegs = useMemo(() => demoActive && todayVisible ? demoLegResults(pairs, demoNow, demoCongestion) : {},
    [demoActive, todayVisible, pairs, demoNow, demoCongestion]);
  const todayLegResults = demoActive ? demoTodayLegs : liveTodayLegs;
  const freshness = useMemo(() => {
    // 演示工作区使用合成数据，不声称连接了真实 Google/Gmail。
    if (demoActive) return { calendarCurrent: true, mailboxCurrent: true, now: demoNow };
    return {
      calendarCurrent: !!googleCalendar.status?.connected && !!googleCalendar.status.lastSync &&
        clockNow - googleCalendar.status.lastSync < 10 * 60_000 && !googleCalendar.error,
      mailboxCurrent: !!mailbox?.lastSync && clockNow-mailbox.lastSync < 30 * 60_000 && !mailbox.uncertain && !mailbox.needsReconnect && !mailbox.partial && !mailbox.singleSample,
      now:clockNow,
    };
  }, [demoActive,demoNow,clockNow,googleCalendar.status,googleCalendar.error,mailbox]);
  const [reviewClosed,closeReview]=useState(false);
  const leaveReview=()=>{
    const url=new URL(location.href);
    url.searchParams.delete("route");
    history.replaceState(history.state,"",url);
    closeReview(true);
  };
  const direction=!reviewClosed && localExample && demoActive && Passage && new URLSearchParams(location.search).get("route");
  const passageDay=useMemo(()=>(direction==="plus" || direction==="A" || direction==="B") ? legPairs(workspaceEvents,effectiveTodayKey,eventDay) : [],
    [direction,workspaceEvents,effectiveTodayKey]);
  const passage=passageDay.find(isDemoCongestionLeg);
  const referenceData=useReferences(!passage);
  const [todayVariant,setTodayVariant]=useState({owner:"",id:"",mode:"",index:0});
  useEffect(()=>{
    if(!demoActive || passage)return;
    for(const pair of pairs){
      const entry=referenceModes(pair,demoTodayLegs[pair.id]??{},referenceData)[choices[pair.id]];
      if(entry?.referenceKey && entry.shapeState==="loading")loadReference(entry.referenceKey);
    }
  },[pairs,choices,demoTodayLegs,demoActive,referenceData,passage]);
  const todaySegments = useMemo<TodaySegment[]>(() => pairs.map(pair => {
    const mode = choices[pair.id];
    const all=todayLegResults[pair.id]??{};
    const values=demoActive ? referenceModes(pair,all,referenceData) : {...all};
    const reading=values[mode];
    if(reading && todayVariant.owner===activeUser.id && todayVariant.id===pair.id && todayVariant.mode===mode)
      values[mode]=chosenReading(reading,todayVariant.index);
    const options = values;
    const result = values[mode] ?? values[routeProviderMode(mode)];
    const bufferOverride = bufferOverrides[placePairKey(pair)];
    const accessOverride = mode === "driving" || mode === "selfDrive" ? roadAccessMinutes[mode] : undefined;
    const assessment = assessCommute(pair, Object.values(values), mode, freshness, { bufferOverride, accessOverride });
    return {pair, mode, result, options, bufferOverride, accessOverride, accessOverrides:roadAccessMinutes, ...assessment};
  }), [pairs, choices, todayLegResults, freshness, bufferOverrides, roadAccessMinutes, demoActive,referenceData,todayVariant,activeUser.id]);
  const todayConflicts = useMemo(() => calendarRisks(workspaceEvents,freshness,today?.dateKey ?? effectiveTodayKey)
    .filter(risk => risk.type === "overlap" && !todaySegments.some(({pair,plan}) =>
      plan.status === "overlap" && pair.from.event.id === risk.eventIds[0] && pair.to.event.id === risk.eventIds[1])),
    [workspaceEvents,freshness,today,effectiveTodayKey,todaySegments]);
  const todayEventIds = useMemo(() => new Set(workspaceEvents
    .filter(event => (demoActive ? eventDay(event) : localDateKey(event.start)) === (unifiedWorkspace ? displayedDay : effectiveTodayKey)).map(event => event.id)),
  [workspaceEvents, effectiveTodayKey, displayedDay, unifiedWorkspace, demoActive]);
  // 今天的订单风险需要同时出现在 Today 与 Trips，避免两个入口结论不一致。
  const todayTripRisks = useMemo(() => {
    if (!todayEventIds.size) return [];
    return [...model.tripModels.values()].flatMap(trip => assessTrip(trip, freshness, [], {})
      .filter(risk => risk.eventIds.some(id => todayEventIds.has(id)) &&
        ["booking-change", "booking-conflict", "missing-stay", "missing-transport"].includes(risk.type)));
  }, [model, freshness, todayEventIds]);
  const todayActions = useMemo(() => buildTripActions({
    risks: [
      ...todayConflicts,
      ...todayTripRisks,
      ...todaySegments.flatMap(segment => segment.risk ? [segment.risk] : []),
    ],
    events: workspaceEvents,
    now: clockNow,
  }), [todayConflicts, todayTripRisks, todaySegments, workspaceEvents, clockNow]);
  const showTodayOnMap = todayVisible && calendarLayer && todayStops.length > 0;
  const todayRoutes = useMemo<MapRoute[]|undefined>(() => showTodayOnMap ? [...todaySegments.flatMap(({ pair, result, plan, mode }) =>
    result && (plan.routeState === "fresh" || plan.routeState === "reference") ? [{...presentRoute(pair,result,mode,plan.status === "insufficient" || plan.status === "overlap",demoActive),
      comparing:compareLeg===pair.id,
      completed:Date.parse(pair.to.event.end)<freshness.now,
      selectOption:(index:number)=>{setTodayVariant({owner:activeUser.id,id:pair.id,mode,index});rememberLegFocus(pair.id);setCompareLeg(pair.id);}
    }] : []
  ), ...Array.from(model.rides.values()).filter(r=>r.confirmed).map(({pair}):MapRoute=>({
    id:pair.id,intercity:true,late:false,endpoints:[pair.from.place,pair.to.place],
    points:[pair.from,pair.to].map(({place})=>({latitude:place.lat,longitude:place.lng})),
  }))] : undefined, [showTodayOnMap, model.rides, todaySegments, compareLeg, demoActive,freshness.now,activeUser.id,rememberLegFocus]);
  const selectedTodayStop = todayVisible && todayPin?.owner === activeUser.id
    ? todayStops.find(stop => stop.event.id === todayPin.event) : undefined;
  const todayPlaces = useMemo(() => showTodayOnMap ? todayStops
    .filter((stop, index, stops) => stops.findIndex(item => samePlace(item.place, stop.place)) === index)
    .map(stop => ({ ...stop.place, calendarEventIds: todayStops.filter(item => samePlace(item.place, stop.place)).map(item => item.event.id) })) : [], [showTodayOnMap, todayStops]);
  const todayNavKey = `wayline.todayNav.${activeUser.id}`;
  useEffect(() => {
    const clear = () => { try { sessionStorage.removeItem(todayNavKey); } catch { /* optional tab storage */ } };
    try {
      const raw = sessionStorage.getItem(todayNavKey);
      if (raw) {
        clear();
        const saved = JSON.parse(raw);
        if (typeof saved.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(saved.day) && typeof saved.eventId === "string") {
          setPickedDay(saved.day);
          setTodayPin({owner:activeUser.id,event:saved.eventId});
          if (typeof saved.comparison === "string") setCompareLeg(saved.comparison);
        }
      }
    } catch { clear(); }
    const onReturn = (event:PageTransitionEvent) => { if (event.persisted) clear(); };
    window.addEventListener("pageshow",onReturn);
    return () => window.removeEventListener("pageshow",onReturn);
  },[activeUser.id,todayNavKey]);
  const businessNavKey = `whatto.businessNav.${activeUser.id}`;
  const [resumedCommute, setResumedCommute] = useState<{ owner: string; tripId: string; choice: CommuteChoice }>();
  useEffect(() => {
    if (!businessTrips.length) return;
    try {
      const raw = sessionStorage.getItem(businessNavKey);
      if (!raw) return;
      sessionStorage.removeItem(businessNavKey);
      const data = JSON.parse(raw);
      if (!businessTrips.some(trip => trip.id === data?.tripId) || typeof data?.choice?.id !== "string" ||
        !["walking", "transit", "driving", "selfDrive"].includes(data.choice.mode)) return;
      setBusinessSelection({owner:activeUser.id, id:data.tripId});
      setResumedCommute({owner:activeUser.id, tripId:data.tripId, choice:data.choice});
      setActiveOverlay("business-trips");
    } catch { /* recovery is optional if tab storage is unavailable */ }
  }, [activeUser.id, businessNavKey, businessTrips, setActiveOverlay]);
  useEffect(() => {
    const clear = (event: PageTransitionEvent) => {
      if (event.persisted) try { sessionStorage.removeItem(businessNavKey); } catch { /* current page already retains its state */ }
    };
    window.addEventListener("pageshow", clear);
    return () => window.removeEventListener("pageshow", clear);
  }, [businessNavKey]);
  const selectedBusinessTrip = businessSelection?.owner === activeUser.id
    ? businessTrips.find(item => item.id === businessSelection.id) : undefined;
  const selectedModel = selectedBusinessTrip && model.tripModels.get(selectedBusinessTrip.id);
  const selectedPlan = selectedBusinessTrip && bookingPlan.get(selectedBusinessTrip.id);
  const [tripCommuteAssessment, setTripCommuteAssessment] = useState<{owner:string; tripId:string; commute:CopilotCommuteInput}>();
  // Reuse only already-loaded example readings for tomorrow. Never add this local
  // answer supplement to the request context or perform a new supplier request.
  const checkoutReadings=useMemo(()=>{
    if(!demoActive)return [];
    const next=legPairs(workspaceEvents,demoDay(1,demoNow),eventDay);
    return next.filter(p=>/退房/.test(p.from.event.title)).flatMap(pair=>{
      const mode=choices[pair.id]??preferences[placePairKey(pair)]??pair.defaultMode;
      const results=referenceModes(pair,demoLegResults([pair],demoNow)[pair.id],referenceData);
      const result=results[mode];
      if(result?.shapeState!=="reference")return [];
      const {verdict}=assessCommute(pair,[result],mode,freshness,{
        bufferOverride:bufferOverrides[placePairKey(pair)],
        accessOverride:mode==="driving"||mode==="selfDrive"?roadAccessMinutes[mode]:undefined
      });
      return [copilotCommute(pair,verdict,result)];
    });
  },[demoActive,workspaceEvents,demoNow,choices,preferences,referenceData,freshness,bufferOverrides,roadAccessMinutes]);
  const copilotContext = useMemo(() => {
    const tomorrow = demoActive ? demoDay(1, demoNow) : localDateKey(new Date(clockNow + 86_400_000).toISOString());
    const days = new Set([effectiveTodayKey, tomorrow]);
    if (activeOverlay === null) days.add(displayedDay);
    const tripPairs = activeOverlay === "business-trips" ? selectedModel?.segments.flatMap(segment => segment.kind === "commute" ? [segment.pair] : []) ?? [] : [];
    const selectedEventIds = new Set(tripPairs.flatMap(pair => [pair.from.event.id,pair.to.event.id]));
    const events = workspaceEvents
      .filter(event => !event.google?.deletedAt && (selectedEventIds.has(event.id) || days.has(demoActive ? eventDay(event) : localDateKey(event.start))))
      .map(event => ({
        id: event.id,
        title: event.title,
        start: event.start,
        end: event.end,
        allDay: event.allDay,
        placeName: event.place?.name || event.location,
        placeId: event.place?.id,
        source: event.local ? "wayline" : event.google ? "google-calendar" : "calendar-file",
        local: !!event.local,
        stale: !!event.google?.stale,
      }));
    const eventIds = new Set(events.map(event => event.id));
    const scheduledPlaces = workspaceEvents.flatMap(event => event.place && eventIds.has(event.id) ? [event.place] : []);
    const physicalPlaces = [...new Map([...scheduledPlaces, ...userPlaces.filter(place => place.city === city.name)].map(place => [place.id,place])).values()]
      .filter(place => !place.tags?.includes("日程助手"));
    const bookings = (personalOpen
      ? collectTripBookings(workspaceEvents.filter(e=>!e.google?.deletedAt && !e.google?.stale),
        mailbox?.singleSample || mailbox?.needsReconnect ? [] : mailbox?.orders ?? [],
        mailbox?.singleSample || mailbox?.needsReconnect ? [] : mailbox?.bookings ?? [], bookingCities,
        mailbox?.singleSample || mailbox?.needsReconnect ? [] : mailbox?.changes,mailbox?.lastSync)
        .filter(order=>days.has(localDateKey(order.start)))
      : [...(selectedPlan?.legs ?? []), ...(selectedPlan?.nights ?? [])].flatMap(entry => entry.orders))
      .map(order => ({
        id: order.id,
        kind: order.kind,
        title: [order.number, order.from?.name, order.to?.name].filter(Boolean).join(" · ") ||
          (order.kind === "stay" ? "住宿" : order.kind === "flight" ? "航班" : "铁路"),
        from: order.from?.name,
        to: order.to?.name,
        start: order.start,
        end: order.end,
        state: order.state ?? "confirmed",
        source: order.source,
      }));
    return buildCopilotContext({
      owner: activeUser.id,
      activeCity: city.name,
      events,
      places: physicalPlaces,
      actions: todayActions.map(action => ({
        id: action.id,
        type: action.type,
        severity: action.severity,
        status: action.status ?? "open",
        title: action.title,
        problem: action.problem,
        eventIds: action.eventIds,
        nextStep: { kind: action.nextStep.kind, label: action.nextStep.label },
      })),
      routePairs: [...new Map([...pairs,...tripPairs].map(pair => [pair.id,pair])).values()].map(pair => ({
        fromEventId:pair.from.event.id, toEventId:pair.to.event.id, departure:pairDeparture(pair),
        transitDeparture:legQueryTimes(pair,"transit").departure,
        taxiDeparture:legQueryTimes(pair,"driving",roadAccessMinutes.driving).roadDeparture,
        selfDriveDeparture:legQueryTimes(pair,"selfDrive").roadDeparture,
      })),
      commutes: [
        ...(activeOverlay === "business-trips" && tripCommuteAssessment &&
          tripCommuteAssessment.owner === activeUser.id && tripCommuteAssessment.tripId === selectedModel?.id &&
          tripPairs.some(pair => pair.from.event.id === tripCommuteAssessment.commute.fromEventId &&
            pair.to.event.id === tripCommuteAssessment.commute.toEventId) ? [tripCommuteAssessment.commute] : []),
        ...todaySegments.map(({pair,plan,result}) => copilotCommute(pair,plan,result)),
      ],
      bookings,
      trips: businessTrips.map(trip => ({
        id: trip.id,
        title: trip.cities.join(" → ") || "商务出行",
        cities: trip.cities,
        startDate: trip.days[0]?.date ?? "",
        endDate: trip.days.at(-1)?.date ?? "",
        eventCount: trip.days.reduce((count, day) => count + day.events.length, 0),
      })),
    });
  }, [activeUser.id, businessTrips, city.name, clockNow, roadAccessMinutes, demoActive, demoNow, effectiveTodayKey, displayedDay,
    personalOpen, mailbox, bookingCities, activeOverlay, selectedPlan, todayActions, todaySegments, userPlaces, workspaceEvents, pairs, selectedModel, tripCommuteAssessment]);
  useEffect(() => {
    if (demoActive || !providersReady) { setCopilotStatus(OFFLINE_AI_STATUS); return; }
    let live = true;
    void fetchAiStatus(activeUser.id).then(status => {
      if (live) setCopilotStatus(status);
    });
    return () => { live = false; };
  }, [activeUser.id, demoActive, providersReady]);
  const bookingPoints = useMemo(() => [...(selectedPlan?.legs ?? []), ...(selectedPlan?.nights ?? [])]
        .flatMap(entry => entry.orders.filter(order => (!order.state || order.state === "confirmed") &&
      (order.source === "Gmail" ? freshness.mailboxCurrent : order.provenance?.some(item => item.source !== "google-calendar" && item.source !== "gmail") ||
        freshness.calendarCurrent || (freshness.mailboxCurrent && order.provenance?.some(item=>item.source==="gmail"))))
      .flatMap(order => order.from ? [order.from, order.to] : [order.to])), [selectedPlan,freshness.calendarCurrent,freshness.mailboxCurrent]);
  const bookingLocations = useBookingPlaces(activeOverlay === "business-trips" ? bookingPoints : [], activeUser.id);
  const transfers = useMemo(() => selectedModel ? tripTransfers(selectedModel,bookingLocations) : [],[selectedModel,bookingLocations]);
  const [transferState,setTransferState] = useState<{owner:string;routes:Record<string,LegResult>}>();
  const tripRisks = useMemo(() => selectedModel ? assessTrip(selectedModel,freshness,transfers,
    transferState?.owner===activeUser.id?transferState.routes:{}) : [],
    [selectedModel,freshness,transfers,transferState,activeUser.id]);
  const tripActions = useMemo(() => buildTripActions({ risks: tripRisks, events: workspaceEvents, now: clockNow }),
    [tripRisks, workspaceEvents, clockNow]);
  const storeTransfer = (key:string,route:LegResult|null) => {
    setTransferState(previous => {
      const routes = previous?.owner===activeUser.id ? {...previous.routes} : {};
      delete routes[key];
      if (route) routes[key]=route;
      return {owner:activeUser.id,routes:Object.fromEntries(Object.entries(routes).slice(-32))};
    });
  };
  const businessRevision = selectedBusinessTrip ? JSON.stringify(selectedBusinessTrip.days.map(day =>
    day.events.map(event => [event.id,event.start,event.end,event.place?.lat,event.place?.lng]))) : "";
  const stayRevision = JSON.stringify([businessRevision, selectedPlan?.nights, bookingLocations]);
  const [stayArea, setStayArea] = useState<{ revision: string; place: Place } | null>(null);
  const activeStayArea = activeOverlay === "business-trips" && stayArea?.revision === stayRevision ? stayArea?.place : undefined;
  const [businessOverviewCommand, setBusinessOverviewCommand] = useState(0);
  const [businessRoad, setBusinessRoad] = useState<{ revision:string; route:MapRoute } | null>(null);
  const activeBusinessRoad = businessRoad?.revision === businessRevision ? businessRoad.route : null;
  const businessPlaces = useMemo(() => tripPlaces(selectedBusinessTrip), [selectedBusinessTrip]);
  const bookingMapPlaces = useMemo(() => bookingPoints.flatMap(point => point.place ?? bookingLocations[bookingPlaceKey(point)] ?? []),
    [bookingPoints, bookingLocations]);
  // Home-city transfers are outside the inferred business trip. Restore only
  // the matching demo train endpoints for map presentation, never regroup events.
  const demoTransfers = useMemo(() => {
    if (!demoActive || !placeLayers.booked || !selectedBusinessTrip) return [];
    const numbers = new Set(selectedPlan?.legs.flatMap(leg => leg.orders
      .filter(o => !o.state || o.state === "confirmed").map(o => o.number)));
    return workspaceEvents.filter(event => {
      if (!selectedBusinessTrip.days.some(day => day.date === eventDay(event))) return false;
      if (event.id==="demo-checkin" || event.id==="demo-checkout") return selectedPlan?.nights.some(night=>
        night.orders.some(o=>(!o.state || o.state==="confirmed") && o.to.name===event.place?.name));
      if (["demo-campus-out","demo-sip-depart","demo-sh-arrive"].includes(event.id)) return numbers.has("G7209");
      return ["demo-sh-depart","demo-sip-arrive","demo-campus-back"].includes(event.id) && numbers.has("G7376");
    });
  }, [demoActive, placeLayers.booked, selectedBusinessTrip, selectedPlan, workspaceEvents]);
  const storyDays = useMemo(() => selectedBusinessTrip?.days.map(day => ({
    ...day, events: [...day.events, ...demoTransfers.filter(event=> eventDay(event) === day.date &&
      !day.events.some(other=>other.id === event.id))].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)),
  })),[selectedBusinessTrip,demoTransfers]);
  const transferPins = useMemo(()=>demoTransfers.flatMap(e=>e.place ?? []),[demoTransfers]);
  const businessMapPlaces = useMemo(() => {
    const pins=[...businessPlaces, ...bookingMapPlaces, ...transferPins].filter((place, index, all) => all.findIndex(other => samePlace(place, other)) === index);
    const stops=storyDays?.flatMap(day=>day.events.flatMap(event=>event.place??[]))??[];
    const rank=(pin:Place)=>{
      const index=stops.findIndex(stop=>samePlace(pin,stop));
      return index<0 ? Infinity : index;
    };
    return pins.sort((a,b)=>rank(a)-rank(b));
  }, [businessPlaces, bookingMapPlaces, transferPins,storyDays]);
  const tripVisiblePlaces = useMemo(() => {
    if (!selectedBusinessTrip) return [];
    const withinTrip = (place: Place) => selectedBusinessTrip.cities.some(city => cityKey(city) === cityKey(place.city));
    const pins = [
      ...(calendarLayer ? businessPlaces : []),
      ...(placeLayers.booked ? bookingMapPlaces : []), ...transferPins,
      ...(placeLayers.saved ? savedLocations.filter(withinTrip) : []),
      ...(placeLayers.visited ? visitedResourcePlaces.filter(withinTrip) : []),
    ];
    return pins.filter((place, index) => pins.findIndex(other => samePlace(place, other)) === index);
  }, [selectedBusinessTrip, calendarLayer, businessPlaces, placeLayers, bookingMapPlaces, transferPins, savedLocations, visitedResourcePlaces]);
  const showingBusinessTrip = activeOverlay === "business-trips" && !!selectedBusinessTrip;
  const businessHome = effectiveBusinessSettings.home;
  const businessBoundaries = businessSettings.boundaries;
  const pastTrips = useMemo(() => {
    if (!businessHome) return [];
    // Source-deleted records leave the active workspace but stay readable in History.
    return groupBusinessTrips(mergeWorkspaceEvents(calendarEvents, userPlaces, { includeDeleted: true }),
      { home: businessHome, boundaries: businessBoundaries }, "0000-01-01", { includePast: true })
      .filter(trip => trip.days.at(-1)!.date < effectiveTodayKey)
      .sort((a, b) => b.days[0].date.localeCompare(a.days[0].date));
  }, [calendarEvents, userPlaces, businessHome, businessBoundaries, effectiveTodayKey]);
  const historyBookings = useMemo(() => collectTripBookings(
    mergeWorkspaceEvents(calendarEvents, userPlaces, { includeDeleted: true }),
    mailbox?.singleSample ? [] : mailbox?.orders ?? [], mailbox?.singleSample ? [] : mailbox?.bookings ?? [],
    bookingCities, mailbox?.singleSample ? [] : mailbox?.changes, mailbox?.lastSync),
  [calendarEvents, userPlaces, mailbox, bookingCities]);
  const {historyPlans, historyCandidates} = useMemo(() => {
    const historyCandidates = new Map<string,string[]>();
    const historyPlans = assignTripBookings(pastTrips, businessHome, historyBookings, businessSettings.bookingTrips, historyCandidates);
    return {historyPlans, historyCandidates};
  }, [pastTrips, businessHome, historyBookings, businessSettings.bookingTrips]);
  const assignBooking = (orderId:string, tripId:string) => saveBusinessSettings({
    ...businessSettings, bookingTrips:{...businessSettings.bookingTrips, [orderId]:tripId},
  });
  const unassignedOrders = useMemo(() => {
    const assigned = new Set([...historyPlans.values(), ...bookingPlan.values()].flatMap(plan =>
      [...plan.legs, ...plan.nights].flatMap(part => part.orders.map(order => order.id))));
    return historyBookings.filter(order => !assigned.has(order.id))
      .sort((a, b) => b.start.localeCompare(a.start));
  }, [historyPlans, bookingPlan, historyBookings]);
  const selectedHistoryTrip = historySelection?.owner === activeUser.id
    ? pastTrips.find(trip => trip.id === historySelection.id) : undefined;
  const historyTimeline = selectedHistoryTrip
    ? tripTimeline(selectedHistoryTrip, historyPlans.get(selectedHistoryTrip.id) ?? { legs: [], nights: [] })
    : undefined;
  const showingHistoryTrip = activeOverlay === "history" && !!selectedHistoryTrip;
  const historyPlaces = useMemo(() => tripPlaces(selectedHistoryTrip), [selectedHistoryTrip]);
  const historyMapPlaces = useMemo(() => showingHistoryTrip ? historyPlaces : pastTrips.flatMap(tripPlaces), [showingHistoryTrip, historyPlaces, pastTrips]);
  const historyMapIndices = useMemo(() => Object.fromEntries(historyPlaces.flatMap((place, index) =>
    (place.calendarEventIds ?? []).map(id => [id, index + 1]))), [historyPlaces]);
  const [historyOverviewCommand, setHistoryOverviewCommand] = useState(0);
  const selectBusinessPlace = (place: Place, keepArea = false) => {
    if (!keepArea) setStayArea(null);
    setLocationFocus(0);
    setSelectedPlace(place);
    setFocusNonce(value => value + 1);
  };

  const calendarOnMap = useMemo(
    () => (calendarLayer ? calendarMapPlaces(workspaceEvents, { now: todayDate }) : []),
    [workspaceEvents, calendarLayer, todayDate],
  );
  const mapPlaces = useMemo(() => {
    const places = [
      ...todayPlaces,
      ...visibleSystemPlaces,
      ...(placeLayers.saved ? visibleUserPlaces : []),
      ...(placeLayers.visited ? getCitiesGuidePlaces(visitedResourcePlaces, selectedCities) : []),
      ...calendarOnMap,
    ].filter(
      (place, index, items) =>
        items.findIndex((item) => samePlace(item, place)) === index,
    );
    if (selectedPlace && !places.some((place) => place.id === selectedPlace.id))
      return [selectedPlace, ...places];
    return places;
  }, [
    selectedPlace,
    visibleSystemPlaces,
    visibleUserPlaces,
    calendarOnMap,
    todayPlaces,
    placeLayers,
    selectedCities,
    visitedResourcePlaces,
  ]);

  useEffect(() => {
    if (!selectedPlace || !needsOfficialAddress(selectedPlace.address)) return;
    let cancelled = false;
    const referenceCity =
      allCities.find((item) => item.name === selectedPlace.city) ?? city;
    const officialAddress = officialAddressByName[selectedPlace.name];
    Promise.resolve(officialAddress ?? null)
      .then(
        (address) =>
          address ??
          reverseGeocodeAddress(selectedPlace.lat, selectedPlace.lng),
      )
      .then(async (address) => {
        if (cancelled) return;
        if (address && !needsOfficialAddress(address)) {
          setSelectedPlace((current) =>
            current && samePlace(current, selectedPlace)
              ? {
                  ...current,
                  address,
                  openingHours: normalizeOpeningHours(current),
                }
              : current,
          );
          return;
        }
        const candidates = await searchPlaceCandidates(
          selectedPlace.name,
          referenceCity,
          { aiFallback: false, reference: userLocation },
        );
        if (cancelled) return;
        const exact =
          candidates.find(
            (candidate) =>
              samePlace(candidate, selectedPlace) ||
              candidate.name.includes(selectedPlace.name) ||
              selectedPlace.name.includes(candidate.name),
          ) ?? candidates[0];
        if (
          !exact ||
          needsOfficialAddress(exact.address) ||
          /行政区|城市候选|候选/.test(exact.address)
        )
          return;
        setSelectedPlace((current) =>
          current && samePlace(current, selectedPlace)
            ? {
                ...current,
                address: exact.address,
                distanceText: exact.distanceText || current.distanceText,
                openingHours: normalizeOpeningHours(current),
              }
            : current,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [allCities, city, selectedPlace, userLocation]);

  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      cancelPendingWorkflow();
      if (settingsOpen) {
        if (settingsRef.current?.contains(document.activeElement)) closeMapSettings();
        else setSettingsOpen(false);
      }
      else if (searchView) {
        // 搜索是叠加层：先关详情，再关搜索，最后才回到上一级工作区。
        if (searchResult) setSearchResult(null);
        else closeSearchView();
      }
      else if (activeOverlay === "account") closeAuxiliary();
      else if (activeOverlay === "schedule") setActiveOverlay(scheduleOrigin);
      else if (activeOverlay === "business-trips") {
        if (businessSelection) { setBusinessSelection(null); setSelectedPlace(null); }
        else setActiveOverlay(null);
      }
      else if (activeOverlay === "history") {
        if (historySelection) { setHistorySelection(null); setSelectedPlace(null); }
        else setActiveOverlay(null);
      }
      else if (activeOverlay) setActiveOverlay(null);
      else {
        if (!selectedPlace && !detailOrigin) setSearchView(false);
        setSelectedPlace(null);
        if (detailOrigin) setActiveOverlay(detailOrigin);
        setDetailOrigin(null);
      }
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [activeOverlay, settingsOpen, detailOrigin, scheduleOrigin, businessSelection, historySelection, searchView, searchResult, closeSearchView,
    cancelPendingWorkflow, closeAuxiliary, closeMapSettings, setActiveOverlay, settingsRef, selectedPlace]);

  const togglePlaceSelection = (place: Place) => {
    if (selectedPlace?.id === place.id && !activeOverlay) return;
    presentWorkspace(() => {
      setWorkspaceCollapsed(false);
      setLocationFocus(0);
      auxiliaryOrigin.current = [];
      setDetailOrigin(activeOverlay === "schedule" ? activeOverlay : null);
      setActiveOverlay(null);
      setFocusNonce((value) => value + 1);
      setSelectedPlace(place);
    });
  };

  const selectWorkspaceMapPlace = (place: Place) => {
    const stop = showTodayOnMap && todayStops.find(item => place.calendarEventIds?.includes(item.event.id));
    if (!stop) {
      togglePlaceSelection(place);
      return;
    }
    setWorkspaceCollapsed(false);
    setSidebarOpen(true);
    setSelectedPlace(null);
    setDetailOrigin(null);
    rememberLegFocus(null);setCompareLeg(null);
    revealTodayEvent(stop.event.id);
  };

  const revealTodayEvent = (id:string) => {
    setTodayPin({ owner: activeUser.id, event: id });
    window.dispatchEvent(new Event("wayline:reveal-today"));
    requestAnimationFrame(() => {
      const row = workspaceRef.current?.querySelector(`[data-calendar-stop="${CSS.escape(id)}"]`);
      const earlier = row?.closest("details");
      if (earlier) earlier.open = true;
      row?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  useEffect(() => {
    if (!demoActive) saveActiveUser(activeUser);
    setEditPlace(null);
    setScheduleEdit(null);
    skipNextPersist.current = true;
    setUserPlaces(loadUserPlaces(activeUser));
    setCalendarState({owner:activeUser.id, events:readCalendarEntries(activeUser.id)});
    setPlaceAliases(readPlaceAliases(activeUser.id));
    setCalendarLayer(readCalendarLayer(activeUser.id));
    setPlaceLayers({ saved: true, visited: false, booked: true });
    setSelectedPlace(null);
    setActiveFilter(defaultFilter);
  }, [activeUser, demoActive]);

  useEffect(() => {
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    if (demoActive && !isPublicPreview) return;
    setStorageHealthy(saveUserPlaces(activeUser, userPlaces));
  }, [activeUser, userPlaces, demoActive]);

  const changeCity = (nextCity: CityName) => {
    setManualScopeDay(dayScope);
    explicitLocation.current = false;
    manualCityAt.current = Date.now();
    setLocationFocus(0);
    setActiveCity(nextCity);
    setCityScope("current");
    setSelectedPlace(null);
    setFocusNonce((value) => value + 1);
  };

  const toggleLayers = (targetLayers: SystemLayer[]) => {
    setActiveLayers((layers) => {
      const enabled = targetLayers.every((layer) => layers.includes(layer));
      if (enabled)
        return layers.filter((layer) => !targetLayers.includes(layer));
      return Array.from(new Set([...layers, ...targetLayers]));
    });
  };

  const savePlace = (place: Place) => {
    const normalizedPlace = normalizePlace(place);
    if (
      userPlaces.some(
        (item) =>
          samePlace(item, normalizedPlace),
      )
    ) {
      return;
    }

    const saved: Place = {
      ...normalizedPlace,
      id: `saved-${place.id}-${Date.now()}`,
      type: "user",
      source: "saved",
      status: normalizedPlace.status === "visited" ? "visited" : "saved",
      isSaved: true,
      guideCategories: place.guideCategories?.length
        ? place.guideCategories
        : [place.category],
    };
    setUserPlaces((places) => [saved, ...places]);
    if (searchView) setSearchResult(saved);
    else setSelectedPlace(saved);
    addToast(`已添加「${saved.name}」到地点库`, "success");
  };


  function normalizePlace(place: Place): Place {
    const inferredCity = inferCityFromPlace(place, allCities.map(item => item.name), activeCity);
    return inferredCity === place.city ? place : {...place, city:inferredCity};
  }

  const createPlace = (place: Place) => {
    const normalized = normalizePlace(place);
    addMissingCitiesFromPlaces([normalized]);
    setUserPlaces((places) => [normalized, ...places]);
  };

  const createSchedulePlace = (place: Place) => {
    const normalized = normalizePlace(place);
    addMissingCitiesFromPlaces([normalized]);
    setUserPlaces((places) => [normalized, ...places]);
    setActiveCity(normalized.city);
    setSelectedPlace(normalized);
    setActiveFilter(defaultFilter);
    setFocusNonce((value) => value + 1);
    addToast(`已添加日程「${normalized.name}」`, "success");
  };

  const createSchedulePlaces = (places: Place[]) => {
    const normalized = places.map(normalizePlace);
    if (!normalized.length) return;
    addMissingCitiesFromPlaces(normalized);
    setUserPlaces((current) => {
      const existing = new Set(current.map((place) => place.id));
      return [
        ...normalized.filter((place) => !existing.has(place.id)),
        ...current,
      ];
    });
    setActiveCity(normalized[0].city);
    setSelectedPlace(normalized[0]);
    setActiveFilter(defaultFilter);
    setFocusNonce((value) => value + 1);
    addToast(`已添加 ${normalized.length} 条安排`, "success");
  };

  const updatePlace = (place: Place, reveal = false) => {
    setUserPlaces((places) =>
      places.map((item) => (item.id === place.id ? place : item)),
    );
    setRoutePlaces((items) =>
      items.map((item) => (samePlace(item, place) ? place : item)),
    );
    setSelectedPlace((current) =>
      current && samePlace(current, place) ? place : reveal ? place : current,
    );
  };

  /**
   * Applies a confirmed copilot proposal to local state only.
   * The server has already checked owner, one-time use and version; this final
   * guard prevents a stale preview from touching a changed workspace.
   */
  const applyCopilotProposal = async (proposal: AiProposal): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (demoActive) return { ok: false, error: "演示工作区不会写入真实数据" };
    if (appliedProposals.current.has(proposal.proposalId)) return { ok: true };
    if (proposal.baseVersion !== copilotContext.revision)
      return { ok: false, error: "来源已更新，请重新生成预览" };
    const change = proposal.payload;
    if (change.operation === "create") {
      const place = userPlaces.find(item => item.id === change.placeId) ?? todayPlaces.find(item => item.id === change.placeId);
      if (!place || !change.date) return { ok: false, error: "地点或日期已不存在，请重新预览" };
      const time = change.startTime ?? "";
      const schedulePlace: Place = {
        ...place,
        id: `schedule-${Date.now()}-${place.id}`,
        type: "user",
        source: "manual",
        category: "custom",
        guideCategories: ["custom"],
        tags: ["日程助手", "待办事项", "智能录入", ...(time ? (change.endTime ? [] : ["结束时间待确认"]) : ["时间待确认"])],
        reason: `智能录入 · ${change.date}${time ? ` ${time}` : ""} · ${change.title || `前往${place.name}`}`,
        description: `关联地点：${place.name}`,
        status: "want_to_go",
        isSaved: true,
        schedule: {
          startTime: time,
          endTime: change.endTime ?? "",
          ...(change.endDate ? { endDate: change.endDate } : {}),
          timezone: "Asia/Shanghai",
        },
        distanceText: `${change.date}${time ? ` ${time}` : ""}`,
      };
      createSchedulePlaces([schedulePlace]);
    } else {
      const targetEvent = workspaceEvents.find(event => event.id === change.targetId);
      const sourceId = targetEvent?.local?.sourcePlaceId;
      const existing = sourceId ? userPlaces.find(item => item.id === sourceId) : undefined;
      if (!existing) return { ok: false, error: "只能修改 Wayline 本地安排，请重新选择" };
      const date = change.date || existing.distanceText.split(" ")[0];
      const time = change.startTime ?? existing.schedule?.startTime ?? "";
      const endTime = change.endTime ?? existing.schedule?.endTime ?? "";
      const crossesMidnight = !!time && !!endTime && endTime <= time;
      const endDate = crossesMidnight ? (change.endDate || addDays(date, 1)) : "";
      updatePlace({
        ...existing,
        name: change.title || existing.name,
        schedule: {
          startTime: time,
          endTime,
          ...(endDate ? { endDate } : {}),
          timezone: "Asia/Shanghai",
        },
        distanceText: `${date}${time ? ` ${time}` : ""}`,
        reason: `智能录入 · ${date}${time ? ` ${time}` : ""} · ${change.reason || change.title || "日程调整"}`,
      });
    }
    appliedProposals.current.add(proposal.proposalId);
    return { ok: true };
  };

  

  const deletePlace = (placeId: string) => {
    const target = userPlaces.find((place) => place.id === placeId);
    // Ordinary deletion is recoverable for 30 days and stays out of active views.
    if (target) { try { moveToTrash(activeUser.id, target); } catch { addToast("未能保存最近删除记录，请重试", "error"); return; } }
    setUserPlaces((places) => places.filter((place) => place.id !== placeId));
    setSelectedPlace((place) => (place?.id === placeId ? null : place));
    if (target)
      addToast(
        isSchedule(target)
          ? `已删除日程「${target.name}」，${TRASH_DAYS} 天内可恢复`
          : `已从地点库移除「${target.name}」，${TRASH_DAYS} 天内可恢复`,
        "info",
        {
          label: "撤销",
          onClick: () => {
            const restored = restoreFromTrash(activeUser.id, target.id);
            if (restored) setUserPlaces((items) => items.some((p) => samePlace(p, restored)) ? items : [restored, ...items]);
          },
        },
      );
  };

  const addMissingCitiesFromPlaces = (places: Place[]) => {
    const known = new Set([
      ...allCities.map((item) => item.name),
      ...customCities.map((item) => item.name),
    ]);
    const missing = places.filter((place) => !known.has(place.city));
    if (!missing.length) return;
    const nextCities = missing.map((place) => ({
      name: place.city,
      lat: place.lat,
      lng: place.lng,
      zoom: 12,
    }));
    setCustomCities((items) => [
      ...items,
      ...nextCities.filter(
        (city) => !items.some((item) => item.name === city.name),
      ),
    ]);
  };

  const showPlaces = () => {
    setSearchView(false);
    setWorkspaceCollapsed(false);
    setLocationFocus(0);
    if (cityScope === "selected" && selectedCityNames?.length) selectCities(selectedCityNames);
    auxiliaryOrigin.current = [];
    setActiveOverlay(null);
    setSelectedPlace(null);
    setDetailOrigin(null);
    setSettingsOpen(false);
    setSidebarOpen(true);
  };
  const returnFromWorkflow = (destination: "footprints" | "business-trips" | "history") => presentWorkspace(() => {
    if (destination === "business-trips") setBusinessSelection(null);
    if (destination === "history") setHistorySelection(null);
    showPlaces();
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-library-destination="${destination}"]`)?.focus({ preventScroll: true });
    });
  }, "back");
  const showTrip = () => {
    setSearchView(false);
    setWorkspaceCollapsed(false);
    setLocationFocus(0);
    auxiliaryOrigin.current = [];
    setActiveOverlay("business-trips");
    setSelectedPlace(null);
    setDetailOrigin(null);
    setSettingsOpen(false);
    setSidebarOpen(true);
  };
  const showHistory = () => {
    setSearchView(false);
    setWorkspaceCollapsed(false);
    setLocationFocus(0);
    auxiliaryOrigin.current = [];
    setActiveOverlay("history");
    setSelectedPlace(null);
    setDetailOrigin(null);
    setSettingsOpen(false);
    setSidebarOpen(true);
  };
  const returnToAccount = () => {
    auxiliaryOrigin.current = [];
    setShowLocalSpace(false);
    setActiveOverlay(null);
    addToast("已返回账号空间，可以查看账号的日程和订单。", "info");
  };
  const enterDemoWorkspace = (fresh = false) => {
    if (fresh) resetDemo(); else enterDemo();
    if (fresh && isPublicPreview) { window.location.reload(); return; }
    setDemoNow(DEMO_NOW);
    setDemoCongestion(false);
    setDemoActive(true);
    setShowLocalSpace(false);
    setBusinessSelection(null);
    setSelectedPlace(null);
    setDetailOrigin(null);
    setScheduleOrigin(null);
    setSettingsOpen(false);
    setActiveOverlay(null);
    setActiveCity(DEMO_HOME);
    setCityScope("current");
    setLocationFocus(0);
    setSidebarOpen(true);
  };
  const leaveDemoWorkspace = () => {
    if (isPublicPreview) return;
    exitDemo();
    if (isShowcase) { window.location.assign("/"); return; }
    setDemoActive(false);
    setBusinessSelection(null);
    setSelectedPlace(null);
    setDetailOrigin(null);
    setScheduleOrigin(null);
    setSettingsOpen(false);
    setActiveOverlay(null);
  };
  const runAction = (action: TripAction) => {
    const kind = action.nextStep.kind;
    if (kind === "confirm-place" && !activeOverlay) {
      const event = dayEvents.find(item => !item.place && action.eventIds.includes(item.id));
      if (event) {
        setEditingLocation({owner:activeUser.id,eventId:event.id});
        requestAnimationFrame(() => document.querySelector(".calendar-place-editor input")?.scrollIntoView({block:"nearest"}));
        return;
      }
    }
    if (kind === "review-calendar" || kind === "confirm-place") {
      openWorkflow("schedule", () => {
        setScheduleOrigin(activeOverlay === "business-trips" ? "business-trips" : null);
        setActiveOverlay("schedule");
      }, "forward");
      return;
    }
    if (kind === "review-route") {
      setRetryTodayRoutes(count => count + 1);
      if (action.segmentId) rememberLegFocus(action.segmentId);
      return;
    }
    const trip = [...model.tripModels.values()].find(candidate => candidate.days
      .some(day => day.events.some(event => action.eventIds.includes(event.id))));
    if (trip) {
      setBusinessSelection({ owner: activeUser.id, id: trip.id });
      const ticket=action.bookingId;
      if(ticket) {
        setResumedCommute(undefined);
        setBusinessRoad(null);
        setTripDate("");
        setBusinessOverviewCommand(command=>command+1);
        requestAnimationFrame(()=>revealBooking(workspaceRef.current?.querySelector(".business-trips-panel")??null,ticket));
      }
    }
    if (activeOverlay !== "business-trips") presentWorkspace(showTrip, "forward");
  };
  const footprintActive =
    activeOverlay === "footprints" ||
    (activeOverlay === "account" && auxiliaryOrigin.current.some((o) => o.overlay === "footprints"));
  const footprintTrack = footprints.snapshot.tracks.find(
    (t) =>
      !t.deletedAt &&
      t.id === (footprintSelection.id ?? footprints.snapshot.activeId),
  );
  const footprintVisit = footprintSelection.id?.startsWith("visit:")
    ? footprints.snapshot.visits.find(
        (v) => !v.deletedAt && "visit:" + v.id === footprintSelection.id,
      )
    : undefined;
  const footprintPoints = useMemo(
    () =>
      footprintVisit
        ? (() => {
            const [lng, lat] = gcjToWgs(footprintVisit.lng, footprintVisit.lat);
            return [
              {
                lng,
                lat,
                time: footprintVisit.createdAt,
                accuracy: 0,
                segment: 0,
              },
            ];
          })()
        : (footprintTrack?.points.filter(
            (p) =>
              !footprintSelection.date ||
              localDate(p.time) === footprintSelection.date,
          ) ?? footprints.snapshot.visits.filter(v => !v.deletedAt && (!footprintSelection.date || v.date === footprintSelection.date)).map((v, index) => {
            const [lng,lat] = gcjToWgs(v.lng,v.lat);
            return {lng,lat,time:v.createdAt,accuracy:0,segment:index};
          })),
    [footprintVisit, footprintTrack, footprintSelection.date, footprints.snapshot.visits],
  );
  const requestCurrentLocation = () => {
    explicitLocation.current = true;
    currentLocation.request("manual");
  };
  useEffect(() => {
    if (
      (currentLocation.status !== "success" &&
        currentLocation.status !== "error") ||
      appliedLocation.current === `${currentLocation.requestId}:${currentLocation.status}:${currentLocation.city?.name ?? ""}`
    )
      return;
    appliedLocation.current = `${currentLocation.requestId}:${currentLocation.status}:${currentLocation.city?.name ?? ""}`;
    if (currentLocation.status === "error") {
      explicitLocation.current = false;
      return;
    }
    const previousIntent = locationIntent.current;
    const firstFix = previousIntent?.id !== currentLocation.requestId;
    const shouldFocus = firstFix
      ? shouldApplyLocation(explicitLocation.current, activeOverlay, selectedPlace, manualCityAt.current, currentLocation.startedAt)
      : !!previousIntent?.apply && previousIntent.manualAt === manualCityAt.current && previousIntent.overlay === activeOverlay && !selectedPlace;
    if (firstFix) locationIntent.current = {
      id: currentLocation.requestId, apply: shouldFocus,
      manualAt: manualCityAt.current, overlay: activeOverlay,
    };
    explicitLocation.current = false;
    const position = currentLocation.position;
    if (!position) return;
    if (shouldFocus) {
      if (currentLocation.city) {
        const name = currentLocation.city.name;
        if (!allCities.some((c) => c.name === name)) {
          const [lng, lat] = wgsToGcj(position.lng, position.lat);
          setDetectedCity({ name, lng, lat, zoom: 12 });
        }
        setActiveCity(name);
        setCityScope("current");
      }
      setSelectedPlace(null);
      setDetailOrigin(null);
      setLocationFocus((n) => n + 1);
    }
  }, [
    currentLocation.status,
    currentLocation.requestId,
    currentLocation.position,
    currentLocation.city,
    currentLocation.startedAt,
    setActiveCity,
    setCityScope,
    activeOverlay,
    selectedPlace,
    allCities,
  ]);

  const demoBannerNode = demoActive && !isPublicPreview ? (
    <div className="demo-banner" role="status">
      <span><strong>演示</strong> 示例行程 · 时间仅供参考</span>
      <div className="demo-banner-actions">
        <button type="button" onClick={() => enterDemoWorkspace(true)}>重置演示</button>
        {!localExample && <button type="button" onClick={leaveDemoWorkspace}>退出演示</button>}
      </div>
    </div>
  ) : null;

  const calendarHintNode = !footprintActive && (!unifiedWorkspace || !todayVisible) ? (
    <CalendarPlaceHint
      pending={pendingCalendarPlaces}
      onConfirm={(id, place) => fixCalendarPlace(events => confirmPlace(events, placeAliases, id, place))}
      onAccept={id => fixCalendarPlace(events => ({ events: acceptSuggestion(events, id) }))}
      onReject={id => fixCalendarPlace(events => ({ events: rejectSuggestion(events, id) }))}
      onIgnore={id => fixCalendarPlace(events => ({ events: ignorePlace(events, id) }))}
      onSearch={text => searchPlaceCandidates(text, calendarSearchCity(text, city), {quick:true, aiFallback:false})}
    />
  ) : null;

  const consumeScheduleEntry = useCallback(() => setScheduleEntry("agenda"), []);
  const openScheduleAt = (entry: ScheduleView) => openWorkflow("schedule", () => {
    setCopilotOpen(false);
    setScheduleEntry(entry);
    setScheduleEdit(null);
    if (activeOverlay !== "schedule") setScheduleOrigin(activeOverlay === "business-trips" || activeOverlay === "history" || activeOverlay === "account" ? activeOverlay : null);
    setSearchView(false);
    setWorkspaceCollapsed(false);
    setActiveOverlay("schedule");
  }, "forward");
  const changeTodayDate = (key: string) => {
    setPickedDay(key === effectiveTodayKey ? undefined : key);
    setTodayPin(null);
    setSelectedPlace(null);
    setCompareLeg(null);
    rememberLegFocus(null);
  };
  const [editingLocation, setEditingLocation] = useState<{owner:string; eventId:string} | null>(null);
  const dayEvents = workspaceEvents.filter(event => (demoActive ? eventDay(event) : localDateKey(event.start)) === displayedDay);
  const continuingEvents = workspaceEvents.filter(event => continuesOnDay(event, displayedDay))
    .sort((a, b) => Date.parse(a.end) - Date.parse(b.end));
  const placedIds = new Set(todayStops.map(stop => stop.event.id));
  const offMapEvents = dayEvents.filter(event => !placedIds.has(event.id));
  const eventClock = useMemo(()=>new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}),[]);
  const nowAt = demoActive ? demoNow : clockNow;
  const ordered = dayEvents.filter(event => !event.google?.deletedAt)
    .sort((a,b) => Date.parse(a.start)-Date.parse(b.start));
  const lead = ordered.find(event => !event.allDay && Date.parse(event.end) > nowAt);
  const liveLead = unifiedWorkspace && todayVisible && !activeOverlay && !workspaceCollapsed && lead;
  const renderOffMap = (event: typeof workspaceEvents[number]) => {
              const outside = outsideMainlandStop(event);
              const editable = !outside && !event.allDay && classifyLocation(event.location) !== "online" && !event.place && !event.google?.stale && !event.google?.deletedAt &&
                !["online","ignored"].includes(event.placeResolution?.status ?? "") &&
                calendarEvents.some(entry => entry.id === event.id);
              const editing = editable && editingLocation?.owner === activeUser.id && editingLocation.eventId === event.id;
              const featured = liveLead && event.id === lead.id;
              const online = classifyLocation(event.location) === "online" || event.placeResolution?.status === "online";
              return <li key={event.id} className={`workspace-off-map${featured ? " is-featured-stop" : ""}`} aria-current={featured ? "step" : undefined}>
                {featured && <span className="stop-next">{Date.parse(event.start) <= nowAt ? "进行中" : "下一项安排"}</span>}
                <time>{event.allDay ? "全天" : eventClock.format(new Date(event.start))}</time>
                {editable ? <button type="button" aria-expanded={editing} aria-label={`补全「${event.title}」地点`}
                  onClick={() => setEditingLocation(editing ? null : {owner:activeUser.id,eventId:event.id})}>
                  <strong>{event.title}</strong><small>{editing ? "收起" : "补全地点"}</small>
                </button> : <button type="button" onClick={() => openScheduleAt("agenda")}>
                  <strong>{event.title}</strong><small>{event.google?.stale ? "待同步" : outside ? "通勤仅支持中国大陆" : event.allDay ? "全天" : online ? "线上" : "查看安排"}</small>
                </button>}
                {editing && <SearchPlace event={event} onSearch={text => searchPlaceCandidates(text, calendarSearchCity(text,city), {quick:true,aiFallback:false})}
                  onConfirm={(id,place) => {
                    if (!fixCalendarPlace(events => confirmPlace(events,placeAliases,id,place))) return;
                    setEditingLocation(null);
                    setTodayPin({owner:activeUser.id,event:id});
                    setFocusNonce(value => value+1);
                  }} />}
              </li>;
  };
  const [accountView, setAccountView] = useState<"settings" | "account" | "backup" | "preferences">("settings");
  const [historyFilter,setHistoryFilter] = useState<{owner:string;city:string;month:string}>();
  const [historyMap, setHistoryMap] = useState(false);
  const mappedTrip = showingBusinessTrip ? selectedBusinessTrip : showingHistoryTrip ? selectedHistoryTrip : undefined;
  const scopePoints = showingBusinessTrip ? businessMapPlaces : historyPlaces;
  const scopeOrders = (showingBusinessTrip ? selectedModel?.timeline : historyTimeline) ?? [];
  const transitCities = scopeOrders.flatMap(row => row.kind === "booking" && (!row.booking.state || row.booking.state === "confirmed")
    ? [row.booking.from?.city,row.booking.to.city] : []);
  const scopeNames = [...new Set([...transitCities,...scopePoints.map(p => p.city), ...(mappedTrip?.cities ?? [])].filter(Boolean))];
  const roadStops = activeBusinessRoad?.endpoints;
  const tripRange = searchResult?.city || (roadStops && [...new Set(roadStops.map(p=>p.city))].join(" · ")) || selectedPlace?.city || (scopeNames.length > 1 ? scopeNames.join(" · ") : scopeNames[0]) || "全程地图";
  const chapters = useMemo(() => {
    const stops = storyDays?.flatMap(day => day.events.flatMap(event=>event.place ? [{
      id:event.id,place:event.place, title:event.title, date:day.date.slice(5).replace("-","/")+" "+eventClock.format(new Date(event.start))
    }] : [])) ?? [];
    // A chapter is an actual change of place. Meals at the same venue and
    // overnight check-out stay in the timeline without re-flying the camera.
    return stops.filter((stop,i)=>!i || !samePlace(stop.place,stops[i-1].place));
  },[storyDays,eventClock]);
  const [tripDate,setTripDate]=useState("");
  const savedSelection=useRef<Place|null>(null);
  const [takeover,takeCamera]=useState(0);
  const [previewLeg,setPreviewLeg]=useState<string|null>(null);
  const tripPairs=useMemo(()=>storyDays?.flatMap(day=>legPairs(day.events,day.date,eventDay).filter(pair=>!pair.sameSpot))??[],[storyDays]);
  const overview=useTodayLegs({owner:activeUser.id,pairs:showingBusinessTrip && !demoActive ? tripPairs.filter(p=>!p.crossCity).slice(0,10):[],
    choices:preferences,retryCount:retryTodayRoutes});
  const overviewLinks=useMemo<MapRoute[]>(()=>tripPairs.flatMap(pair=>{
    if(tripDate && eventDay(pair.from.event)!==tripDate && !previewLeg && !activeBusinessRoad)return [];
    const mode=pair.crossCity || demoActive ? pair.defaultMode : preferences[placePairKey(pair)]??pair.defaultMode;
    const recorded=overview.legs[pair.id]?.[mode];
    const initial=demoRoute(pair.from.place,pair.to.place,mode);
    const result=demoActive ? referenceModes(pair,{[mode]:initial},referenceData)[mode]:recorded;
    const line=presentRoute(pair,result??initial,mode,false,demoActive);
    if(!result || pair.crossCity){line.minutes=undefined;line.shapeState="missing";}
    return [line];
  }),[tripPairs,referenceData,overview.legs,preferences,demoActive,tripDate,previewLeg,activeBusinessRoad]);
  const tripLines=useMemo(()=>activeBusinessRoad ? [
    ...overviewLinks.filter(line=>line.id!==activeBusinessRoad.id),activeBusinessRoad
  ]:overviewLinks,[activeBusinessRoad,overviewLinks]);
  const historyLines=useMemo(()=>selectedHistoryTrip?.days.flatMap(day=>legPairs(day.events,day.date,eventDay)
    .filter(pair=>!pair.sameSpot).map(pair=>({...presentRoute(pair,demoRoute(pair.from.place,pair.to.place,pair.defaultMode),pair.defaultMode,false,false),minutes:undefined,shapeState:"missing"})))??[],[selectedHistoryTrip]);
  const dayPins=useMemo(()=>tripDate && !activeBusinessRoad && !previewLeg ? businessMapPlaces.filter(place=>overviewLinks.some(line=>line.endpoints?.some(p=>samePlace(p,place)))):businessMapPlaces,[tripDate,activeBusinessRoad,previewLeg,businessMapPlaces,overviewLinks]);
  const mainArea = useRef<MainArea>("today");
  const surface = workspaceSurface({
    overlay: activeOverlay, trip: showingBusinessTrip, historyMap: showingHistoryTrip && historyMap,
    search: false, today: todayVisible, origin: mainArea.current,
  });
  useLayoutEffect(() => { if (surface.kind !== "task") mainArea.current = surface.area; }, [surface.kind, surface.area]);
  const spatialTrip = unifiedWorkspace && surface.kind === "map" && surface.timeline === "trip";
  const spatialToday = unifiedWorkspace && surface.kind === "map" && surface.timeline === "today";
  const contentWorkspace = unifiedWorkspace && surface.kind === "library" && !(searchView && searchResult);
  const taskWorkspace = unifiedWorkspace && surface.kind === "task";
  const searchWorkspace = unifiedWorkspace && searchView && (!activeOverlay || !!searchResult);
  // 搜索面板是否打开（与所在工作区无关），以及是否原位叠加在行程/历史之上。
  const searchOpen = unifiedWorkspace && searchView;
  const searchInPlace = searchOpen && !!activeOverlay;
  // 原位搜索选中的地点要出现在当前行程/历史地图上，而不替换原有内容。
  const detailPlace = searchOpen ? searchResult : !activeOverlay ? selectedPlace : null;
  const [wideDay,setWideDay] = useState("");
  const nextCity=lead?.place?.city;
  const localOverview=spatialToday && !!nextCity && dayCities.size>1 && manualScopeDay!==dayScope &&
    wideDay!==dayScope && !selectedTodayStop && !focusedTodayLeg && todayPlaces.some(p=>p.city===nextCity);
  const automaticLeg=spatialToday && !selectedTodayStop && !selectedPlace && manualScopeDay!==dayScope && wideDay!==dayScope
    ? todayRoutes?.find(r=>r.id.split(">")[1]===lead?.id && !r.intercity && r.segments?.length)?.id : undefined;
  const activeTodayRoute=todayRoutes?.find(r=>r.id===(focusedTodayLeg??automaticLeg));
  const searchTarget = searchOpen ? searchResult : null;
  const cameraPlace = searchTarget ?? selectedPlace;
  const mapVisiblePlaces = useMemo(() => {

    const base = footprintActive ? [] : showingBusinessTrip ? tripVisiblePlaces : activeOverlay === "history" ? historyMapPlaces : mapPlaces;
    if (!searchOpen || !searchResult || base.some(place => place.id === searchResult.id)) return base;
    return [searchResult, ...base];
  }, [footprintActive, showingBusinessTrip, tripVisiblePlaces, activeOverlay, historyMapPlaces, mapPlaces, searchOpen, searchResult]);
  // 搜索当前任务时，把这一趟/当天已经在地图上的地点一并纳入候选。
  const searchContextPlaces = useMemo(() => {
    return showingBusinessTrip ? tripVisiblePlaces : activeOverlay === "history" ? historyMapPlaces : todayPlaces;
  }, [showingBusinessTrip, tripVisiblePlaces, activeOverlay, historyMapPlaces, todayPlaces]);
  const cameras = useRef<import("./components/MapView").CameraMemory>(new Map());
  const panelPositions = useRef(new Map<string,number>());
  const sheetPositions = useRef(new Map<string, SheetPosition>());
  const todaySheetKey = JSON.stringify([activeUser.id, "today", displayedDay, compactLayout]);
  const tripSheetKey = JSON.stringify([activeUser.id, "trip", selectedBusinessTrip?.id, compactLayout]);
  const rememberSheet = (key: string, position: SheetPosition) => {
    sheetPositions.current.set(key, position);
    if (sheetPositions.current.size > 100) sheetPositions.current.delete(sheetPositions.current.keys().next().value!);
  };
  const panelKey = JSON.stringify([activeUser.id,activeOverlay,mappedTrip?.id,historyMap]);
  useLayoutEffect(() => {
    if (activeOverlay !== "history" && activeOverlay !== "business-trips") return;
    const panel = document.querySelector<HTMLElement>(spatialTrip ? ".trip-panel-scroll" : activeOverlay === "history" ? ".history-panel" : ".business-trips-panel");
    if (!panel) return;
    panel.scrollTop = panelPositions.current.get(panelKey) ?? 0;
    const remember = () => panelPositions.current.set(panelKey,panel.scrollTop);
    panel.addEventListener("scroll",remember,{passive:true});
    return () => panel.removeEventListener("scroll",remember);
  },[activeOverlay,panelKey,spatialTrip,searchView]);
  const viewKey = JSON.stringify([activeOverlay, mappedTrip?.id, showingHistoryTrip && historyMap, searchView,
    searchOpen ? searchResult?.id : !activeOverlay && selectedPlace?.id, activeOverlay === "account" && accountView,copilotOpen]);
  useWorkspaceBack(activeUser.id,viewKey,{activeOverlay,businessSelection,historySelection,historyMap,accountView,
    pickedDay,todayPin,compareLeg,focusedTodayLeg,searchView,searchResult,selectedPlace,detailOrigin,scheduleOrigin,copilotOpen,area:surface.area},
    view => {
      mainArea.current = view.area; setActiveOverlay(view.activeOverlay); setBusinessSelection(view.businessSelection); setHistorySelection(view.historySelection);
      setHistoryMap(view.historyMap); setAccountView(view.accountView); setPickedDay(view.pickedDay); setTodayPin(view.todayPin);
      setCompareLeg(view.compareLeg); rememberLegFocus(view.focusedTodayLeg); setSearchView(view.searchView); setSearchResult(view.searchResult);
      setSelectedPlace(view.selectedPlace); setDetailOrigin(view.detailOrigin); setScheduleOrigin(view.scheduleOrigin); setCopilotOpen(view.copilotOpen);
    },!(passage && direction==="plus"));
  const changeHome = (home: string) => {
    if (cityKey(home) === cityKey(businessSettings.home) && (home || !effectiveBusinessSettings.home)) return;
    saveBusinessSettings({ ...businessSettings, home, boundaries: {}, inferHome: !!home });
    setBusinessSelection(null);
    setSelectedPlace(null);
  };
  const homePicker = <CityPicker activeCity={effectiveBusinessSettings.home} cities={allCities}
    onChange={chosen => changeHome(chosen.name)} onClearHome={() => changeHome("")} />;
  const openAccountPage = (view: typeof accountView) => {
    setCopilotOpen(false);
    setSearchView(false);
    setAccountView(view);
    if (activeOverlay !== "account") openOverlay();
  };
  // 搜索服务当前任务：不切换工作区、不清空行程/日期/选中对象，关闭后回到原任务。
  const openSearchView = () => {
    setSearchResult(null);
    setSearchView(true);
    setWorkspaceCollapsed(false);
    setSidebarOpen(true);
    setSettingsOpen(false);
    setCopilotOpen(false);
    setGuidesHomeRequest(value => value + 1);
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".place-search input")?.focus());
  };
  const goToArea = (area: MainArea) => {
    if (area === "trips") { setBusinessSelection(null); showTrip(); return; }
    if (area === "history") { setHistorySelection(null); showHistory(); return; }
    setActiveFilter(defaultFilter);
    setGuidesHomeRequest(value => value + 1);
    showPlaces();
  };

  if(DecisionWorkspace && passage && direction==="plus")return <Suspense fallback="正在打开路线…">
    <DecisionWorkspace settings={{preferences,buffers:bufferOverrides,access:roadAccessMinutes}} key={passage.id} pair={passage} day={passageDay}
      city={allCities.find(c=>c.name===passage.from.place.city)??city} onExit={(pair,mode,index)=>{
        chooseTodayMode(pair,mode);
        setTodayVariant({owner:activeUser.id,id:pair.id,mode,index});
        setCompareLeg(pair.id);
        rememberLegFocus(pair.id);
        leaveReview();
        requestAnimationFrame(()=>{
          const open=workspaceRef.current?.querySelector(".sidebar-scroll .leg-summary[aria-expanded=true]");
          open?.scrollIntoView({block:"center",behavior:"instant"});
        });
      }}/>
  </Suspense>;
  if(Passage && passage && (direction==="A" || direction==="B"))return <Suspense fallback="正在打开路线…">
    <Passage onExit={leaveReview} direction={direction} pair={passage} city={allCities.find(c=>c.name===passage.from.place.city)??city}/>
  </Suspense>;

  if(personalOpen && !activeOverlay && !demoActive && !copilotOpen && !searchView) {
    const signed = accountReady && activeUser.method === "google";
    return <Suspense fallback={<main role="status">正在打开个人行程…</main>}>
      <PersonalLive key={activeUser.id} owner={activeUser.id} today={effectiveTodayKey}
        resolve={(id,place)=>fixCalendarPlace(events=>({events:confirmPlace(events,{},id,place).events.map((e,i)=>e.id===id?e:events[i])}))}
        home={businessHome} preferences={()=>openAccountPage("preferences")} planned={signed?businessTrips:[]} past={signed?pastTrips:[]} initial={signed && account.status==="signed-in" ? account.account.email.charAt(0).toUpperCase() : ""}
        account={signed ? "ready" : account.status} sync={workspaceSync.state}
        entries={signed ? workspaceEvents : []} calendar={signed ? calendarStatus : null}
        calendarError={!!googleCalendar.error} mail={signed ? liveMailbox : undefined}
        context={copilotContext} cities={bookingCities} now={clockNow}
        day={pickedDay} onDay={setPickedDay} dark={mode==="business"}
        signin={()=>void account.signIn().catch(()=>addToast("暂时无法登录，请稍后重试","error"))}
        accountPage={()=>openAccountPage("account")}
        sources={()=>openScheduleAt("sources")} add={()=>openScheduleAt("compose")}
        trips={()=>goToArea("trips")} search={openSearchView} settings={()=>openAccountPage("settings")}
        history={()=>goToArea("history")}
        refresh={async()=>{
          await Promise.all([
            calendarStatus?.connected && calendarStatus.selected?.length && !calendarStatus.needsReconnect
              ? googleCalendar.action("sync") : googleCalendar.refresh(),
            refreshMailbox(),
          ]);
        }}/>
    </Suspense>;
  }
  return (
    <main
      ref={workspaceRef}
      
      data-workspace={unifiedWorkspace ? surface.kind : undefined}
      data-public-preview={isPublicPreview || undefined}
      className={`workspace theme-${personalOpen?(sessionStorage.getItem("wayline.theme."+activeUser.id)==="night"?"business":"young"):mode} ${personalOpen?"atlas-aux":""} ${unifiedWorkspace ? "unified-workspace workspace-v2" : ""} ${contentWorkspace ? "v2-content" : taskWorkspace ? "v2-task" : "v2-map"} ${spatialTrip ? "spatial-workspace trip-detail-workspace" : ""} ${searchWorkspace ? "v2-search search-map-workspace" : ""} ${searchInPlace ? "search-in-place" : ""} ${mapCompact ? "compact-map" : ""} ${spatialToday ? "spatial-workspace today-workspace" : ""} ${copilotOpen ? "assistant-open" : ""} ${!tripActive && !footprintActive && !activeOverlay ? "map-library-mode" : ""} ${workspaceCollapsed ? "workspace-is-collapsed" : ""} ${sidebarOpen ? "sheet-expanded" : "sheet-collapsed"} ${detailPlace ? "has-detail" : ""} ${detailPlace && (searchOpen || !detailOrigin) ? "has-place-detail" : ""} ${activeOverlay ? `overlay-${activeOverlay}` : ""}`}
    >
      <button
        className="workspace-collapse-toggle"
        aria-label={workspaceCollapsed ? "展开左侧面板" : "收起左侧面板"}
        title={workspaceCollapsed ? "展开左侧面板" : "收起左侧面板"}
        aria-expanded={!workspaceCollapsed}
        onClick={() => {
          cancelPendingWorkflow();
          setSettingsOpen(false);
          setWorkspaceCollapsed((value) => !value);
        }}
      >
        {workspaceCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
      </button>
      <div className="workspace-rail-surface" aria-hidden="true" />
      <OfflineNotice />
      {demoBannerNode && !unifiedWorkspace && !compactLayout && demoBannerNode}
      {isPublicPreview && <div className="public-preview-label" role="status">12.5–12.6 行程回放 · 模拟与估算路线</div>}
      {unifiedWorkspace ? <WorkspaceHeader current={taskWorkspace ? undefined : surface.area} onArea={goToArea}
        onSearch={() => searchOpen ? closeSearchView() : openSearchView()} searching={searchOpen}
        onAdd={() => openScheduleAt("compose")} asking={copilotOpen} assistantRef={mobileAssistant}
        onAsk={() => { setCopilotSeed(null); setCopilotOpen(open => !open); }}
        loading={!!loadingWorkflow} settingsOpen={activeOverlay === "account"}
        onSettings={() => activeOverlay === "account" ? closeAuxiliary() : openAccountPage("settings")}>{demoBannerNode}</WorkspaceHeader> : <header className="workspace-header">
        <Wordmark onHome={() => goToArea("today")} />
        {!footprintActive && (
          <CityPicker
            activeCity={city.name}
            scope={tripActive ? "current" : cityScope}
            allowAll={!tripActive}
            cities={allCities}
            savedCityNames={Array.from(
              new Set(savedLocations.map((place) => place.city)),
            )}
            selection={selectedCityNames ?? [activeCity]}
            onSelectionChange={(chosen) => {
              setManualScopeDay(dayScope);
              explicitLocation.current = false;
              manualCityAt.current = Date.now();
              setLocationFocus(0);
              setSelectedPlace(null);
              setCustomCities(items => uniqueCities([...items, ...chosen.filter(c => !allCities.some(known => cityKey(known.name) === cityKey(c.name)))]));
              selectCities(chosen.map(c => c.name));
              setFocusNonce(n => n + 1);
            }}
            onChange={(chosen) => {
              if (!allCities.some((item) => item.name === chosen.name))
                setCustomCities((items) => [...items, chosen]);
              changeCity(chosen.name);
            }}
            onAll={() => {
              explicitLocation.current = false;
              manualCityAt.current = Date.now();
              setCityScope("all");
              setSelectedPlace(null);
              setLocationFocus(0);
            }}
            locating={currentLocation.status === "loading"}
            onLocate={requestCurrentLocation}
          />
        )}
        <button ref={mobileAssistant} type="button" className="mobile-assistant-entry icon-button" aria-label="问 Wayline"
          aria-expanded={copilotOpen} onClick={() => { setCopilotSeed(null); setCopilotOpen(true); }}>
          <MessageCircle size={19} aria-hidden="true" />
        </button>
      </header>}
      {!unifiedWorkspace && (<nav className="workspace-nav" aria-label="工作区">
        <button
          className={!tripActive && !footprintActive && activeOverlay !== "business-trips" && activeOverlay !== "history" ? "is-active" : ""}
          aria-current={!tripActive && !footprintActive && activeOverlay !== "business-trips" && activeOverlay !== "history" ? "page" : undefined}
          onClick={() => {
            setActiveFilter(defaultFilter);
            setGuidesHomeRequest(value => value + 1);
            showPlaces();
          }}
        >
          今天
        </button>
        <button
          className={tripActive || activeOverlay === "business-trips" ? "is-active" : ""}
          aria-current={tripActive || activeOverlay === "business-trips" ? "page" : undefined}
          onClick={showTrip}
        >
          行程
        </button>
        <button
          className={activeOverlay === "history" ? "is-active" : ""}
          aria-current={activeOverlay === "history" ? "page" : undefined}
          onClick={showHistory}
        >
          历史
        </button>
        <button
          className="is-aux"
          title="地点搜索与收藏"
          onClick={() => {
            setActiveFilter(defaultFilter);
            setGuidesHomeRequest(value => value + 1);
            showPlaces();
          }}
        >
          地点
        </button>
      </nav>)}
      <div className="workspace-map" aria-hidden={contentWorkspace || taskWorkspace || undefined} inert={contentWorkspace || taskWorkspace}>
        {unifiedWorkspace && mappedTrip && <div className="v2-map-city trip-map-scope"><span>{tripRange}</span></div>}
        {unifiedWorkspace && !mappedTrip && <div className="v2-map-city"><CityPicker activeCity={city.name}
          rangeLabel={searchOpen && searchResult?.city ? searchResult.city : localOverview ? nextCity : showTodayOnMap && manualScopeDay!==dayScope && !searchOpen ?
            selectedTodayStop?.place.city || (focusedTodayLeg ? pairs.find(p=>p.id===focusedTodayLeg && !p.crossCity)?.to.place.city : undefined) ||
            (dayCities.size>2 ? dayCities.size+" 城" : [...dayCities].join(" · ")) : undefined}
          cities={allCities} scope={tripActive ? "current" : cityScope} allowAll={!tripActive}
          selection={selectedCityNames ?? [activeCity]}
          onSelectionChange={chosen => {
            setManualScopeDay(dayScope);
            explicitLocation.current = false;
            manualCityAt.current = Date.now();
            setLocationFocus(0);
            setCustomCities(items => uniqueCities([...items, ...chosen.filter(c => !allCities.some(known => cityKey(known.name) === cityKey(c.name)))]));
            selectCities(chosen.map(c => c.name));
            setSelectedPlace(null);
            setFocusNonce(value => value + 1);
          }}
          onChange={chosen => {
            if (!allCities.some(item => item.name === chosen.name)) setCustomCities(items => [...items, chosen]);
            changeCity(chosen.name);
          }}
          onAll={() => {
            explicitLocation.current = false;
            manualCityAt.current = Date.now();
            setCityScope("all");
            setSelectedPlace(null);
            setLocationFocus(0);
          }}
          onLocate={requestCurrentLocation} locating={currentLocation.status === "loading"} /></div>}

        {unifiedWorkspace && activeOverlay !== "history" && (!todayVisible || activeOverlay) && <button className="workspace-map-size" type="button" aria-expanded={!mapCompact}
          onClick={() => setMapCompact(value => !value)}>{mapCompact ? "展开地图" : "收起地图"}</button>}
        {spatialToday && !mapCompact && showTodayOnMap && !searchOpen && !detailPlace && !copilotOpen &&
          <DayConnections key={dayScope} segments={todaySegments} next={lead?.id}
            focus={focusedTodayLeg ?? automaticLeg} overview={wideDay===dayScope && !focusedTodayLeg && !selectedTodayStop}
            now={demoActive ? demoNow : clockNow}
            onOverview={()=>{
              setWideDay(dayScope); setTodayPin(null); rememberLegFocus(null); setCompareLeg(null);
              setManualScopeDay(""); setFocusNonce(n=>n+1);
              if (compactLayout) window.dispatchEvent(new Event("wayline:day-overview"));
            }}
            onOpen={({pair})=>{
              setWorkspaceCollapsed(false); setSidebarOpen(true); setTodayPin(null); setWideDay("");
              setManualScopeDay(""); rememberLegFocus(pair.id); setCompareLeg(pair.id);
              window.dispatchEvent(new Event("wayline:reveal-today"));
              revealConnection(workspaceRef.current, pair.id);
            }} />}
        {spatialTrip && !searchOpen && !activeBusinessRoad && <JourneyPreview key={businessRevision} moments={chapters} begin={()=>{savedSelection.current=selectedPlace;}}
          focus={(place,id)=>{setBusinessRoad(null);setPreviewLeg(tripPairs.find(pair=>pair.to.event.id===id)?.id??null);selectBusinessPlace(place);}}
          finish={manual=>{
            setPreviewLeg(null);setSelectedPlace(savedSelection.current);
            if(manual)takeCamera(n=>n+1);
          }}/>}
        <MapBoundary>
          <Suspense
            fallback={
              <div
                className="map-loading"
                role="status"
                aria-label="正在加载地图"
              >
                正在加载地图…
              </div>
            }
          >
            <MapView
              fullDay={spatialToday && !searchOpen && wideDay===dayScope && !focusedTodayLeg && !selectedTodayStop}
              frameCity={!searchTarget && localOverview ? nextCity : undefined}
              nextPlaceId={!searchTarget && showTodayOnMap ? todayPlaces.find(p=>p.calendarEventIds.includes(lead?.id ?? ""))?.id : undefined}
              cameraMemory={cameras.current}
              cameraContext={JSON.stringify([activeUser.id,activeOverlay,displayedDay,mappedTrip?.id])}
              takeover={takeover}
              pendingMode={showingBusinessTrip && resumedCommute?.tripId===mappedTrip?.id && resumedCommute?.owner===activeUser.id ? resumedCommute.choice.mode:undefined}
              historyView={!!showingHistoryTrip}
              cameraKey={JSON.stringify([tripDate,previewLeg,activeBusinessRoad?.travelMode,activeBusinessRoad?.choice,activeUser.id,activeOverlay,displayedDay,mappedTrip?.id,cityScope,city.name,selectedCityNames,
                searchTarget ? "search" : "",cameraPlace?.id,selectedTodayStop?.event.id,focusedTodayLeg??automaticLeg,activeBusinessRoad?.id,
                activeTodayRoute?.travelMode, activeTodayRoute?.choice])}
              demo={demoActive}
              showMiniMap={!unifiedWorkspace || miniMapOpen}
              city={city}
              places={mapVisiblePlaces}
              selectedPlace={cameraPlace ?? (selectedTodayStop && todayPlaces.find(place => samePlace(place, selectedTodayStop.place))) ?? null}
              onSelectPlace={searchOpen ? setSearchResult : showingBusinessTrip || showingHistoryTrip ? selectBusinessPlace : selectWorkspaceMapPlace}
              mode={mode}
              mapMode={mapMode}
              focusNonce={focusNonce}
              northCommand={northCommand}
              onRotationChange={setMapRotation}
              zoomCommand={zoomCommand}
              onZoomStateChange={setZoomState}
              routePlaces={showingBusinessTrip ? dayPins : showingHistoryTrip ? historyPlaces : activeOverlay === "history" ? historyMapPlaces : todayPlaces}
              todayRoutes={searchTarget ? [] : showingBusinessTrip ? tripLines : showingHistoryTrip ? historyLines : todayRoutes}
              stayArea={activeStayArea}
              todayFocus={searchTarget ? null : showingBusinessTrip ? previewLeg ?? activeBusinessRoad?.id : showingHistoryTrip ? null : focusedTodayLeg??automaticLeg}
              routeOverview={!!activeOverlay || !!selectedPlace}
              routeFitCommand={showingBusinessTrip ? businessOverviewCommand : showingHistoryTrip ? historyOverviewCommand : 0}
              scopeCities={!tripActive && !showingBusinessTrip && !showingHistoryTrip && !showTodayOnMap && !footprintActive && cityScope === "selected"
                ? allCities.filter(city => selectedCityNames?.some(name => cityKey(name) === cityKey(city.name))) : undefined}
              myPosition={currentLocation.position}
              locationFocus={locationFocus}
              footprint={
                footprintActive
                  ? {
                      points: footprintPoints,
                      focusKey:
                        (footprintSelection.id ??
                          footprintTrack?.id ??
                          "empty") +
                        ":" +
                        footprintSelection.date +
                        ":" +
                        footprintSelection.nonce +
                        ":" +
                        (footprintPoints.length > 0),
                      label: footprintVisit?.name ?? (footprintTrack ? "最后记录位置" : "到访地点"),
                    }
                  : undefined
              }
            />
          </Suspense>
        </MapBoundary>
        {currentLocation.status === "error" &&
          currentLocation.source === "manual" &&
          !settingsOpen && (
            <div className="location-error-hint" role="status">
              <span>{currentLocation.message}</span>
              <button onClick={requestCurrentLocation}>重试</button>
            </div>
          )}
        {calendarHintNode && !compactLayout && calendarHintNode}
        <div className="map-controls">
          <MapCompass rotation={mapRotation} onReset={() => setNorthCommand(n => n + 1)} />
          <div className="map-control-group">
            <button
              aria-label={
                currentLocation.status === "loading"
                  ? "正在定位"
                  : "定位到我的位置"
              }

              disabled={currentLocation.status === "loading"}
              onClick={requestCurrentLocation}
            >
              {currentLocation.status === "loading" ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <Navigation size={18} strokeWidth={1.7} />
              )}
            </button>
            {!footprintActive && (
              <button
                aria-label={tripActive ? "回到搜索城市" : "回到当前城市"}
                title={
                  tripActive ? `回到搜索城市：${city.name}` : `回到${city.name}`
                }
                onClick={() => {
                  setSelectedPlace(null);
                  setFocusNonce((n) => n + 1);
                }}
              >
                <JourneyIcon name="center" />
              </button>
            )}
          </div>
          <div className="map-control-group map-zoom-controls">
            <button
              aria-label="放大地图"

              disabled={!zoomState.canZoomIn}
              onClick={() => setZoomCommand((n) => n + 1)}
            >
              <Plus size={18} strokeWidth={1.7} aria-hidden="true" />
            </button>
            <button
              aria-label="缩小地图"

              disabled={!zoomState.canZoomOut}
              onClick={() => setZoomCommand((n) => n - 1)}
            >
              <Minus size={18} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
          <div className="map-control-group">
            <button
              aria-label="地图显示"
              data-map-settings
              aria-haspopup="dialog"
              aria-controls={settingsOpen ? "map-display-popover" : undefined}
              ref={settingsTrigger}
              {...settingsHover.props}
              aria-expanded={settingsOpen}
              title="地图显示"
              onClick={() => {
                settingsHover.cancel();
                const hovered = settingsHoverOrigin.current;
                settingsHoverOrigin.current = false;
                if (settingsOpen && hovered) settingsRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
                else setSettingsOpen(!settingsOpen);
              }}
            >
              <JourneyIcon name="layers" />
            </button>
          </div>
        </div>
      </div>
      <DeferredWorkflow
        key={`footprints-${activeUser.id}`}
        active={activeOverlay === "footprints"}
      >
        <FootprintsPanel
          active={activeOverlay === "footprints"}
          recorder={footprints.recorder}
          snapshot={footprints.snapshot}
          loading={footprints.loading}
          error={footprints.error}
          places={savedLocations.filter((p) => !isSchedule(p))}
          selection={footprintSelection}
          onSelection={setFootprintSelection}
          onBack={() => returnFromWorkflow("footprints")}
        />
      </DeferredWorkflow>
      <Sidebar
        todayGrip={spatialToday && !searchOpen && <TodaySheetHandle key={todaySheetKey} mobile={compactLayout}
          initialPosition={sheetPositions.current.get(todaySheetKey)} onPositionChange={value => rememberSheet(todaySheetKey, value)} summary={lead && {
          title: lead.title, time: eventClock.format(new Date(lead.start)),
          status: Date.parse(lead.start) <= nowAt ? "进行中" : "下一项",
        }} />}
        workspaceSearch={searchOpen}
        key={`sidebar-${activeUser.id}`}
        ownerId={activeUser.id}
        calendarHint={compactLayout ? calendarHintNode : undefined}
        demoBanner={compactLayout && !unifiedWorkspace ? demoBannerNode : undefined}
        storageHealthy={
          storageHealthy && routeSaved && citiesSaved
        }
        onEditPlace={setEditPlace}
        
        
        
        activeCity={activeCity}
        selectedCities={selectedCities}
        activeFilter={activeFilter}
        detailOpen={!!detailPlace && (searchOpen || !detailOrigin)}
        overviewRequest={guidesHomeRequest}
        onFilterChange={(filter) => {
          setActiveFilter(filter);
          if (searchOpen) setSearchResult(null);
          else setSelectedPlace(null);
        }}
        userPlaces={savedLocations}
        contextPlaces={searchContextPlaces}
        visitedPlaces={visitedResourcePlaces}
        onSelectPlace={searchOpen ? setSearchResult : togglePlaceSelection}
        placeAliases={placeAliases}
        onRemovePlaceAlias={phrase => {
          const next = {...placeAliases};
          delete next[phrase];
          try {
            writePlaceAliases(activeUser.id,next);
            setPlaceAliases(next);
            setDataRevision(value=>value+1);
          } catch { addToast("未能保存地点别名，请重试","error"); }
        }}
        unified={unifiedWorkspace}
        todayPanel={todayVisible && !searchOpen && <>
          {unifiedWorkspace && <div className="workspace-day">
            <div className="v2-day-heading">
              <h1>{displayedDay === effectiveTodayKey ? "今天" : "日程"}</h1>
              {displayedDay===effectiveTodayKey && <time className="local-clock" aria-label={demoActive?"示例时间":"北京时间"}>{eventClock.format(nowAt)}</time>}
              <DateNavigator date={displayedDay} today={effectiveTodayKey} dates={dateOptions}
                label={dayLabel.format(new Date(displayedDay + "T12:00:00"))}
                onChange={changeTodayDate} onManage={() => openScheduleAt("agenda")} />

            </div>
            {continuingEvents.length > 0 && <section aria-label="跨日安排" className="today-continuations">
              <h2>跨日安排</h2>
              <ul>{continuingEvents.map(event => <li key={event.id}><strong>{event.title}</strong><small>{outsideMainlandStop(event) && "通勤仅支持中国大陆 · "}{event.allDay ? "全天" : localDateKey(event.end) === displayedDay ? `至 ${eventClock.format(new Date(event.end))}` : "延续至 " + localDateKey(event.end)}</small></li>)}</ul>
            </section>}
            {!dayEvents.length && !continuingEvents.length && <div className="workspace-empty">
              <h2>这一天还没有安排</h2>
              <button type="button" className="text-action" onClick={() => openScheduleAt("compose")}>新建安排</button>
              <button type="button" className="text-action" onClick={() => openScheduleAt("sources")}>连接日历或邮箱</button>
              {!personalOpen&&<button type="button" className="text-action" onClick={() => enterDemoWorkspace()}>体验示例</button>}
            </div>}
          </div>}
          {(googleCalendar.status?.configured || (googleCalendar.error && activeUser.method === "google")) && !googleCalendar.status?.lastSync && !unifiedWorkspace && <div className="calendar-first-use">
            {account.status === "guest" && !googleCalendar.status?.connected
              ? <button type="button" className="text-action" onClick={() => void account.signIn().catch(error => addToast(error instanceof Error ? error.message : "暂时无法登录，请重试", "error"))}>用 Google 登录，连接日历</button>
              : (activeUser.method === "google" || googleCalendar.status?.connected) &&
                <GoogleCalendarConnection key={activeUser.id} connection={googleCalendar} />}
          </div>}
          {googleCalendar.status?.connected && googleCalendar.status.lastSync && !today && !unifiedWorkspace && <p className="calendar-first-use field-help" role="status">
            {googleCalendar.error ? "日历同步未完成" : googleCalendar.status.events?.length ? "已同步 · 暂无可上图的日程" : "已同步 · 此时间范围内没有日程"}
          </p>}
          {today && <MobilityBrief stops={todayStops} segments={todaySegments} saved={savedLocations} now={nowAt} current={freshness.calendarCurrent} owner={activeUser.id} demo={demoActive} />}
          {(today || todayConflicts.length > 0 || offMapEvents.length > 0) && <TodayPanel
            returnAction={focusedTodayLeg && lead && todaySegments.some(s=>s.pair.id===focusedTodayLeg && s.pair.to.event.id!==lead.id) &&
              <button type="button" className="return-to-lead" onClick={()=>{
                rememberLegFocus(null);setCompareLeg(null);setTodayPin(null);setSelectedPlace(null);setWideDay("");setManualScopeDay("");
                document.querySelector(".workspace-sidebar .sidebar-scroll")?.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
              }}>回到下一站 · {lead.title}</button>}
          otherEvents={unifiedWorkspace ? ordered.filter(e => !placedIds.has(e.id) ).map(e => ({id:e.id,start:e.start,row:renderOffMap(e)})) : []}
          featuredId={liveLead ? lead.id : undefined}
          heading={unifiedWorkspace ? "时间线" : !today ? "今天" : today.isToday ? `今天 · ${dayLabel.format(new Date(today.dateKey + "T00:00:00"))}`
            : `${workspaceEvents.some(event => !event.google?.stale && (demoActive ? eventDay(event) : localDateKey(event.start)) === effectiveTodayKey)
              ? "下一个有地点的日程" : "今天没有安排 · 下一天是"} ${today.nextLabel}`}
          onOpenSchedule={unifiedWorkspace ? undefined : () => openScheduleAt("agenda")}
          stops={todayStops}
          onAlternative={(pair,mode,index)=>setTodayVariant({owner:activeUser.id,id:pair.id,mode,index})}
          rides={model.rides} segments={todaySegments}
          loading={todayLoading}
          focused={focusedTodayLeg}
          selectedStopId={selectedTodayStop?.event.id}
          onSelectStop={({ event, place }) => {
            rememberLegFocus(null);setCompareLeg(null);
            setTodayPin({ owner: activeUser.id, event: event.id });
            if (unifiedWorkspace) {
              setSelectedPlace(null);
              setFocusNonce(value => value + 1);
            } else togglePlaceSelection(todayPlaces.find(item => samePlace(item, place)) ?? { ...place, calendarEventIds: [event.id] });
          }}
          onChooseMode={chooseTodayMode}
          onRetry={(pair) => { if (demoActive && isDemoCongestionLeg(pair)) setDemoCongestion(value => !value); else setRetryTodayRoutes(count => count + 1); }}
          conflicts={todayConflicts}
          actions={todayActions.filter(action => !todaySegments.some(segment => !segment.result && segment.risk && action.riskIds.includes(segment.risk.id) && segment.risk.type === "commute-time"))}
          onAction={runAction}
          now={demoActive ? demoNow : clockNow}
          onCompare={setCompareLeg}
          onBufferChange={chooseBuffer}
          onAccessChange={chooseRoadAccess}
          nextStopId={unifiedWorkspace ? lead?.id : todayStops.find(stop => Date.parse(stop.event.start) >= nowAt)?.event.id}
          syncWarning={!freshness.calendarCurrent && todayStops.some(stop => stop.event.google)}
          onNavigate={(legId,eventId,leavesTab) => {
            if (legId) rememberLegFocus(legId);
            if (leavesTab) try {
              sessionStorage.setItem(todayNavKey,JSON.stringify({day:displayedDay,eventId,comparison:compareLeg}));
            } catch { /* navigation still works when tab storage is unavailable */ }
          }}
          onExplainAction={copilotStatus.enabled || demoActive ? (action) => {
            setCopilotSeed({ id: Date.now(), text: "这条提醒是什么意思？", example: `${action.problem} ${action.nextStep.label}` });
            setCopilotOpen(true);
          } : undefined}
          onFocus={id => {
            if (!calendarLayer) changeCalendarLayer(true);
            setTodayPin(null); setWideDay("");
            rememberLegFocus(focusedTodayLeg === id ? null : id);
          }}
        />}


        </>}
        isOpen={sidebarOpen}
        onToggleOpen={() => setSidebarOpen((v) => !v)}
        onSearchCity={(chosen) => {
          if (!allCities.some(item => item.name === chosen.name)) setCustomCities(items => [...items, chosen]);
          changeCity(chosen.name);
        }}
        getCachedSuggestions={keyword => cachedPlaceSuggestions(keyword, city, userLocation)}
        onSearchPlaces={(keyword, signal) => suggestPlaceCandidates(keyword, city, { reference: userLocation, signal })}
        onCreatePlace={createPlace}
        onDeletePlace={deletePlace}
        
        
        onOpenWorkspace={unifiedWorkspace ? undefined : openOverlay}
        accountStatus={account.status}
 accountEmail={account.status === "signed-in" ? account.account.email : undefined}
        onNavigatePanel={presentWorkspace}
        openingEntry={loadingWorkflow}
        onOpenBusinessTrips={() => presentWorkspace(showTrip, "forward")}
        onOpenHistory={() => presentWorkspace(showHistory, "forward")}
        onHome={() => {
          setActiveFilter(defaultFilter);
          setGuidesHomeRequest(value => value + 1);
          showPlaces();
        }}
        onOpenSearch={() => { if (searchOpen) setSearchResult(null); else { setSelectedPlace(null); setDetailOrigin(null); } }}
        onSearchShortcut={unifiedWorkspace ? () => { if (searchOpen) setSearchResult(null); else openSearchView(); } : undefined}
        onCloseSearch={searchOpen ? closeSearchView : undefined}
      />
      {activeOverlay === "business-trips" && <BusinessTripsPanel
        unified={unifiedWorkspace}
        grip={spatialTrip && <TodaySheetHandle key={tripSheetKey} mobile={compactLayout} label="行程时间线"
          initialPosition={sheetPositions.current.get(tripSheetKey)} onPositionChange={value => rememberSheet(tripSheetKey, value)} summary={{title:selectedBusinessTrip!.cities.join(" → "),time:"",status:"行程"}}/>}
        key={selectedBusinessTrip?.id ?? "trips"}
        home={effectiveBusinessSettings.home}
        onSchedule={() => openWorkflow("schedule", () => {
          setScheduleOrigin("business-trips");
          setActiveOverlay("schedule");
        })}
        looseOrders={unassignedOrders.filter(order => localDateKey(order.end || order.start) >= effectiveTodayKey)}
        candidates={model.ambiguous}
        onAssign={assignBooking}
        timeline={selectedModel?.timeline}
        actions={tripActions}
        now={nowAt}

        commuteKey={`${businessRevision}:${businessOverviewCommand}`}
        commute={selectedModel && {
          trip: selectedModel, freshness, owner: activeUser.id,
          demoCongestion, onDemoCongestion: () => setDemoCongestion(value => !value),
          bufferOverrides, accessOverrides: roadAccessMinutes,
          onBufferChange: chooseBuffer, onAccessChange: chooseRoadAccess,
          onAssessment: commute => setTripCommuteAssessment(commute ? {owner:activeUser.id,tripId:selectedModel.id,commute} : undefined),
          onChoice: choice => {
            setResumedCommute(choice ? {owner:activeUser.id,tripId:selectedModel.id,choice} : undefined);
            const segment = choice && selectedModel.segments.find(item=>item.id===choice.id);
            if (choice && segment?.kind==="commute") {
              chooseTodayMode(segment.pair,choice.mode);
              setTodayVariant({owner:activeUser.id,...choice,index:choice.index??0});
            }
          },
          preferred: pair => {
            const mode=preferences[placePairKey(pair)] ?? pair.defaultMode;
            return {id:pair.id,mode,index: todayVariant.owner===activeUser.id && todayVariant.id===pair.id && todayVariant.mode===mode ? todayVariant.index : 0};
          },
          initialChoice: resumedCommute?.owner === activeUser.id && resumedCommute.tripId === selectedModel.id ? resumedCommute.choice : undefined,
          onNavigate: choice => {
            try { sessionStorage.setItem(businessNavKey, JSON.stringify({tripId:selectedModel.id, choice})); } catch { /* retain the current view */ }
          },
          onRoute: route => setBusinessRoad(route ? { revision:businessRevision, route } : null),
        }}
        connections={selectedModel && selectedPlan && <BusinessTripConnections key={activeUser.id}
          trip={selectedModel} legs={selectedPlan.legs} nights={selectedPlan.nights} places={bookingLocations}
          transfers={transfers} onTransfer={storeTransfer}
          onPlace={selectBusinessPlace}
          onArea={place => { setStayArea({ revision:stayRevision, place }); selectBusinessPlace(place, true); }} />}
        cities={uniqueCities([city, ...workspaceEvents.flatMap(event => event.place ? [{
          name: event.place.city, lat: event.place.lat, lng: event.place.lng, zoom: 12,
        }] : []), ...allCities])}
        trips={businessTrips}
        selected={selectedBusinessTrip}
        selectedEventIds={selectedPlace?.calendarEventIds}
        mapIndices={Object.fromEntries(dayPins.flatMap((place, index) =>
          (place.calendarEventIds ?? []).map(id => [id, index + 1])))}
        onHome={changeHome}
        plans={bookingPlan}
        onPreferences={unifiedWorkspace ? () => openAccountPage("preferences") : undefined}
        onTrip={id => presentWorkspace(() => {
          setSelectedPlace(null);
          setStayArea(null);
          setBusinessRoad(null);
          setTripDate("");setBusinessSelection(id ? { owner: activeUser.id, id } : null);
        }, id ? "forward" : "back")}
        onBack={() => returnFromWorkflow("business-trips")}
        onEvent={id => {
          const place = businessPlaces.find(item => item.calendarEventIds?.includes(id));
          if (place) selectBusinessPlace(place);
        }}
        onDay={date=>{setTripDate(date);setSelectedPlace(null);setBusinessRoad(null);setResumedCommute(undefined);setBusinessOverviewCommand(v=>v+1);}}
        onOverview={() => {
          setTripDate("");
          setStayArea(null);
          setBusinessRoad(null);
          setSelectedPlace(null);
          setResumedCommute(undefined);
          setBusinessOverviewCommand(value => value + 1);
        }}
        onBoundary={(id, value) => {
          const previous = selectedBusinessTrip && businessTrips[businessTrips.indexOf(selectedBusinessTrip) - 1];
          saveBusinessSettings({ ...businessSettings, boundaries: { ...businessSettings.boundaries, [id]: value } });
          setSelectedPlace(null);
          addToast(value === "split" ? "已从这一天拆为两趟行程" : "已与上一趟合并", "success");
          if (value === "join" && previous) setBusinessSelection({ owner: activeUser.id, id: previous.id });
        }}
      />}
      {activeOverlay === "history" && <HistoryPanel
        unified={unifiedWorkspace}
        trips={pastTrips}
        candidates={historyCandidates}
        onAssign={assignBooking}
        looseOrders={unassignedOrders.filter(order => localDateKey(order.end || order.start) < effectiveTodayKey)}
        selected={selectedHistoryTrip}
        mapOpen={historyMap}
        filters={historyFilter?.owner === activeUser.id ? historyFilter : {city:"all",month:"all"}}
        onFilter={filter=>setHistoryFilter({owner:activeUser.id,...filter})}
        selectedEventIds={selectedPlace?.calendarEventIds}
        mapIndices={historyMapIndices}
        timeline={historyTimeline}
        now={clockNow}
        onTrip={id => presentWorkspace(() => {
          setSelectedPlace(null);
          setHistoryMap(false);
          setHistorySelection(id ? { owner: activeUser.id, id } : null);
        }, id ? "forward" : "back")}
        onBack={() => returnFromWorkflow("history")}
        onEvent={id => {
          setHistoryMap(true);
          const place = historyPlaces.find(item => item.calendarEventIds?.includes(id));
          if (place) selectBusinessPlace(place);
        }}
        onOverview={() => {
          setSelectedPlace(null);
          setHistoryMap(current => !current);
          setHistoryOverviewCommand(value => value + 1);
        }}
        onSchedule={() => openWorkflow("schedule", () => {
          setScheduleOrigin(null);
          setActiveOverlay("schedule");
        }, "forward")}
      />}
      {detailPlace && (
        <Suspense
          fallback={
            <section className="workspace-panel workflow-loading" role="status">
              正在打开地点…
            </section>
          }
        >
          <PlaceCard
            key={detailPlace.id}
            place={detailPlace}
            calendarEvents={detailPlace.calendarEventIds ? calendarEvents.filter(e => detailPlace.calendarEventIds!.includes(e.id)) : []}
            returnLabel={
              searchOpen ? "返回搜索结果"
                : detailOrigin === "schedule"
                  ? "返回日程"
                  : "返回地点列表"
            }
            onClose={() => {
              if (searchOpen) { setSearchResult(null); return; }
              presentWorkspace(() => {
              setSelectedPlace(null);
              if (detailOrigin) setActiveOverlay(detailOrigin);
              setDetailOrigin(null);
              });
            }}
            onViewSchedule={() => openWorkflow("schedule", () => {
              setSearchView(false);
              setSelectedPlace(null);
              setActiveOverlay("schedule");
            })}
            onEdit={() =>
              isSchedule(detailPlace)
                ? openWorkflow("schedule", () => {
                    setSearchView(false);
                    setScheduleEdit(detailPlace);
                    setActiveOverlay("schedule");
                    setSelectedPlace(null);
                  })
                : setEditPlace(
                    userPlaces.find((p) => samePlace(p, detailPlace)) ??
                      detailPlace,
                  )
            }
            savedPlace={userPlaces.find((p) => samePlace(p, detailPlace))}
            onSave={() => savePlace(detailPlace)}
          />
        </Suspense>
      )}
      <DeferredWorkflow
        key={`account-workflow-${activeUser.id}`}
        active={activeOverlay === "account"}
      >
        <AuthPanel
          view={unifiedWorkspace ? accountView : "combined"}
          settings={unifiedWorkspace && (accountView === "settings"
            ? <div className="settings-sections">
                {isPublicPreview ? <>
                  <p>正在体验示例行程。修改保存在此浏览器。</p>
                  <button className="secondary-action" type="button" onClick={() => enterDemoWorkspace(true)}>重置演示</button>
                </> : <>
                  <p className="space-context">{demoActive ? "演示空间 · 示例行程只保存在此浏览器" : activeUser.method==="google" ? "账号空间 · 与本机资料分开保存" : "本机空间 · 登录不会自动迁移资料"}</p>
                  <section className="space-facts">
                    <h2>{demoActive?"演示空间":account.status==="signed-in"?"账号空间":"本机空间"}</h2>
                    <dl>
                      <div><dt>常驻城市</dt><dd>{effectiveBusinessSettings.home||"未设置"}</dd></div>
                      <div><dt>日程与订单</dt><dd>{demoActive?"示例数据":account.status==="signed-in"?"分别授权":"仅本机"}</dd></div>
                      <div><dt>日历与邮件</dt><dd>{demoActive?"未读取":"只读"}</dd></div>
                    </dl>
                  </section>
                  <nav aria-label="设置项目">
                    <button type="button" onClick={() => openAccountPage("account")}><UserRound size={20} aria-hidden="true"/><strong>账号与空间</strong><small>登录、切换空间和管理账号</small></button>
                    <button type="button" onClick={() => openAccountPage("preferences")}><TrainFront size={20} aria-hidden="true"/><strong>出行偏好</strong><small>常驻城市与行程归组</small></button>
                    <button type="button" onClick={() => openScheduleAt("sources")}><SourceCalendar size={20} aria-hidden="true"/><strong>信息来源</strong><small>Google Calendar 和 Gmail 的授权与同步</small></button>
                    <button type="button" onClick={() => openAccountPage("backup")}><ArchiveRestore size={20} aria-hidden="true"/><strong>数据与备份</strong><small>导出、恢复和查看最近删除</small></button>
                  </nav>
                  <details><summary>隐私与授权</summary><p>Google 日历和 Gmail 均为只读，分别在「信息来源」中管理。账号空间和本机空间的数据各自保存。</p></details>
                  {demoActive && <div className="demo-management"><button type="button" className="text-action" onClick={()=>enterDemoWorkspace(true)}>重置演示</button>{!localExample && <button type="button" className="text-action" onClick={leaveDemoWorkspace}>退出演示</button>}</div>}
                </>}
              </div>
            : <button className="text-action settings-back" type="button" onClick={() => setAccountView("settings")}>返回设置</button>)}
          preferences={homePicker}
          user={activeUser}
   accountStatus={account.status}
   accountEmail={account.status === "signed-in" ? account.account.email : undefined}
          syncState={workspaceSync.state}
          onUseCloudVersion={() => void workspaceSync.useCloudVersion()}
   onSignIn={() => void account.signIn().catch(error => addToast(error instanceof Error ? error.message : "暂时无法登录，请稍后重试", "error"))}
          onSignOut={() => void account.signOut().catch(() => addToast("退出未完成，请重试", "error"))}
          onReturnToAccount={returnToAccount}
          onDemo={personalOpen ? undefined : () => enterDemoWorkspace()}
          onDeleteAccount={async () => {
            await deleteAccount(activeUser.id);
            try {
              for (const key of Object.keys(localStorage)) {
                if (key.endsWith(`.${activeUser.id}`) || key === `wayline.businessTrips.${activeUser.id}` ||
                    key === `wayline.trash.${activeUser.id}`) localStorage.removeItem(key);
              }
            } catch { /* Online deletion already completed by the server. */ }
            await account.refresh();
            setActiveOverlay(null);
          }}
          onRestoreTrash={(place) => setUserPlaces(items => items.some(item => samePlace(item, place)) ? items : [place, ...items])}
          getFootprints={async () => {
            if (!footprints.recorder || footprints.snapshot.storageError) throw new Error("足迹尚未就绪");
            await footprints.recorder.flush();
            const data = footprints.recorder.getSnapshot();
            return { tracks: data.tracks, visits: data.visits };
          }}
          onLogin={(user) => {
            if (demoActive) { exitDemo(); setDemoActive(false); }
            if (user.id !== activeUser.id && footprints.snapshot.storageError) {
              addToast(
                "足迹尚未保存，请先导出备份并重试保存，再切换空间",
                "error",
              );
              return false;
            }
            if (user.id !== activeUser.id) auxiliaryOrigin.current = [];
            if (accountReady) setShowLocalSpace(true);
            if (user.id !== activeUser.id) {
              setActiveUser(user);
              if (accountReady) addToast("正在查看本机空间。账号的安排和连接保存在账号空间。", "info");
            }
            return true;
          }}
          open={activeOverlay === "account"}
          onClose={() => presentWorkspace(closeAuxiliary)}
        />
      </DeferredWorkflow>
      
      <DeferredWorkflow
        key={`schedule-workflow-${activeUser.id}`}
        active={activeOverlay === "schedule"}
      >
        <ScheduleAssistant
          taskSurface={unifiedWorkspace}
          selectedDay={displayedDay}
          open={activeOverlay === "schedule"}
          entry={scheduleEntry}
          onEntryConsumed={consumeScheduleEntry}
          activeCity={unifiedWorkspace ? city.name : activeCity}
          key={`schedule-${activeUser.id}`}
          places={userPlaces}
          contextPlaces={demoActive ? [...routePlaces, ...calendarEvents.flatMap(event => event.place ? [event.place] : [])] : routePlaces}
          calendarEvents={calendarEvents}
          googleCalendar={googleCalendar}
          onGoogleSignIn={async () => {
            try { sessionStorage.setItem("wayline.returnToSources","1"); } catch { /* login still works */ }
            try { await account.signIn(); } catch {
              sessionStorage.removeItem("wayline.returnToSources");
              addToast("暂时无法登录，请重试","error");
            }
          }}
          onReturnToAccount={signedInUser && activeUser.method !== "google" && !demoActive ? returnToAccount : undefined}
          gmailAccount={activeUser.method === "google" && account.status === "signed-in" ? account.account.email : undefined}
          onCalendarChange={incoming=>commitCalendarEvents(mergeCalendarEntries(calendarCurrent.current.events,incoming))}
          onCalendarImport={isPublicPreview ? undefined : incoming => {
            const current = calendarCurrent.current.events;
            const result = planCalendarImport(current, incoming);
            if (result.changes.length) commitCalendarEvents(mergeCalendarEntries(current, result.changes));
            return result;
          }}
          onCalendarRemove={id=>{
            const target=calendarCurrent.current.events.find(event=>event.id===id);
            // An imported event is suppressed by source key; a local schedule is removed outright.
            commitCalendarEvents(target?.google
              ? calendarCurrent.current.events.map(event=>event.id===id?suppressCalendarEntry(event,"user"):event)
              : calendarCurrent.current.events.filter(event=>event.id!==id));
          }}
          onClose={() => presentWorkspace(() => setActiveOverlay(scheduleOrigin))}
          backLabel={scheduleOrigin === "business-trips" ? "返回行程" : scheduleOrigin === "account" ? "返回设置" : scheduleOrigin === "history" ? "返回历史" : "返回今天"}
          editSchedule={scheduleEdit}
          onEditSchedule={setScheduleEdit}
          onSelectPlace={(place) => presentWorkspace(() => {
            setSelectedPlace(place);
            setActiveOverlay(null);
            setDetailOrigin("schedule");
            setActiveCity(place.city);
            setFocusNonce((n) => n + 1);
          }, "forward")}
          onDeletePlace={deletePlace}
          onUpdateSchedule={(place) => updatePlace(place)}
          onSavedDay={unifiedWorkspace ? (date,place) => {
            showPlaces();
            changeTodayDate(date);
            const event = localScheduleEvent(place);
            if (event) revealTodayEvent(event.id);
          } : undefined}
          onCreateSchedule={createSchedulePlace}
          onCreateSchedules={createSchedulePlaces}
          owner={activeUser.id}
          onSearchPlaces={async (keyword) =>
            searchPlaceCandidates(keyword, calendarSearchCity(keyword, city))
          }
        />
      </DeferredWorkflow>
      {settingsOpen && !contentWorkspace && !taskWorkspace && (
        <section
          ref={settingsRef}
          {...settingsHover.props}
          className="settings-popover surface-popover"
          id="map-display-popover"
          style={{position:"fixed",...settingsPosition,right:"auto",bottom:"auto"}}
          role="dialog"
          aria-label="地图显示"
        >
          <div className="panel-heading">
            <h2>地图显示</h2>
            <button
              className="icon-button"
              aria-label="关闭地图显示"
              onClick={closeMapSettings}
            >
              <X size={17} />
            </button>
          </div>
          <MapDisplayOptions
            mapMode={mapMode}
            onMapModeChange={setMapMode}
            activeLayers={activeLayers}
            onToggleLayers={toggleLayers}
            showLayers={!footprintActive}
            multiCity={cityScope !== "current"}
            calendarLayer={calendarLayer}
            onCalendarLayerChange={changeCalendarLayer}
            trip={showingBusinessTrip}
            placeLayers={placeLayers}
            onPlaceLayerChange={(layer, on) => setPlaceLayers(previous => ({...previous, [layer]:on}))}
          />
          {unifiedWorkspace && !demoActive && <button type="button" className="text-action workspace-mini-map-toggle" aria-pressed={miniMapOpen}
            onClick={() => { setMiniMapOpen(value => !value); closeMapSettings(); }}>{miniMapOpen ? "隐藏全国概览" : "显示全国概览"}</button>}
          {!footprintActive && !showingBusinessTrip && resourceSearchError && <p className="field-help" role="status">{resourceSearchError}</p>}
        </section>
      )}
      {editPlace && (
        <Suspense
          fallback={
            <div className="editor-backdrop" role="status">
              正在打开编辑…
            </div>
          }
        >
          <PlaceEditor
            key={editPlace.id}
            place={editPlace}
            
            onClose={() => setEditPlace(null)}
            onSave={(place) => {
              updatePlace(place);
              setEditPlace(null);
              addToast("地点已更新", "success");
            }}
          />
        </Suspense>
      )}
      <CopilotPanel
        key={activeUser.id}
        open={copilotOpen}
        embedded={unifiedWorkspace}
        onOpenChange={open => {
          if (open) setCopilotSeed(null);
          setCopilotOpen(open);
          if (!open && (compactLayout || unifiedWorkspace)) requestAnimationFrame(() => mobileAssistant.current?.focus());
        }}
        status={copilotStatus}
        localRides={todayVisible ? Array.from(model.rides.values()).map(({pair,label})=>({start:pair.from.event.start,end:pair.to.event.start,label})) : []}
        context={copilotContext} supplement={checkoutReadings} day={displayedDay} now={nowAt}
        owner={activeUser.id}
        demo={demoActive}
        seed={copilotSeed}
        onApply={applyCopilotProposal}
      />
    </main>
  );
}

function inferCityFromPlace(
  place: Place,
  knownCities: CityName[],
  fallback: CityName,
): CityName {
  return storedPlaceCity(place,knownCities,fallback);
}





function needsOfficialAddress(address: string) {
  return (
    !address ||
    /附近|候选|行政区|行政中心区域|官方交通枢纽|核心商务片区|官方校区|核心商业片区|官方景区|餐饮门店|地点$/.test(
      address,
    )
  );
}

function normalizeOpeningHours(place: Place) {
  if (place.openingHours && !/以现场|全天开放/.test(place.openingHours))
    return place.openingHours;
  if (place.category === "transport")
    return "以车站、机场或口岸当日运营时间为准";
  if (place.category === "shopping") return "以商场或街区官方公告为准";
  if (place.category === "university") return "以校方开放管理公告为准";
  if (place.category === "attraction") return "以景区或场馆官方公告为准";
  if (place.category === "food") return "以门店当日营业时间为准";
  return "以官方公告为准";
}
