"""meta.json: 데이터 출처·수집 기간·기존 연구/신규 구분·정직성 문장."""
from common import now_iso, read_json, write_json

def build():
    shops = read_json("shops.json"); transit = read_json("transit.json"); prep = read_json("prep.json"); routes = read_json("routes.json")
    q = next(iter(prep["dongStats"].values()))["quarter"]
    S = "서울 열린데이터광장"
    used = read_json("_used.json")
    ym = lambda d: f"{d[:4]}-{d[4:6]}"
    od_period = (f"대상 기간 {ym(used['first'])}~{ym(used['last'])} 중 공연일·경기일·비교일 {used['dates']}일"
                 + (f" · 사전 수집(2025-11~2026-12) {used['dates'] - used['extraDates']}일, 본선 수집(2026-12-18) {used['extraDates']}일" if used["extraDates"] else " · 수집 2025-11~2026-12"))
    sources = [
        {"name": "수도권 생활이동(출발-도착지 기준)", "oaId": "OA-22300", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-22300/F/1/datasetView.do",
         "period": od_period, "use": "공연·경기 종료 후 60분 도착 행정동 증가분(예보·검증), 내·외국인 구분(관객 실측)",
         "credit": "서울특별시·KT, 서울시 통신데이터", "stage": "사전 수집 + 본선 수집" if used["extraDates"] else "사전 수집"},
        {"name": "서울시 문화행사 정보", "oaId": "OA-15486", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do",
         "period": "수집 2026-12-18", "use": "예정 공연 일정 교차 확인", "credit": "서울특별시", "stage": "본선 수집"},
        {"name": "서울교통공사 지하철 호선별 첫차와 막차 정보", "oaId": "OA-15492", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-15492/A/1/datasetView.do",
         "period": f"수집 {transit['fetchedAt'][:10]} (1~9호선 전 역·평일/토/휴일)", "use": "귀가역 막차 역산 → 공연 후 체류 가능 시간", "credit": "서울교통공사", "stage": "본선 수집"},
        {"name": "서울시 역사마스터 정보", "oaId": "OA-21232", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-21232/S/1/datasetView.do",
         "period": f"수집 {routes['stationsFetchedAt'][:10]} (역 이름·호선·좌표)", "use": "예보한 이동을 지하철 1~9호선의 가장 빠른 길에 얹어 그리는 경로 지도, 길목 동네별 지나가는 이동", "credit": "서울특별시", "stage": "본선 수집"},
        {"name": "서울시 노선 정류장마스터·노선마스터·정류장마스터 정보", "oaId": "OA-21233 외", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-21233/A/1/datasetView.do",
         "period": f"수집 {(routes.get('busFetchedAt') or '')[:10]} (2026-12-12 갱신본)", "use": "공연장 앞을 지나는 시내버스 노선 지도, 가게별 가장 가까운 정류소와 걷는 시간", "credit": "서울특별시(TOPIS)", "stage": "본선 수집"},
        {"name": "경기버스정보 정류소·노선경유 정보", "oaId": "-", "provider": "경기도 버스정보시스템", "url": "https://www.gbis.go.kr/",
         "period": f"수집 {(routes.get('busFetchedAt') or '')[:10]}", "use": "공연장 앞을 지나는 경기 버스 노선의 정류소 좌표 보완", "credit": "경기도", "stage": "본선 수집"},
        {"name": "서울시 송파구 일반음식점·휴게음식점 인허가 정보", "oaId": "OA-18675 외", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-18675/S/1/datasetView.do",
         "period": f"수집 {(shops['pilotArea']['fetchedAt'] or '')[:10]} (영업 중 점포)", "use": "시범 권역(방이1·2동) 점포 위치·업종 분포. 상호는 사용하지 않음", "credit": "서울특별시 송파구", "stage": "본선 수집"},
        {"name": "서울시 상권분석서비스(추정매출-행정동)", "oaId": "OA-22175", "provider": S, "url": "https://data.seoul.go.kr/dataList/OA-22175/S/1/datasetView.do",
         "period": f"대상 {q[:4]}년 {q[4]}분기 · 수집 2026-11", "use": "권역별 21~24시 매출 비중, 성별·연령대 매출 비중 → 준비 키트 업종 추천", "credit": "서울특별시", "stage": "사전 수집"},
        {"name": "행정동 경계", "oaId": "-", "provider": "vuski/admdongkor (GitHub)", "url": "https://github.com/vuski/admdongkor",
         "period": "ver20261001", "use": "예보 지도 경계, 점포의 동 포함 판정", "credit": "vuski/admdongkor", "stage": "본선 수집"},
        {"name": "공연 일정(공연장·예매처 공지)", "oaId": "-", "provider": "KSPO DOME·고척스카이돔 공식 일정, 예매처 공지", "url": "https://www.ksponco.or.kr/olympicpark/",
         "period": "대상 2026-12-18~2027-02-28 · 조사 2026-12-18", "use": "예정 공연 회차·시작 시각·러닝타임", "credit": "각 출처는 공연별 링크 참조", "stage": "본선 수집"},
        {"name": "지난 공연·프로야구 경기 기록", "oaId": "-", "provider": "KBO 경기 기록·관중 현황, 공연장·예매처 공지", "url": "https://www.koreabaseball.com/Schedule/Schedule.aspx",
         "period": "대상 2024-01~2025-12 · 조사 2026-12-18", "use": "지난 행사일의 시작·종료 시각, 관중 수(검증·학습용)", "credit": "KBO, 각 공연 공지", "stage": "본선 수집"},
        {"name": "기상청 단기예보", "oaId": "-", "provider": "기상청 API허브", "url": "https://apihub.kma.go.kr/",
         "period": "발표 시각부터 사흘 뒤까지 · 한 시간 단위 갱신", "use": "공연 끝날 무렵 공연장 날씨(하늘 상태·기온·강수확률)", "credit": "기상청", "stage": "실시간"},
        {"name": "과거 날씨 재분석", "oaId": "-", "provider": "Open-Meteo Historical Weather API", "url": "https://open-meteo.com/",
         "period": "대상 2024-01~2025-12 · 수집 2026-12-18", "use": "지난 행사일의 강수·기온(학습 모델 변수, 날씨별 비교)", "credit": "Open-Meteo (CC BY 4.0)", "stage": "본선 수집"},
        {"name": "서울시 자치구별 일반음식점·휴게음식점 인허가 정보(12개 구)", "oaId": "OA-18675 외", "provider": "서울 열린데이터광장", "url": "https://data.seoul.go.kr/dataList/OA-18675/S/1/datasetView.do", "period": "수집 2026-12-18 (영업 중 점포) · 송파·강남·강동·광진·성동·서초·중구·동대문구", "use": "관객 화면 '실제 식당이 몰린 곳': 공연장 근처 반경 500m와 길목 역 16곳 반경 400m 안의 음식점 수·업종. 상호는 사용하지 않음", "credit": "서울특별시 각 자치구", "stage": "본선 수집"},
        {"name": "서울시 지하철 실시간 도착정보", "oaId": "OA-12764", "provider": "서울 열린데이터광장", "url": "https://data.seoul.go.kr/dataList/OA-12764/F/1/datasetView.do", "period": "실시간 · 관객이 누를 때만 받고 서버에서 4~10분 보관", "use": "관객 화면: 공연장 앞 올림픽공원역에 지금 들어오는 열차", "credit": "서울특별시", "stage": "실시간"},
        {"name": "공연 포스터", "oaId": "-", "provider": "각 공연 예매처(멜론티켓·NOL 티켓·티켓링크) 공개 이미지", "url": "https://ticket.melon.com/", "period": "주소 확인 2026-12-18 · 그림은 저장하지 않고 주소만 불러옴", "use": "공연 고르기 카드의 포스터(12개 공연)", "credit": "저작권: 각 공연 기획사·예매처", "stage": "본선 수집"},
    ]
    write_json("meta.json", {
        "generatedAt": now_iso(), "sources": sources,
        "newVsPrior": {
            "prior": ["2024년 대형공연 공연 시각 정렬 분석(논문 연구): 공연군별 종료 후 이동 증가분과 반복 도착지",
                      "예선 기획안의 과거 공연 예보 시험(2024년 KSPO DOME 9일, 첫 60분 상위 5곳 중 평균 3.11곳 적중)"],
            "new": ["예보 재계산과 '평소 패턴' 대비 검증, 예정 공연 32회차 예보 화면",
                    "내·외국인 구분 관객 실측과 GPT 관객 프로필 추론·검증",
                    "추정매출 기반 권역별 준비 키트, 상인 등록·관객 사전 선택·QR 방문 확인·D+1 리포트",
                    "첫차·막차 자료로 만든 막차 역산(1~9호선 전 역)", "지하철 노선을 따라가는 경로 지도와 길목 동네별 지나가는 이동, 티켓 혜택·음식 사진 등록", "정책 활용 화면과 골목 매출 가정 계산",
                    "본선에서 2024~2025년 공연·프로야구 경기일 생활이동을 추가로 모아 다시 한 검증, 같은 가수·비슷한 관객층 가중 예보, 학습 모델·날씨 비교",
                    "음식 테마별 가게 묶음, 공연 끝날 무렵 날씨(기상청 단기예보)"]},
        "honesty": [
            "예보가 가리키는 것은 '유입 후보 권역'입니다. 이동 증가분은 통신 기반 추정 이동 건수이며 골목 손님 수가 아닙니다.",
            "예보는 종료 예정 시각을 정시로 올린 뒤 첫 60분만 다룹니다. 이후 120분은 과거 시험에서 적중이 낮아 예보하지 않습니다.",
            "검증은 지난 공연·경기일의 후향 시험입니다(그 행사 전 자료만 사용, 내국인). 공지된 종료 시각과 실제로 관객이 나오는 시각이 자주 어긋나, 공지 기준 앞뒤 한 시간 안에서 이동이 가장 몰린 한 시간으로 채점했습니다. 공지 시각 그대로 채점한 값도 함께 적었습니다.",
            "본선에서 추가로 모은 공연일 가운데 일부는 비교일에 같은 공원의 다른 공연이 있어 증가분이 실제보다 작게 잡혔을 수 있습니다.",
            "학습 모델(LightGBM)과 날씨 변수는 지난 행사일 시험에서 기준 방식보다 낫지 않아 예보에 쓰지 않고, 비교 결과만 공개합니다.",
            "공연 끝날 무렵 날씨는 기상청 단기예보(사흘 뒤까지)이며 한 시간 단위로 갱신합니다.",
            "관객 프로필은 GPT 추론이며, 2024년 공연에서는 외국인 비중만 생활이동 실측과 대조했습니다.",
            "가게 상호와 등록·선택·방문 수치는 시연용 가상 데이터입니다. 위치와 업종 분포만 인허가 자료를 따릅니다.",
            "막차 시각은 역별 막차 자료에서 역산한 값으로, 환승 경로는 추정입니다.",
            "경로 지도의 건수는 수단을 가리지 않은 예상 이동입니다. 생활이동에는 탄 수단이 없어 지하철 1~9호선의 가장 빠른 길에 얹어 길목을 추정했습니다.",
        ]})

if __name__ == "__main__":
    build(); print("meta ok")
