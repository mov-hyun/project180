"use client";
import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MlMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LEVEL_COLOR, LINE_COLOR, STEPS } from "./ui";

export type Area = { dong: string; name: string; level: string; rank: number; weight?: number; note?: string; /** rail이면 노선 경로로 그리므로 점선 화살표를 생략 */ via?: "walk" | "rail" };
/** 지하철 경로: 구간 [역, 다음 역, 호선, 지나가는 이동], 역 좌표 [위도, 경도], 이름을 적을 역 */
export type Rail = { key: string; stations: Record<string, [number, number]>; segs: [string, string, number, number][]; stops: Record<string, [number, number]>; labels: string[]; /** 시내버스 노선 [위도, 경도]. busSel 노선은 굵게 그리고 번호를 붙인다 */ bus?: { no: string; lines: [number, number][][]; label: [number, number] | null }[]; busSel?: string };
export type Pin = { lat: number; lng: number; label: string; on?: boolean; id?: string; /** 음식 종류 그림(이모지 한 글자) */ icon?: string };
type Geo = { features: { properties: { code: string; name: string; gu: string; cx: number; cy: number } }[] };
let geoCache: Promise<Geo> | null = null;
const loadGeo = (): Promise<Geo> => (geoCache ??= fetch("/data/geo/dongs.geojson").then((r) => r.json() as Promise<Geo>));

const FLOW = "#e03131";
/** 흐르는 점선: 이 순서로 바꿔 끼우면 점선이 선의 진행 방향으로 움직인다 */
const DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
const fillOf = (a: Area) => (a.weight === undefined ? LEVEL_COLOR[a.level] ?? "#d5d9e4" : (STEPS.find(([min]) => a.weight! >= min) ?? STEPS[2])[1]);

export default function ForecastMap({ areas, outline = [], venue, pins = [], className = "h-72", onPin, rail, heat, path, stops, pathLegs, xfers, tower, towerTop, towerMax, towerKey, towerInstant }: {
  /** 3D 보기에서 진하게 칠하고 이름표를 붙일 동(예보 상위 5곳). 나머지는 옅게 세우고 마우스를 올리면 이름이 뜬다 */ towerTop?: string[];
  /** 슬라이드바로 시간을 끄는 동안에는 0.6초 움직임 없이 바로 그 높이로 그린다 */ towerInstant?: boolean;
  /** tower 값이 바뀌었는지 가리는 열쇠(공연·시간) */ towerKey?: string;
  /** 시간별 3D 보기: 동 코드 → 그 시간의 증가분(건). 주면 지도를 기울이고 동네를 그 높이로 세운다 */ tower?: Record<string, number>; towerMax?: number;
  /** 실제 음식점 좌표([위도, 경도]). 주면 몰린 자리를 번짐으로 그린다 */ heat?: [number, number][];
  /** 귀가 경로를 호선별로 나눈 것(노선 색으로 칠한다)과 환승역(태극무늬 환승 표시) */ pathLegs?: { color: string; coords: [number, number][] }[]; xfers?: { lat: number; lng: number; colors: [string, string]; name: string }[];
  /** 귀가 경로([위도, 경도] 순서)와 이름표를 붙일 역 */ path?: [number, number][]; stops?: { lat: number; lng: number; label: string; tone?: "pick" | "end" }[];
  rail?: Rail; areas: Area[]; outline?: string[]; venue: { lat: number; lng: number; name: string }; pins?: Pin[]; className?: string; onPin?: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busOff, setBusOff] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: el.current, attributionControl: false, center: [venue.lng, venue.lat], zoom: 11.5, dragRotate: false, cooperativeGestures: true,
        locale: { "CooperativeGesturesHandler.MobileHelpText": "두 손가락으로 지도를 움직이세요", "CooperativeGesturesHandler.WindowsHelpText": "Ctrl을 누른 채 스크롤하면 확대됩니다", "CooperativeGesturesHandler.MacHelpText": "⌘를 누른 채 스크롤하면 확대됩니다" },
        style: {
          version: 8,
          sources: { base: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19 } },
          layers: [{ id: "bg", type: "background", paint: { "background-color": "#f3f4f7" } }, { id: "base", type: "raster", source: "base", paint: { "raster-opacity": 0.5, "raster-saturation": -1 } }],
        },
      });
    } catch { queueMicrotask(() => setFailed(true)); return; }
    map.current = m;
    m.on("load", async () => {
      try {
        const geo = await loadGeo();
        m.addSource("dongs", { type: "geojson", data: geo as never });
        m.addLayer({ id: "dong-line", type: "line", source: "dongs", paint: { "line-color": "#c4cad3", "line-width": 0.6, "line-opacity": 0.6 } });
        m.addLayer({ id: "dong-fill", type: "fill", source: "dongs", paint: { "fill-color": "rgba(0,0,0,0)", "fill-opacity": 0.72 } });
        m.addSource("eats", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "eats-heat", type: "heatmap", source: "eats", maxzoom: 17, paint: {
          "heatmap-weight": 1, "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 11, 0.25, 15, 0.9],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 11, 6, 13, 14, 15, 26, 17, 44],
          "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(124,92,214,0)", 0.2, "rgba(124,92,214,0.2)", 0.5, "rgba(124,92,214,0.42)", 1, "rgba(84,56,170,0.7)"],
          "heatmap-opacity": 0.85 } });
        m.addSource("path", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "path-case", type: "line", source: "path", filter: ["==", ["geometry-type"], "LineString"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 7 } });
        m.addLayer({ id: "path-line", type: "line", source: "path", filter: ["==", ["geometry-type"], "LineString"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["coalesce", ["get", "color"], "#0b7a70"], "line-width": 5 } });
        m.addLayer({ id: "path-stops", type: "circle", source: "path", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 3, "circle-color": "#ffffff", "circle-stroke-color": ["coalesce", ["get", "color"], "#0b7a70"], "circle-stroke-width": 1.5 } });
        m.addSource("bus", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "bus-line", type: "line", source: "bus", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2f9e6b", "line-width": 1.6, "line-opacity": 0.75, "line-dasharray": [1, 1.6] } });
        m.addLayer({ id: "bus-sel-case", type: "line", source: "bus", filter: ["==", ["get", "no"], ""], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 6.5 } });
        m.addLayer({ id: "bus-sel", type: "line", source: "bus", filter: ["==", ["get", "no"], ""], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2f9e6b", "line-width": 3.5 } });
        m.addSource("rail", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "rail-case", type: "line", source: "rail", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": ["+", ["get", "w"], 3], "line-opacity": 0.95 } });
        m.addLayer({ id: "rail-line", type: "line", source: "rail", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "c"], "line-width": ["get", "w"] } });
        m.addSource("rail-dash", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "rail-dash", type: "line", source: "rail-dash", layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-opacity": 0.95, "line-width": ["get", "w"], "line-dasharray": DASH[0] } });
        m.addSource("rail-stops", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "rail-stop", type: "circle", source: "rail-stops", paint: { "circle-radius": ["get", "r"], "circle-color": "#ffffff", "circle-stroke-color": "#191f28", "circle-stroke-width": 1.5 } });
        m.addSource("flows", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "flow-line", type: "line", source: "flows", layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": FLOW, "line-opacity": 0.95, "line-width": ["get", "w"], "line-dasharray": [2, 1.4] } });
        m.addLayer({ id: "dong-top", type: "line", source: "dongs", paint: { "line-color": "rgba(0,0,0,0)", "line-width": 2 } });
        m.addLayer({ id: "dong-outline", type: "line", source: "dongs", paint: { "line-color": "rgba(0,0,0,0)", "line-width": 2, "line-dasharray": [2, 2] } });
        m.addLayer({ id: "dong-tower", type: "fill-extrusion", source: "dongs", filter: ["in", ["get", "code"], ["literal", []]], paint: { "fill-extrusion-color": "#2468f2", "fill-extrusion-height": 0, "fill-extrusion-opacity": 0.86 } });
        setReady(true);
      } catch { setFailed(true); }
    });
    return () => { setReady(false); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !m.getLayer("dong-fill")) return;
    const match = (fallback: string, pairs: [string, string][]) =>
      pairs.length ? (["match", ["get", "code"], ...pairs.flat(), fallback] as never) : (fallback as never);
    m.setPaintProperty("dong-fill", "fill-color", match("rgba(0,0,0,0)", areas.map((a) => [a.dong, fillOf(a)])));
    m.setPaintProperty("dong-top", "line-color", match("rgba(0,0,0,0)", areas.map((a) => [a.dong, "#1d57d8"])));
    m.setPaintProperty("dong-outline", "line-color", match("rgba(0,0,0,0)", outline.map((c) => [c, "#2468f2"])));
    markers.current.forEach((x) => x.remove());
    markers.current = [];
    const labels: HTMLElement[] = [];
    const bounds = new maplibregl.LngLatBounds([venue.lng, venue.lat], [venue.lng, venue.lat]);
    loadGeo().then((geo) => {
      if (map.current !== m) return;
      const by = new Map(geo.features.map((f) => [f.properties.code, f.properties]));
      for (const a of areas) {
        const p = by.get(a.dong);
        if (!p) continue;
        // 번호 동그라미만 두고, 올리거나 누르면 이름과 건수가 뜬다(공연장 반대쪽으로 펼쳐 경로를 덜 가린다)
        const d = document.createElement("button");
        d.type = "button";
        d.className = "dong-label";
        // 이름표는 지도 안쪽으로 펼친다(가장자리에서 잘리지 않게)
        const place = () => d.classList.toggle("left", m.project([p.cx, p.cy]).x > m.getContainer().clientWidth / 2);
        d.onmouseenter = place; d.onfocus = place;
        d.innerHTML = `<b>${a.rank}</b><span>${a.name}${a.note ? `<i>${a.note}</i>` : ""}</span>`;
        d.onclick = (e) => { e.stopPropagation(); place(); const was = d.classList.contains("open"); labels.forEach((x) => x.classList.remove("open")); d.classList.toggle("open", !was); };
        labels.push(d);
        markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([p.cx, p.cy]).addTo(m));
        d.setAttribute("aria-label", `${a.rank}위 ${a.name}${a.note ? ` ${a.note}` : ""}`);
        bounds.extend([p.cx, p.cy]);
      }
      // 공연장 → 동네 흐름선: 굵기는 늘어나는 이동에 비례, 살짝 휘게 그린다
      const maxW = Math.max(...areas.map((a) => a.weight ?? 0), 0);
      // 지하철 경로: 실제 역 좌표를 잇고, 굵기는 그 구간을 지나가는 예상 이동에 비례
      const narrow = (el.current?.clientWidth ?? 600) < 520;
      const maxF = Math.max(...(rail?.segs ?? []).map((s) => s[3]), 1), segs = (rail?.segs ?? []).filter((s) => s[3] >= maxF * 0.03);
      const pt = (name: string) => { const q = rail?.stations[name]; return q ? [q[1], q[0]] : null; };
      (m.getSource("rail") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [...segs].reverse().flatMap(([a, b, ln, fl]) => { const A = pt(a), B = pt(b); return A && B ? [{ type: "Feature", properties: { c: LINE_COLOR[ln] ?? "#6b7684", w: narrow ? 1.2 + (6 * fl) / maxF : 1.5 + (9 * fl) / maxF }, geometry: { type: "LineString", coordinates: [A, B] } }] : []; }) } as never);
      (m.getSource("rail-stops") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: Object.entries(rail?.stops ?? {}).flatMap(([name, [pass, off]]) => { const P = pt(name); return P && pass + off >= maxF * (narrow ? 0.25 : 0.04) ? [{ type: "Feature", properties: { r: (narrow ? 1.6 : 2.2) + ((narrow ? 2 : 3) * (pass + off)) / maxF }, geometry: { type: "Point", coordinates: P } }] : []; }) } as never);
      (m.getSource("bus") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: (rail?.bus ?? []).flatMap((b) => b.lines.map((l) => ({ type: "Feature", properties: { no: b.no }, geometry: { type: "LineString", coordinates: l.map(([la, lo]) => [lo, la]) } }))) } as never);
      // 방향 표시: 많이 지나가는 구간을 출발역부터 이어 붙여 그 위에 흐르는 점선을 얹고, 끝에 화살촉을 단다
      const next = new Map<string, [string, number, number][]>(), hasIn = new Set<string>();
      for (const [a, b, ln, fl] of segs) { if (fl < maxF * 0.1 || !pt(a) || !pt(b)) continue; next.set(a, [...(next.get(a) ?? []), [b, ln, fl]]); hasIn.add(b); }
      const queue: [string, [string, number, number]][] = [...next.keys()].filter((k) => !hasIn.has(k)).flatMap((k) => next.get(k)!.map((o) => [k, o] as [string, [string, number, number]]));
      const done = new Set<string>(), chains: { pts: number[][]; ln: number }[] = [];
      while (queue.length) {
        const [start, first] = queue.shift()!;
        const pts = [pt(start)!];
        let from = start, cur: [string, number, number] | undefined = first;
        while (cur && !done.has(`${from}>${cur[0]}`)) {
          done.add(`${from}>${cur[0]}`);
          pts.push(pt(cur[0])!);
          const outs = [...(next.get(cur[0]) ?? [])].sort((x, y) => y[2] - x[2]);
          for (const o of outs.slice(1)) queue.push([cur[0], o]);
          from = cur[0]; cur = outs[0];
        }
        if (pts.length > 1) chains.push({ pts, ln: first[1] });
      }
      (m.getSource("rail-dash") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: chains.map((c) => ({ type: "Feature", properties: { w: narrow ? 1.3 : 1.8 }, geometry: { type: "LineString", coordinates: c.pts } })) } as never);
      for (const c of chains) {
        const [p0, p1] = [m.project(c.pts[c.pts.length - 2] as [number, number]), m.project(c.pts[c.pts.length - 1] as [number, number])];
        const h = document.createElement("div");
        h.className = "flow-head"; h.style.borderLeftColor = LINE_COLOR[c.ln] ?? "#6b7684";
        markers.current.push(new maplibregl.Marker({ element: h, rotation: (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI, rotationAlignment: "viewport" }).setLngLat(c.pts[c.pts.length - 1] as [number, number]).addTo(m));
      }
      for (const name of (rail?.labels ?? []).slice(0, narrow ? 1 : 9)) {
        const P = pt(name);
        if (!P) continue;
        const d = document.createElement("div");
        d.className = "st-label"; d.textContent = name;
        markers.current.push(new maplibregl.Marker({ element: d, anchor: "top", offset: [0, 5] }).setLngLat(P as [number, number]).addTo(m));
      }
      const flows = areas.filter((a) => a.via !== "rail" && (a.weight ?? 0) > 0 && by.get(a.dong)).map((a) => {
        const p = by.get(a.dong)!;
        const [x0, y0, x1, y1] = [venue.lng, venue.lat, p.cx, p.cy];
        const [mx, my] = [(x0 + x1) / 2 - (y1 - y0) * 0.16, (y0 + y1) / 2 + (x1 - x0) * 0.16];
        // 이름표를 가리지 않게 동네 중심 조금 앞에서 멈추고, 끝에 화살촉을 단다
        const pts = Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * 0.8; return [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1]; });
        const [q0, q1] = [m.project(pts[23] as [number, number]), m.project(pts[24] as [number, number])];
        const h = document.createElement("div");
        h.className = "flow-head";
        markers.current.push(new maplibregl.Marker({ element: h, rotation: (Math.atan2(q1.y - q0.y, q1.x - q0.x) * 180) / Math.PI, rotationAlignment: "viewport" }).setLngLat(pts[24] as [number, number]).addTo(m));
        return { type: "Feature", properties: { w: 2 + ((a.weight ?? 0) / (maxW || 1)) * 3 }, geometry: { type: "LineString", coordinates: pts } };
      });
      (m.getSource("flows") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: flows } as never);
      for (const c of outline) { const p = by.get(c); if (p) bounds.extend([p.cx, p.cy]); }
      const v = document.createElement("div");
      v.className = "venue-dot"; v.title = venue.name;
      markers.current.push(new maplibregl.Marker({ element: v }).setLngLat([venue.lng, venue.lat]).addTo(m));
      const pth = path ?? [];
      const legsOk = (pathLegs ?? []).filter((l) => l.coords.length > 1);
      (m.getSource("path") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: legsOk.length ? legsOk.flatMap((l) => [
        { type: "Feature", properties: { color: l.color }, geometry: { type: "LineString", coordinates: l.coords.map(([la, ln]) => [ln, la]) } },
        ...l.coords.map(([la, ln]) => ({ type: "Feature", properties: { color: l.color }, geometry: { type: "Point", coordinates: [ln, la] } })),
      ]) : pth.length > 1 ? [
        { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pth.map(([la, ln]) => [ln, la]) } },
        ...pth.map(([la, ln]) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [ln, la] } })),
      ] : [] } as never);
      // 환승역: 지하철 노선도의 태극무늬 환승 표시(두 호선 색)
      for (const x of xfers ?? []) {
        const d = document.createElement("div");
        d.className = "xfer-dot"; d.title = `${x.name} 환승`;
        d.innerHTML = `<svg width="26" height="26" viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10.5" fill="#fff"/><path d="M-8 0A8 8 0 0 1 8 0A4 4 0 0 1 0 0A4 4 0 0 0 -8 0Z" fill="${x.colors[0]}"/><path d="M8 0A8 8 0 0 1 -8 0A4 4 0 0 1 0 0A4 4 0 0 0 8 0Z" fill="${x.colors[1]}"/><circle r="10" fill="none" stroke="#191f28" stroke-width="1"/></svg>`;
        d.style.zIndex = "6";
        markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([x.lng, x.lat]).addTo(m));
      }
      for (const [la, ln] of pth) bounds.extend([ln, la]);
      for (const s of stops ?? []) {
        const d = document.createElement("div");
        d.className = `tower-tag${s.tone === "pick" ? " path-pick" : s.tone === "end" ? " tower-tag-sub" : ""}`; d.textContent = s.label;
        d.style.zIndex = "5";
        // 추천 역은 지도를 가리지 않게 '추천'만 띄우고, 누르면 자세한 내용을 펼친다
        if (s.tone === "pick") {
          const full = s.label.replace(/^추천\s*/, "");
          d.textContent = "추천"; d.title = full; d.setAttribute("role", "button"); d.setAttribute("aria-label", s.label); d.style.cursor = "pointer"; d.style.pointerEvents = "auto";
          d.onclick = (e) => { e.stopPropagation(); const open = d.dataset.open === "1"; d.dataset.open = open ? "" : "1"; d.textContent = open ? "추천" : `추천 · ${full} ✕`; d.style.zIndex = open ? "5" : "9"; };
        }
        markers.current.push(new maplibregl.Marker({ element: d, anchor: s.tone === "pick" ? "top" : "bottom", offset: [0, s.tone === "pick" ? 14 : -15] }).setLngLat([s.lng, s.lat]).addTo(m));
      }
      for (const s of pins) {
        const d = document.createElement("button");
        d.className = `shop-dot${s.icon ? " food" : ""}${s.on === false ? " off" : ""}`; if (s.icon) d.textContent = s.icon; d.title = s.label; d.setAttribute("aria-label", s.label);
        if (onPin && s.id) d.onclick = () => onPin(s.id!);
        markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([s.lng, s.lat]).addTo(m));
        bounds.extend([s.lng, s.lat]);
      }
      m.fitBounds(bounds, { padding: narrow ? { top: 56, bottom: 40, left: 36, right: 36 } : { top: 60, bottom: 44, left: 70, right: 70 }, maxZoom: pins.length ? 15 : 13, duration: 500 });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, JSON.stringify(areas), JSON.stringify(outline), JSON.stringify(pins), JSON.stringify(path), JSON.stringify(pathLegs), JSON.stringify(xfers), JSON.stringify(stops), venue.lat, venue.lng, rail?.key]);

  // 실제 음식점이 몰린 자리
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource("eats") as maplibregl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: (heat ?? []).map(([lat, lng]) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } })) } as never);
  }, [ready, heat]);

  // 시간별 3D: 동네를 그 시간의 증가분만큼 세우고, 시간이 바뀌면 0.6초 동안 오르내린다
  const towerNow = useRef<Record<string, number>>({});
  const towerOn = !!tower;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !m.getLayer("dong-tower")) return;
    m.easeTo({ pitch: towerOn ? 56 : 0, bearing: towerOn ? -16 : 0, duration: 700 });
    if (!towerOn) return;
    // 3D 보기: 끌면 잡은 쪽이 손을 따라 돈다(좌우: 회전, 위아래: 기울기). 목표 각도를 매 프레임 조금씩 따라가 부드럽게 멈춘다.
    // Shift 또는 오른쪽 버튼으로 끌면 지도를 옮기고, 두 번 누르면 처음 방향으로 돌아간다. 터치는 두 손가락으로 돌린다
    const c = m.getCanvasContainer();
    const HOME = { pitch: 56, bearing: -16 };
    let last: [number, number] | null = null, pan = false, raf = 0;
    let tb = HOME.bearing, tp = HOME.pitch;   // 목표 방향·기울기
    const tick = () => {
      raf = 0;
      const b = m.getBearing(), p = m.getPitch();
      const db = ((tb - b + 540) % 360) - 180, dp = tp - p;
      if (Math.abs(db) < 0.05 && Math.abs(dp) < 0.05) { if (last) raf = requestAnimationFrame(tick); return; }
      m.jumpTo({ bearing: b + db * 0.22, pitch: p + dp * 0.22 });
      raf = requestAnimationFrame(tick);
    };
    const down = (e: MouseEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      pan = e.button === 2 || e.shiftKey;
      last = [e.clientX, e.clientY]; m.stop(); tb = m.getBearing(); tp = m.getPitch();
      c.style.cursor = "grabbing"; e.preventDefault();
    };
    const move = (e: MouseEvent) => {
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      last = [e.clientX, e.clientY];
      if (pan) { m.panBy([-dx, -dy], { animate: false }); return; }
      // 비스듬히 끌 때 화면이 출렁이지 않게, 거의 가로로 끄는 동안에는 기울기를 건드리지 않는다
      tb += dx * 0.35;
      if (Math.abs(dy) > Math.abs(dx) * 0.6) tp = Math.min(68, Math.max(20, tp - dy * 0.3));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const up = () => { last = null; c.style.cursor = "grab"; };
    const home = (e: MouseEvent) => { e.preventDefault(); tb = HOME.bearing; tp = HOME.pitch; m.easeTo({ ...HOME, center: [venue.lng, venue.lat], duration: 500 }); };
    const noMenu = (e: Event) => e.preventDefault();
    m.dragPan.disable(); m.doubleClickZoom.disable(); m.touchZoomRotate.enableRotation(); m.touchPitch.enable(); m.setMaxPitch(68);
    c.style.cursor = "grab";
    c.addEventListener("mousedown", down); c.addEventListener("dblclick", home); c.addEventListener("contextmenu", noMenu);
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
    return () => {
      cancelAnimationFrame(raf);
      c.removeEventListener("mousedown", down); c.removeEventListener("dblclick", home); c.removeEventListener("contextmenu", noMenu);
      window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up);
      c.style.cursor = ""; m.dragPan.enable(); m.doubleClickZoom.enable(); m.touchZoomRotate.disableRotation(); m.touchPitch.disable();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, towerOn]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !m.getLayer("dong-tower")) return;
    const from = { ...towerNow.current }, to = tower ?? {};
    const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])];
    const mx = Math.max(towerMax ?? 1, 1), H = 3200;
    const top = new Set(towerTop ?? Object.keys(to));
    m.setFilter("dong-tower", ["in", ["get", "code"], ["literal", keys]]);
    const draw = (t: number) => {
      const cur: Record<string, number> = {};
      for (const k of keys) cur[k] = Math.max(0, (from[k] ?? 0) + ((to[k] ?? 0) - (from[k] ?? 0)) * t);
      towerNow.current = cur;
      if (!keys.length) return;
      m.setPaintProperty("dong-tower", "fill-extrusion-height", ["match", ["get", "code"], ...keys.flatMap((k) => [k, (cur[k] / mx) * H]), 0] as never);
      m.setPaintProperty("dong-tower", "fill-extrusion-color", ["match", ["get", "code"], ...keys.flatMap((k) => [k, top.has(k) ? "#2468f2" : "#b7c6e0"]), "#b7c6e0"] as never);
    };
    // 높은 동네 위에 이름과 그 시간의 증가분을 띄운다(기둥 꼭대기 높이만큼 위로 올려 붙인다)
    const tags: { mk: Marker; lat: number; h: number }[] = [];
    const lift = (lat: number, h: number): [number, number] => [0, -(h / ((Math.cos((lat * Math.PI) / 180) * 40075016.686) / (512 * 2 ** m.getZoom()))) * Math.sin((m.getPitch() * Math.PI) / 180) - 4];
    const relift = () => tags.forEach((x) => x.mk.setOffset(lift(x.lat, x.h)));
    let alive = true;
    if (tower) loadGeo().then((geo) => {
      if (!alive || map.current !== m) return;
      const by = new Map(geo.features.map((f) => [f.properties.code, f.properties]));
      const narrow = (el.current?.clientWidth ?? 600) < 520;
      for (const [k, v] of Object.entries(to).filter(([k, v]) => top.has(k) && v >= 10).sort((a, b) => b[1] - a[1]).slice(0, narrow ? 4 : 5)) {
        const g = by.get(k);
        if (!g) continue;
        const d = document.createElement("div");
        d.className = "tower-tag";
        d.innerHTML = `${g.name} <b>+${Math.round(v).toLocaleString("ko-KR")}</b>`;
        const h = (v / mx) * H;
        tags.push({ mk: new maplibregl.Marker({ element: d, anchor: "bottom", offset: lift(g.cy, h) }).setLngLat([g.cx, g.cy]).addTo(m), lat: g.cy, h });
      }
    });
    m.on("move", relift);
    // 이름표가 없는 기둥(6~10위)은 마우스를 올리거나 누르면 이름과 그 시간의 증가분이 뜬다
    let tip: Marker | null = null;
    const hover = (e: maplibregl.MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as { code?: string; name?: string } | undefined;
      tip?.remove(); tip = null;
      if (!p?.code || top.has(p.code) || !p.name) return;
      const d = document.createElement("div");
      d.className = "tower-tag tower-tag-sub";
      d.innerHTML = `${p.name} <b>+${Math.round(towerNow.current[p.code] ?? 0).toLocaleString("ko-KR")}</b>`;
      tip = new maplibregl.Marker({ element: d, anchor: "bottom", offset: [0, -14] }).setLngLat(e.lngLat).addTo(m);
    };
    const leave = () => { tip?.remove(); tip = null; };
    m.on("mousemove", "dong-tower", hover); m.on("click", "dong-tower", hover); m.on("mouseleave", "dong-tower", leave);
    const clear = () => { alive = false; m.off("move", relift); m.off("mousemove", "dong-tower", hover); m.off("click", "dong-tower", hover); m.off("mouseleave", "dong-tower", leave); leave(); tags.forEach((x) => x.mk.remove()); };
    // 3D를 끄면 기둥이 다 내려간 뒤 층을 비운다(높이 0인 면이 평면 지도에 색으로 남지 않게)
    const done = () => { if (!tower) { towerNow.current = {}; m.setFilter("dong-tower", ["in", ["get", "code"], ["literal", []]]); } };
    if (towerInstant || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { draw(1); done(); return clear; }
    const t0 = performance.now(); let raf = 0;
    const step = (now: number) => { const t = Math.min(1, (now - t0) / 600); draw(1 - (1 - t) ** 3); if (t < 1) raf = requestAnimationFrame(step); else done(); };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); clear(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, towerOn, towerKey]);

  // 고른 버스 노선만 굵게 그리고 번호를 붙인다
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !m.getLayer("bus-sel")) return;
    for (const id of ["bus-line", "bus-sel", "bus-sel-case"]) m.setLayoutProperty(id, "visibility", busOff ? "none" : "visible");
    if (busOff) return;
    const sel = rail?.bus?.find((b) => b.no === rail.busSel);
    m.setFilter("bus-sel", ["==", ["get", "no"], sel?.no ?? ""]);
    m.setFilter("bus-sel-case", ["==", ["get", "no"], sel?.no ?? ""]);
    const at = sel?.label ?? sel?.lines[0]?.[Math.floor((sel.lines[0].length - 1) / 2)];
    if (!sel || !at) return;
    const d = document.createElement("div");
    d.className = "bus-label"; d.textContent = `${sel.no}번`;
    const mk = new maplibregl.Marker({ element: d }).setLngLat([at[1], at[0]]).addTo(m);
    return () => { mk.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, rail?.key, rail?.busSel, busOff]);

  // 점선을 흘려보낸다(움직임 줄이기 설정이면 멈춘 점선)
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !rail || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, last = -1;
    const tick = (t: number) => {
      const i = Math.floor(t / 70) % DASH.length;
      if (i !== last && m.getLayer("rail-dash")) { m.setPaintProperty("rail-dash", "line-dasharray", DASH[i]); last = i; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, rail?.key]);

  return (
    <div className={`relative overflow-hidden rounded-[22px] bg-night-3 ${towerOn ? "tower-on" : ""} ${className}`}>
      <div ref={el} className="h-full w-full" />
      {failed && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-[14px] text-ink-2">지도를 불러오지 못했습니다. 아래 목록으로 확인해 주세요.</p>}
      <p className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-night-2/95 px-3 py-1.5 text-[12px] font-bold text-navy shadow"><i className="inline-block h-3 w-3 rounded-full border-2 border-white bg-navy shadow" />{venue.name}</p>
      {!failed && (
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl bg-night-2/95 shadow">
          <button type="button" aria-label="지도 확대" onClick={() => map.current?.zoomIn()} className="flex h-10 w-10 items-center justify-center text-[20px] font-bold leading-none text-ink hover:bg-night-3">+</button>
          <button type="button" aria-label="지도 축소" onClick={() => map.current?.zoomOut()} className="flex h-10 w-10 items-center justify-center border-t border-line text-[20px] font-bold leading-none text-ink hover:bg-night-3">−</button>
        </div>
      )}
      {!failed && (rail?.bus?.length ?? 0) > 0 && (
        <button type="button" aria-pressed={!busOff} onClick={() => setBusOff((v) => !v)} className="absolute bottom-3 left-3 flex min-h-9 items-center gap-1.5 rounded-full bg-night-2/95 px-3 text-[12px] font-bold text-ink shadow">
          <i className={`inline-block h-2.5 w-2.5 rounded-full ${busOff ? "bg-ink-3" : "bg-[#2f9e6b]"}`} />{busOff ? "버스 노선 보기" : "버스 노선 숨기기"}
        </button>
      )}
      <p className="pointer-events-none absolute bottom-1 right-2 text-[10px] text-ink-3">© OpenStreetMap · 행정동 경계 vuski/admdongkor</p>
    </div>
  );
}
