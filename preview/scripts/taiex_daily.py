"""Daily TAIEX OHLC and market turnover in NT$100M, from two TWSE monthly reports."""
import datetime as dt
import json
import math
import time
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

FILE = Path(__file__).resolve().parents[1] / 'data' / 'taiex.json'
BASE = 'https://www.twse.com.tw/rwd/zh/'

def value(x):
    v = float(str(x).replace(',', ''))
    if not math.isfinite(v) or v <= 0:
        raise ValueError('Invalid price or amount')
    return v

def report(name, month):
    url = BASE + name + '?date=' + month.replace('-', '') + '01&response=json'
    time.sleep(1.3)
    req = Request(url, headers={'User-Agent':'SisyphusMarketResearch/1.0 (public data reader)'})
    with urlopen(req, timeout=12) as resp:
        result = json.loads(resp.read().decode('utf-8-sig'))
    if result.get('stat') != 'OK' or not result.get('data'):
        raise ValueError('No published data')
    return result['data']

def parse(month, bars, turnover, today):
    amounts = {r[0]: (round(value(r[2])/1e8, 3), value(r[4])) for r in turnover}
    output = []
    for r in bars:
        y,m,d = map(int, r[0].split('/'))
        date = dt.date(y+1911 if y<1911 else y,m,d).isoformat()
        if date[:7] != month or date > today or r[0] not in amounts:
            continue
        o,h,l,c = map(value,r[1:5])
        amount,close = amounts[r[0]]
        if not l <= min(o,c) <= max(o,c) <= h or close != c:
            raise ValueError('OHLC or close mismatch: '+date)
        output.append([date,o,h,l,c,amount])
    if not output:
        raise ValueError('No matching sessions')
    return output

def refresh(path=FILE):
    now = dt.datetime.now(ZoneInfo('Asia/Taipei')).date()
    old = json.loads(path.read_text()) if path.exists() else []
    rows = {r[0]:r for r in old}
    months = set(d[:7] for d in rows)
    failed = []
    for offset in range(27):
        year,month = divmod(now.year*12+now.month-1-offset,12)
        key = f'{year}-{month+1:02}'
        if offset>1 and key in months:
            continue
        try:
            daily = parse(key, report('TAIEX/MI_5MINS_HIST',key),
                          report('afterTrading/FMTQIK',key), now.isoformat())
            rows.update({r[0]:r for r in daily})
            print(key, len(daily), flush=True)
        except Exception as exc:
            print('::warning::'+key+' '+str(exc)[:120], flush=True)
            failed.append(key)
            if len(failed)>=4:
                break
    # Stop at the first missing month; never bridge a gap with a moving average.
    keep = []
    prev = None
    for date in sorted(rows,reverse=True):
        cur = int(date[:4])*12+int(date[5:7])
        if prev is not None and prev-cur>1:
            break
        keep.append(rows[date])
        prev = cur
    result = keep[::-1]
    if not result or len(result)<len(old):
        raise ValueError('Preserving prior series')
    if result!=old:
        path.write_text(json.dumps(result,separators=(',',':'))+'\n')
    print(len(result), result[0][0], result[-1][0])

if __name__ == '__main__':
    refresh()
