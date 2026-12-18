export type Ev = {
  id: string; venue: string; venueDong: string; title: string; artist: string; genre: string; /** 세부 장르: 아이돌·밴드·발라드·힙합 등 */ style?: string | null; /** 행사 종류 */ type?: "concert" | "baseball"; /** 확인된 관객·관중 수 */ attendance?: number | null;
  date: string; weekday: string; start: string; durationMin: number | null; endEstimate: string;
  endAssumed: boolean; anchorHour: number; kind: "upcoming" | "past"; sources: { label: string; url: string }[];
  /** 앵콜 포함 예상 마감(비공식 추정): 같은 가수의 과거 공연 n회 기준. endMin은 자정부터 분 */
  /** over: 지난 기록 n회 중 이번 공지(추정) 길이보다 길었던 횟수. minMin·maxMin: 가장 짧았던·길었던 기록(분) */
  encore?: { endMin: number; n: number; actualMedianMin: number; over?: number; minMin?: number; maxMin?: number; confidence: string; sources: string[]; /** 가수별 지난 기록만으로 낸 종료 분 */ artistEndMin?: number; /** 학습 모델이 낸 종료 분 */ modelMin?: number; by?: "model" };
};
export type DongScore = { dong: string; name: string; gu: string; rank: number; value: number; level: "상" | "중" | "하"; foreignShare?: number; usual?: number; share?: number };
export type Forecast = {
  eventId: string; method: string; population: string; trainEventIds: string[];
  /** startHour: 관객이 몰리는 시간(앵콜 포함 예상 종료가 있으면 그 기준). officialStartHour: 공식·추정 종료 기준이 따로 있을 때만 */
  window: { startHour: number; endHour: number; label: string; officialStartHour?: number };
  predicted: DongScore[]; actual: DongScore[] | null;
  naive: { top5: string[]; names: string[]; hits: number | null }; hits: number | null;
  timeline: { dong: string; hourly: { offset: number; value: number }[] }[];
  /** 동별 시간대 증가분 [끝나기 전 1시간, 끝난 뒤 첫 1시간, +1, +2, +3] */
  hourly?: Record<string, number[]>;
  /** 예보가 기대는 지난 행사: 같은 가수 며칠, 어느 가수 며칠 */
  basis?: { days: number; sameArtistDays: number; groupCount: number; groups: { name: string; days: number; weight: number }[] } | null;
  /** 지난 행사일 하나하나의 실제 값. w = 이번 공연과 비슷한 정도(0~1) */
  spread?: { days: { date: string; name: string; w: number; out: number }[]; dong: Record<string, number[]> };
  /** 지난 행사일의 가운데 절반 범위 [아래, 위] */ band?: { out: number[]; dong: Record<string, number[]> };
  /** 다음 날 자료가 없어 비어 있는 시간대(offset) */ missingOffsets?: number[];
  outflow: { offset: number; value: number; usual?: number }[]; controlDays: number | null; note: string;
};
export type Validation = {
  evaluatedDays: number; label: string; caveats: string[];
  pastDays?: number; method?: string; methodLabel?: string;
  /** 공지된 종료 시각 그대로 채점한 값 */ strict?: { meanHits60: number; meanHitsNaive: number; winTieLoss: number[] };
  /** 이동이 몰린 한 시간이 공지 기준과 같았던 날·일렀던 날·늦었던 날 */ peakShift?: { same: number; earlier: number; later: number };
  methods?: { key: string; label: string; meanHits60: number; meanAbsOutflowError: number }[];
  segments?: { key: string; label: string; days: number; meanHits60: number; meanHitsNaive: number; meanHits60to180: number | null; winTieLoss: number[] }[];
  original?: { label: string; days: number; meanHits60: number; meanHitsNaive: number; meanHits60to180: number | null; winTieLoss: number[] };
  byPopulation: { population: string; meanHits60: number; meanHitsNaive: number; meanHits60to180: number; winTieLoss: number[]; days: { eventId: string; hits: number; naive: number }[] }[];
};
export type Pair = { event: number; control: number };
/** 공연 당일 공연장 일대 실시간 인구 기록. 시각은 그날 0시부터의 분 */
export type LivePop = { place: string; from: number; to: number; series: [number, number, number][]; before: number | null; peak: number; holdUntil: number | null; last: number; femalePct: number; nonResidentPct: number; ages: Record<string, number> };
export type Audience = {
  eventId: string;
  measured: null | { window: string; domestic: Pair; shortTermForeign: Pair; longTermForeign: Pair; foreignShareOfIncrease: number | null };
  inferred: { genderSkew: string; /** 여성 관객 비율(%, 5 단위, AI 추정) */ femalePct?: number; ageBands: string[]; /** 나이대별 비중 등급 [10대..60대 이상], 0 거의 없음 ~ 3 많음 (AI 추정) */ ageLevels?: number[]; foreignLevel: string; companion: string; tasteKeywords: string[]; rationale: string; confidence: string };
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
  /** 어느 공연장의 가게인지(없으면 KSPO DOME) */ venue?: string;
  id: string; name: string; category: string; dong: string; dongName: string; lat: number; lng: number;
  nearStation: string; nearStationId: string; walkMinToStation: number; walkMinFromVenue: number; closesAt: string;
  stayOptions: { type: "식사" | "포장"; minutes: number }[];
  /** 예시 사진 이름(public/food) */ photo?: string;
  /** 귀갓길 길목 가게: 공연장에서 board역까지 걸어가 지하철로 station역까지 간다. travelMin = 걷기+기다림+타는 시간+역에서 가게까지 */
  via?: { station: string; board: string; boardWalk: number; rideMin: number; travelMin: number; lat: number; lng: number; passFlow: number };
  /** 가장 가까운 버스 정류소 */ nearBus?: { name: string; walkMin: number; routes: number };
  /** 대표 메뉴와 가격대(시연 상점은 업종별 예시) */ mainMenu?: { name: string; price: string };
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
/** mid: 길목 역 → 집. [평일 막차, 토요일 막차, 일요일·공휴일 막차, 타는 시간(분), 경로] */
export type Home = { station: string; lines: number[]; options: HomeOpt[]; mid?: Record<string, [string, string, string, number, string]> };
export type Transit = { boardingStations: Station[]; homes: Home[]; rules: { exitBufferMin: number; safetyMarginMin: number }; source: string; fetchedAt: string; notice: string };
export type Meta = {
  generatedAt: string;
  sources: { name: string; oaId: string; provider: string; url: string; period: string; use: string; credit: string; stage: string }[];
  newVsPrior: { prior: string[]; new: string[] }; honesty: string[];
};
