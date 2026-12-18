"use client";
import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MlMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LEVEL_COLOR, LINE_COLOR, STEPS } from "./ui";

export type Area = { dong: string; name: string; level: string; rank: number; weight?: number; note?: string; /** rail이면 노선 경로로 그리므로 점선 화살표를 생략 */ via?: "walk" | "rail" };
/** 지하철 경로: 구간 [역, 다음 역, 호선, 지나가는 이동], 역 좌표 [위도, 경도], 이름을 적을 역 */
export type Rail = { key: string; stations: Record<string, [number, number]>; segs: [string, string, number, number][]; stops: Record<string, [number, number]>; labels: string[]; /** 시내버스 노선 [위도, 경도]. busSel 노선은 굵게 그리고 번호를 붙인다 */ bus?: { no: string; lines: [number, number][][]; label: [number, number] | null }[]; busSel?: string };
export type Pin = { lat: number; lng: number; label: string; on?: boolean; id?: string };
type Geo = { features: { properties: { code: string; name: string; gu: string; cx: number; cy: number } }[] };
let geoCache: Promise<Geo> | null = null;
const loadGeo = (): Promise<Geo> => (geoCache ??= fetch("/data/geo/dongs.geojson").then((r) => r.json() as Promise<Geo>));

const FLOW = "#e03131";
/** 흐르는 점선: 이 순서로 바꿔 끼우면 점선이 선의 진행 방향으로 움직인다 */
const DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
const fillOf = (a: Area) => (a.weight === undefined ? LEVEL_COLOR[a.level] ?? "#d5d9e4" : (STEPS.find(([min]) => a.weight! >= min) ?? STEPS[2])[1]);

export default function ForecastMap({ areas, outline = [], venue, pins = [], className = "h-72", onPin, rail }: {
  rail?: Rail; areas: Area[]; outline?: string[]; venue: { lat: number; lng: number; name: string }; pins?: Pin[]; className?: string; onPin?: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: el.current, attributionControl: false, center: [venue.lng, venue.lat], zoom: 11.5, dragRotate: false, cooperativeGestures: true,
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
      for (const s of pins) {
        const d = document.createElement("button");
        d.className = `shop-dot${s.on === false ? " off" : ""}`; d.title = s.label; d.setAttribute("aria-label", s.label);
        if (onPin && s.id) d.onclick = () => onPin(s.id!);
        markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([s.lng, s.lat]).addTo(m));
        bounds.extend([s.lng, s.lat]);
      }
      m.fitBounds(bounds, { padding: narrow ? { top: 56, bottom: 40, left: 36, right: 36 } : { top: 60, bottom: 44, left: 70, right: 70 }, maxZoom: pins.length ? 15 : 13, duration: 500 });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, JSON.stringify(areas), JSON.stringify(outline), JSON.stringify(pins), venue.lat, venue.lng, rail?.key]);

  // 고른 버스 노선만 굵게 그리고 번호를 붙인다
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !m.getLayer("bus-sel")) return;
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
  }, [ready, rail?.key, rail?.busSel]);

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
    <div className={`relative overflow-hidden rounded-[22px] bg-night-3 ${className}`}>
      <div ref={el} className="h-full w-full" />
      {failed && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-[14px] text-ink-2">지도를 불러오지 못했습니다. 아래 목록으로 확인해 주세요.</p>}
      <p className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-bold text-navy shadow"><i className="inline-block h-3 w-3 rounded-full border-2 border-white bg-navy shadow" />{venue.name}</p>
      <p className="pointer-events-none absolute bottom-1 right-2 text-[10px] text-ink-3">© OpenStreetMap · 행정동 경계 vuski/admdongkor</p>
    </div>
  );
}
