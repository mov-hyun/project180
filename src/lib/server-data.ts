import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Audience, DongStat, Ev, Forecast, Meta, Prep, Routes, ShopsFile, Transit, Validation } from "./types";

function read<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", name), "utf-8")) as T;
}
export const getEvents = () => read<{ events: Ev[] }>("events.json").events;
export const getForecasts = () => read<{ validation: Validation; forecasts: Forecast[] }>("forecasts.json");
export const getAudience = () => read<{ model: string; checkSummary: { checked: number; matched: number }; items: Audience[] }>("audience.json");
export const getPrep = () => read<{ dongStats: Record<string, DongStat>; items: Prep[] }>("prep.json");
export const getShops = () => read<ShopsFile>("shops.json");
export const getTransit = () => read<Transit>("transit.json");
export const getRoutes = () => read<Routes>("routes.json");
export const getMeta = () => read<Meta>("meta.json");
