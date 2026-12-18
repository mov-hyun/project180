/** 테마 저장 키와, 첫 그림이 그려지기 전에 고른 테마를 입히는 스크립트(깜빡임 방지). 서버에서도 읽으므로 따로 둔다 */
export const THEME_KEY = "p180:theme";
export const THEME_BOOT = `try{if(localStorage.getItem("${THEME_KEY}")==="night")document.documentElement.dataset.theme="night"}catch(e){}`;
