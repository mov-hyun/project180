// 영문 표기는 역 검색에만 쓴다. 역명 본문과 시간표는 원 자료의 한국어 역명을 유지한다.
const aliases: Record<string,string[]> = {
  서울역:["seoul","seoul station"], 홍대입구:["hongik university","hongik univ","hongdae"],
  김포공항:["gimpo airport","gimpo intl airport"], 고속터미널:["express bus terminal"],
  건대입구:["konkuk university","konkuk univ"], 서울대입구:["seoul national university","snu"],
  이대:["ewha womans university","ewha"], 교대:["seoul national university of education"],
  시청:["city hall"], 동대문역사문화공원:["ddp","dongdaemun history culture park"],
  올림픽공원:["olympic park"], 종합운동장:["sports complex"], 잠실:["lotte world"], 
  삼성:["coex","samseong"], 신림:["sillim"], 신촌:["sinchon","shinchon"], 신도림:["sindorim","shindorim"],
  여의나루:["yeouinaru"], 남위례:["namwirye"], 청량리:["cheongnyangni"], 대학로:["daehangno"],
  사당:["sadang"], 을지로입구:["euljiro 1 ga"], 을지로3가:["euljiro 3 ga"], 광화문:["gwanghwamun"],
  동대입구:["dongguk univ"], 신용산:["sinyongsan"], 선릉:["seolleung"], 구일:["guil"],
};
const init="g kk n d tt r m b pp s ss _ j jj ch k t p h".split(" ");
const vowel="a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split(" ");
const last="_ k k k n n n t l k m l l l p l m p p t t ng t t k t p t".split(" ");
function latin(s:string){
  return [...s].map(c=>{
    const n=c.charCodeAt(0)-44032;
    return n>=0 && n<11172 ? init[Math.floor(n/588)]+vowel[Math.floor(n/28)%21]+last[n%28] : c;
  }).join("").replaceAll("_","");
}
function clean(s:string){return s.toLowerCase().replace(/[^a-z0-9가-힣]/g,"").replace(/(역|station)$/,"");}
export function stationMatches(name:string, query:string) {
  const term=clean(query);
  if(!term)return false;
  return [name,latin(name),...(aliases[name]??[])].some(n=>clean(n).includes(term));
}
export const stationLabel=(s:string)=>s.endsWith("역")?s:s+"역";
