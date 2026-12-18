export type Ev = {
  id: string; venue: string; venueDong: string; title: string; artist: string; genre: string;
  date: string; weekday: string; start: string; durationMin: number | null; endEstimate: string;
  endAssumed: boolean; anchorHour: number; kind: "upcoming" | "past"; sources: { label: string; url: string }[];
};
export type DongScore = { dong: string; name: string; gu: string; rank: number; value: number; level: "상" | "중" | "하"; foreignShare?: number; usual?: number; share?: number };
export type Forecast = {
  eventId: string; method: string; population: string; trainEventIds: string[];
  window: { startHour: number; endHour: number; label: string };
  predicted: DongScore[]; actual: DongScore[] | null;
  naive: { top5: string[]; names: string[]; hits: number | null }; hits: number | null;
  timeline: { dong: string; hourly: { offset: number; value: number }[] }[];
  outflow: { offset: number; value: number; usual?: number }[]; controlDays: number | null; note: string;
};
export type Validation = {
  evaluatedDays: number; label: string; caveats: string[];
  byPopulation: { population: string; meanHits60: number; meanHitsNaive: number; meanHits60to180: number; winTieLoss: number[]; days: { eventId: string; hits: number; naive: number }[] }[];
};
export type Pair = { event: number; control: number };
export type Audience = {
  eventId: string;
  measured: null | { window: string; domestic: Pair; shortTermForeign: Pair; longTermForeign: Pair; foreignShareOfIncrease: number | null };
  inferred: { genderSkew: string; ageBands: string[]; foreignLevel: string; companion: string; tasteKeywords: string[]; rationale: string; confidence: string };
  check: null | { measuredForeignLevel: string; foreignLevelMatched: boolean; note: string };
};
export type Prep = {
  eventId: string; dong: string; dongName: string;
  topCategories: { name: string; nightShare: number; audienceAgeShare: number; femaleShare: number; matchReason: string }[];
  checklist: string[]; foreignTip: string; source: string;
};
export type DongStat = { dongName: string; quarter: string; foodNightShare: number; categories: { name: string; nightShare: number; femaleShare: number }[] };
export type Station = { id: string; name: string; lines: string[]; lat: number; lng: number };
export type Shop = {
  id: string; name: string; category: string; dong: string; dongName: string; lat: number; lng: number;
  nearStation: string; nearStationId: string; walkMinToStation: number; walkMinFromVenue: number; closesAt: string;
  stayOptions: { type: "식사" | "포장"; minutes: number }[];
  /** 가장 가까운 버스 정류소 */ nearBus?: { name: string; walkMin: number; routes: number };
  seed: { registered: boolean; extendedUntil?: string; takeoutQty?: number; specialMenu?: string; /** 공연 티켓을 보여 주면 주는 것 */ ticketSet?: string; preselect: number; visits: number };
};
/** 예보한 이동을 지하철(1~9호선) 가장 빠른 길에 얹은 결과. 건수는 수단을 가리지 않은 값 */
export type RouteDong = { mode: "walk" | "rail"; min: number; ride?: number; board?: string; station?: string; lines?: number[]; xfers?: string[]; stationWalk?: number; /** 공연장 앞에서 타면 이 동네에 서는 버스 */ bus?: string[] };
export type RouteSet = {
  venue: string; total: { walk: number; rail: number; other: number };
  branches: { board: string; line: number; first: string; toward: string[]; flow: number; boardWalk: number }[];
  /** [역, 다음 역, 호선, 지나가는 이동] */ segs: [string, string, number, number][];
  /** 역 → [지나가는 이동, 내리는 이동] */ stops: Record<string, [number, number]>;
  dongs: Record<string, RouteDong>;
  /** 공연장 앞에서 타는 버스와, 15정거장 안에 서는 동네(예상 이동 큰 순) */
  bus: { no: string; type: string; stop: string; walkMin: number; dongs: { dong: string; name: string; stops: number; value: number }[] }[];
  along: { dong: string; name: string; gu: string; pass: number; alight: number; stations: string[] }[];
};
export type Routes = { notice: string; source: string; /** 역 → [위도, 경도] */ stations: Record<string, [number, number]>; sets: Record<string, RouteSet>; byEvent: Record<string, string>; /** 공연장 앞을 지나는 시내버스 노선(공연장 7km 안, [위도, 경도]) */ bus: Record<string, { no: string; lines: [number, number][][]; label: [number, number] | null }[]> };
export type ShopsFile = {
  notice: string; items: Shop[];
  pilotArea: { dongs: Record<string, string>; stats: Record<string, { dongName: string; openCount: number; byCategory: Record<string, number> }>; stations: Station[]; source: string; fetchedAt: string };
};
export type DowKey = "weekday" | "saturday" | "holiday";
export type HomeOpt = { boarding: string; lastDeparture: Record<DowKey, string>; rideMin: number; route: string; transfers: number; exact: boolean; /** 가게에서 타는 곳까지 걷는 시간을 고정할 때(가게 근처 정류장) */ walkMin?: number };
export type Home = { station: string; lines: number[]; options: HomeOpt[] };
export type Transit = { boardingStations: Station[]; homes: Home[]; rules: { exitBufferMin: number; safetyMarginMin: number }; source: string; fetchedAt: string; notice: string };
export type Meta = {
  generatedAt: string;
  sources: { name: string; oaId: string; provider: string; url: string; period: string; use: string; credit: string; stage: string }[];
  newVsPrior: { prior: string[]; new: string[] }; honesty: string[];
};
