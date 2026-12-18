import type { Shop } from "./types";
export const venueOf = (shop: Pick<Shop,"venue">) => shop.venue ?? "KSPO DOME";
export const demoId = (venue:string) => venue === "고척스카이돔" ? "g002" : "s56105";
const DISTRICTS: Record<string,string> = {
  "11710":"송파구","11740":"강동구","11215":"광진구","11200":"성동구","11680":"강남구",
  "11650":"서초구","11140":"중구","11230":"동대문구","11530":"구로구","11560":"영등포구","11590":"동작구"
};
export const district = (code:string) => DISTRICTS[code.slice(0,5)] ?? "기타";
