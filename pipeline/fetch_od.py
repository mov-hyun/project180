"""서울 생활이동(OA-22300, 목적별·행정동) 하루치를 내려받아 공연장 소재동 출발분만 남긴다.
사용: python fetch_od.py 20240824 20240825 ...   (이미 있는 날짜는 건너뜀)
결과: cache/od_extra/od_relevant_YYYYMMDD.csv (원본과 같은 열, utf-8-sig). 원본 zip은 지운다."""
import csv, io, os, re, sys, time, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests

HERE = Path(__file__).resolve().parent
OUT = HERE / "cache" / "od_extra"
ORIGINS = {"11710566", "11530720"}   # 오륜동(KSPO DOME), 고척1동(고척스카이돔)
URL = "https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?useCache=false"
REF = "https://data.seoul.go.kr/dataList/OA-22300/F/1/datasetView.do"


def fetch(date: str) -> str:
    """내려받기가 끊기면 세 번까지 다시 받는다."""
    res = ""
    for _ in range(3):
        res = fetch_once(date)
        if "FAIL" not in res:
            break
        time.sleep(3)
    return res


def fetch_once(date: str) -> str:
    assert re.fullmatch(r"20\d{6}", date), date
    dst = OUT / f"od_relevant_{date}.csv"
    if dst.exists():
        return f"{date} skip"
    OUT.mkdir(parents=True, exist_ok=True)
    z = OUT / f"_{date}.{os.getpid()}.zip.part"   # 다른 실행과 임시 파일이 겹치지 않게
    t = time.time()
    try:
        r = requests.post(URL, data={"infId": "OA-22300", "infSeq": "1", "seq": date[2:], "seqNo": ""},
                          headers={"Referer": REF}, stream=True, timeout=(15, 60))
        r.raise_for_status()
        with z.open("wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
        if not zipfile.is_zipfile(z):
            return f"{date} FAIL not-zip ({z.stat().st_size} bytes)"
        rows = total = 0
        tmp = OUT / f"od_relevant_{date}.{os.getpid()}.csv.part"
        with zipfile.ZipFile(z) as a, tmp.open("w", encoding="utf-8-sig", newline="") as o:
            name = next(n for n in a.namelist() if n.lower().endswith(".csv"))
            with a.open(name) as raw:
                # 날짜에 따라 CP949와 UTF-8이 섞인다. 첫 데이터 행의 한글까지 확인한다.
                sample = raw.readline() + raw.readline()
                raw.seek(0)
                try:
                    sample.decode("utf-8-sig")
                    encoding = "utf-8-sig"
                except UnicodeDecodeError:
                    encoding = "cp949"
                rd = csv.reader(io.TextIOWrapper(raw, encoding=encoding, newline=""))
                w = csv.writer(o)
                head = next(rd)
                head[0] = head[0].lstrip("\ufeff")
                assert head[:3] == ["o_admdong_cd", "d_admdong_cd", "st_time_cd"], head
                w.writerow(head)
                for row in rd:
                    total += 1
                    if row[0] in ORIGINS:
                        w.writerow(row); rows += 1
        if total < 100000 or rows == 0:
            tmp.unlink(missing_ok=True)
            return f"{date} FAIL rows={rows}/{total}"
        tmp.replace(dst)
        return f"{date} ok rows={rows}/{total} {time.time() - t:.0f}s"
    except Exception as ex:
        return f"{date} FAIL {type(ex).__name__}: {str(ex)[:120]}"
    finally:
        z.unlink(missing_ok=True)


if __name__ == "__main__":
    with ThreadPoolExecutor(int(os.environ.get('OD_PAR', '6'))) as ex:
        for line in ex.map(fetch, sys.argv[1:]):
            print(line, flush=True)
