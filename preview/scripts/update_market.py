"""Refresh the public-market snapshot. No API keys; preserve prior data on errors.
Only official FRED, TWSE and TAIFEX endpoints are queried.
"""
import csv, io, json, re, time, urllib.request, urllib.parse
from datetime import datetime, date, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PATH = Path(__file__).resolve().parents[1] / "data" / "market.json"
data = json.loads(PATH.read_text(encoding="utf-8"))
errors = []
changed = False
today = datetime.now(ZoneInfo("Asia/Taipei")).date()

def get(url, timeout=12):
    request = urllib.request.Request(url, headers={"User-Agent":"SisyphusMarketResearch/1.0 (public data reader)", "Accept":"*/*"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        raw=response.read(8_000_000)
    for encoding in ("utf-8-sig","cp950","big5"):
        try: return raw.decode(encoding)
        except UnicodeDecodeError: pass
    raise ValueError("Could not decode response")

def day(raw):
    s=str(raw).strip()
    p=re.fullmatch(r"(\d{2,4})[/-](\d{1,2})[/-](\d{1,2})",s)
    if p:
        y,m,d=map(int,p.groups()); return date(y+1911 if y<1911 else y,m,d).isoformat()
    if re.fullmatch(r"\d{8}",s): return date(int(s[:4]),int(s[4:6]),int(s[6:])).isoformat()
    if re.fullmatch(r"\d{7}",s): return date(int(s[:3])+1911,int(s[3:5]),int(s[5:])).isoformat()
    raise ValueError("Unexpected date: "+s[:40])

def number(v):
    return float(str(v).strip().replace(",","").replace("−","-"))

def merge_series(k, points):
    global changed
    if not points: raise ValueError("No valid observations")
    old=data["series"][k]["points"]
    if old and points[-1][0] < old[-1][0]: raise ValueError("Source has older data than snapshot")
    merged=dict(old); merged.update(points)
    new=sorted(merged.items())[-4100:]
    new=[list(r) for r in new]
    if new!=old: data["series"][k]["points"]=new; changed=True
    print(k,len(new),new[-1])

def fred(code,start):
    url="https://fred.stlouisfed.org/graph/fredgraph.csv?"+urllib.parse.urlencode({"id":code,"cosd":start.isoformat()})
    reader=csv.DictReader(io.StringIO(get(url)))
    if not reader.fieldnames or code not in reader.fieldnames: raise ValueError("Unexpected FRED column "+str(reader.fieldnames))
    out=[]
    datecol=reader.fieldnames[0]
    for row in reader:
        value=row.get(code)
        if value not in (None,"","."):
            out.append([day(row[datecol]),number(value)])
    return sorted(out)

def try_run(label, fn):
    try: fn()
    except Exception as exc:
        errors.append(label+": "+str(exc)[:160]); print("WARN",errors[-1])

for key,code in [("us2y","DGS2"),("us10y","DGS10"),("usvix","VIXCLS"),("fedLower","DFEDTARL"),("fedUpper","DFEDTARU"),("unrate","UNRATE")]:
    def update(k=key,c=code):
        points=fred(c,today-timedelta(days=3750))
        merge_series(k,points)
    try_run(code,update)

def month_back(s, count):
    d=date.fromisoformat(s); index=d.year*12+d.month-1-count
    return date(index//12,index%12+1,1).isoformat()

def cpi_update():
    raw=dict(fred("CPIAUCNS",today-timedelta(days=4150)))
    yoy=[[d,round((v/raw[month_back(d,12)]-1)*100,1)] for d,v in sorted(raw.items()) if month_back(d,12) in raw]
    merge_series("cpi",yoy)
    data["series"]["cpi"].update(source="BLS via FRED · CPIAUCNS（未季調，年增率）",url="https://fred.stlouisfed.org/series/CPIAUCNS")

def nfp_update():
    raw=dict(fred("PAYEMS",today-timedelta(days=3800)))
    change=[[d,round(v-raw[month_back(d,1)],0)] for d,v in sorted(raw.items()) if month_back(d,1) in raw]
    merge_series("nfp",change)
    data["series"]["nfp"].update(source="BLS via FRED · PAYEMS（月差，季調）",url="https://fred.stlouisfed.org/series/PAYEMS")

try_run("CPIAUCNS",cpi_update); try_run("PAYEMS",nfp_update)

def merge_rows(k, rows):
    global changed
    if not rows: raise ValueError("No matching rows")
    old=data.get(k,[])
    merged={r["date"]:r for r in old}
    for row in rows: merged[row["date"]]=row
    new=sorted(merged.values(),key=lambda r:r["date"])[-4100:]
    if new!=old: data[k]=new; changed=True
    print(k,len(new),new[-1]["date"])

def parse_twse(payload, expected):
    if payload.get("stat")!="OK":return None
    title=payload.get("title","")
    d=re.search(r"(\d{2,4})年(\d{1,2})月(\d{1,2})日",title)
    if not d: raise ValueError("TWSE report title lacks date")
    y,m,dd=map(int,d.groups()); actual=date(y+1911 if y<1911 else y,m,dd).isoformat()
    if actual!=expected.isoformat(): raise ValueError("TWSE returned different trading date")
    rows={str(r[0]).strip():number(r[-1]) for r in payload["data"] if len(r)>=4}
    foreign=next(v for k,v in rows.items() if "外資及陸資" in k and "自營商" in k)
    trust=rows["投信"]
    dealer=sum(v for k,v in rows.items() if k.startswith("自營商(") or k.startswith("自營商（"))
    total=rows["合計"]
    if abs(foreign+trust+dealer-total)>2: raise ValueError("TWSE total mismatch; check reporting scope")
    return dict(date=actual,foreign=foreign/1e8,trust=trust/1e8,dealer=dealer/1e8,own=sum(v for k,v in rows.items() if k.startswith("自營商") and '自行' in k)/1e8,hedge=sum(v for k,v in rows.items() if k.startswith("自營商") and '避險' in k)/1e8,total=total/1e8)

def twse_update():
    out=[]
    count=9
    failures=0
    for i in range(count+1):
        d=today-timedelta(days=i)
        if d.weekday()>=5:continue
        try:
            url="https://www.twse.com.tw/rwd/zh/fund/BFI82U?"+urllib.parse.urlencode({"type":"day","dayDate":d.strftime("%Y%m%d"),"response":"json"})
            payload=json.loads(get(url,9));row=parse_twse(payload,d)
            if row:out.append(row)
        except Exception as exc:
            failures+=1; print("TWSE",d,str(exc)[:100])
            if failures>=4: break
        time.sleep(.7)
    if failures:errors.append("TWSE: 部分日期未能取得，已保留原資料")
    merge_rows("flows",out)

try_run("TWSE BFI82U",twse_update)

# Open government CSVs. The CSV header names are published on data.gov.tw.
FUT="MarketDataOfMajorInstitutionalTradersDetailsOfFuturesContractsBytheDate"
OPT="MarketDataOfMajorInstitutionalTradersDetailsOfCallsAndPutsBytheDate"
def tai_csv(key):
    csv_url="https://www.taifex.com.tw/data_gov/taifex_open_data.asp?data_name="+key
    rows=list(csv.DictReader(io.StringIO(get(csv_url))))
    return [{str(k).strip():str(v).strip() for k,v in row.items() if k is not None} for row in rows]

def field(row,*names):
    for k in names:
        if k in row:return row[k]
    raise ValueError("Missing column "+str(names))

def tai_date(row): return day(field(row,"日期","交易日期","Date"))
def tai_identity(row): return field(row,"身份別","身分別","InstitutionalTraders","Identity")
def tai_name(row): return field(row,"商品名稱","契約名稱","ContractName","Contract")

def futures_update():
    per={}
    for r in tai_csv(FUT):
        if tai_name(r)!="臺股期貨":continue
        person={"外資":"foreign","外資及陸資":"foreign","投信":"trust","自營商":"dealer"}.get(tai_identity(r))
        if not person:continue
        dt=tai_date(r);per.setdefault(dt,{"date":dt})[person]=int(number(field(r,"多空未平倉口數淨額","NetOpenInterestVolume")))
        for prefix,suffix in [('多方','Long'),('空方','Short')]:
            if prefix+'未平倉口數' in r:per[dt][person+suffix]=int(number(r[prefix+'未平倉口數']))
    rows=[r for r in per.values() if all(k in r for k in ("foreign","trust","dealer"))]
    merge_rows("futures",rows)

def options_update():
    per={}
    for r in tai_csv(OPT):
        if tai_name(r)!="臺指選擇權" or tai_identity(r) not in ("外資","外資及陸資"):continue
        kind=field(r,"買賣權別","權別","CallPut")
        if kind in ("買權","Call","CALL"): label="Call"
        elif kind in ("賣權","Put","PUT"): label="Put"
        else:continue
        dt=tai_date(r); obj=per.setdefault(dt,{"date":dt})
        obj["buy"+label]=number(field(r,"買方未平倉契約金額(千元)","買方未平倉契約金額（千元）"))/100000
        obj["sell"+label]=number(field(r,"賣方未平倉契約金額(千元)","賣方未平倉契約金額（千元）"))/100000
    rows=[r for r in per.values() if all(k in r for k in ("buyCall","sellCall","buyPut","sellPut"))]
    merge_rows("options",rows)

try_run("TAIFEX futures",futures_update); try_run("TAIFEX options",options_update)
# Additional published series, keyed by observation period.
def extra(key,code,name,unit,yoy=False):
    raw=dict(fred(code,today-timedelta(days=4150)))
    points=[[d,round((v/raw[month_back(d,12)]-1)*100,2) if yoy else v]
            for d,v in sorted(raw.items()) if not yoy or month_back(d,12) in raw]
    if not points:raise ValueError(code)
    data['series'].setdefault(key,dict(name=name,unit=unit,source=code,url='https://fred.stlouisfed.org/series/'+code,points=[]))
    merge_series(key,points)

for spec in [('claims','ICSA','初領失業救濟金','人'),('core','CPILFENS','核心 CPI 年增','%',True),
             ('ppi','PPIFIS','最終需求 PPI 年增（季調）','%',True),
             ('pce','PCEPI','PCE 物價年增','%',True),('cpce','PCEPILFE','核心 PCE 年增','%',True),
             ('gdp','A191RL1Q225SBEA','實質 GDP 季增年率','%'),('yen','DEXJPUS','美元兌日圓','日圓'),
             ('twd','DEXTAUS','美元兌台幣','元'),('usd','DTWEXBGS','Fed 廣義美元指數','點')]:
    try_run(spec[1],lambda:extra(*spec))

def market_month(m):
    dt=month_back(today.isoformat(),m)
    payload=json.loads(get('https://www.twse.com.tw/rwd/zh/afterTrading/FMTQIK?response=json&date='+dt.replace('-',''),8))
    rows=[]
    for r in payload['data']:
        d=day(r[0])
        if d[:7]!=dt[:7] or d>today.isoformat():continue
        value,index=number(r[2])/1e8,number(r[4])
        if index>0 and value>0:rows.append(dict(date=d,amount=round(value,3),taiex=index))
    merge_rows('market',rows)

for m in range(1 if len(data.get('market',[]))>122 and today.day>7 else 2 if len(data.get('market',[]))>122 else 7):
    time.sleep(1)
    try_run('FMTQIK '+str(m),lambda:market_month(m))

import html
def cells(page):
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>',page,re.I|re.S):
        yield [re.sub(r'\s+','',html.unescape(re.sub(r'<[^>]+>','',v))) for v in
               re.findall(r'<td\b[^>]*>(.*?)</td>',row,re.I|re.S)]

def pcr():
    out=[]
    for r in cells(get('https://www.taifex.com.tw/cht/3/pcRatioExcel')):
        if len(r)!=7 or not re.fullmatch(r'\d{4}/\d+/\d+',r[0]):continue
        if number(r[5]) and abs(number(r[4])/number(r[5])*100-number(r[6]))<.011:
            out.append(dict(date=day(r[0]),pcr=number(r[6])))
    merge_rows('ratios',out)
try_run('PCR',pcr)

def report(key,d):
    endpoint='largeTraderFutQry' if key=='large' else 'futContractsDate'
    url='https://www.taifex.com.tw/cht/3/'+endpoint
    if d:url+='?'+urllib.parse.urlencode({'queryDate':d.replace('-','/'),'queryType':'1'})
    page=get(url,8)
    plain=re.sub(r'\s+','',html.unescape(re.sub(r'<[^>]*>','',page)))
    stamp=day(re.search(r'(\d{4}/\d{1,2}/\d{1,2})(?=.{0,45}契約名稱到期)' if key=='large' else r'日期[：:]?(\d{4}/\d+/\d+)',plain).group(1))
    if d and stamp!=d:raise ValueError('Unexpected report date')
    out={'date':stamp}
    lines=[[v for v in r if v] for r in cells(page)]
    for i,r in enumerate(lines):
        if not any('臺股期貨' in v or '台股期貨' in v for v in r):continue
        for part in lines[i:i+5]:
            if part!=r and any('期貨' in v for v in part):break
            if key=='large' and any('所有契約' in v for v in part) and len(part)>=10:
                a,b,c,e,oi=[int(number(re.split('[（(]',x)[0])) for x in part[-9::2]]
                if 0<=a<=b<=oi and 0<=c<=e<=oi and oi>0:
                    out.update(top5=a-c,top10=b-e,oi=oi)
                    break
            if key=='futures' and len(part)>=13:
                who=next((name for label,name in [('自營商','dealer'),('投信','trust'),('外資','foreign')] if any(label in x for x in part[:-12])),None)
                if who and number(part[-6])-number(part[-4])==number(part[-2]):out[who]=int(number(part[-2]))
                if len(out)==4:break
        if len(out)==4:break
    if len(out)!=4:raise ValueError('Report incomplete '+str([r[:4] for r in lines if any('股期貨' in x for x in r)][:2]))
    merge_rows(key,[out])

for k in ('large','futures'):
    if k=='large' or not data.get('futures'):try_run(k,lambda:report(k,None))
    known={r['date'] for r in data.get(k,[])}
    missing=[r['date'] for r in data['flows'][-25:] if r['date'] not in known]
    for dt in missing[::-1][:10]:
        time.sleep(1)
        try:report(k,dt)
        except Exception as exc:
            print('History pending',k,dt,exc)
            break
# Taiwan overview. A compact rolling archive avoids a per-symbol request loop.
import zlib,base64,math
from decimal import Decimal as Dec
def pack(o):
    return base64.b64encode(zlib.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode(),9)).decode()
def unpack(s):
    return json.loads(zlib.decompress(base64.b64decode(s))) if s else {}
def clean(s):
    return re.sub(r'\s+','',html.unescape(re.sub('<[^>]*>','',str(s))))
def num(s):
    v=number(clean(s))
    if not math.isfinite(v):raise ValueError('Nonfinite')
    return v
def tick(p):
    return next(v for t,v in [(10,1),(50,5),(100,10),(500,50),(1000,100),(float('inf'),500)] if p<t)
def price(code,name,close,delta,volume):
    # Ordinary stock limit prices rounded inward to the permitted tick.
    c=round(num(close)*100);base=c-round(num(delta)*100)
    if min(base,c)<=0:raise ValueError('Invalid quote')
    up=tick(base*11/1000);dn=tick(base*9/1000)
    upper=max(base+tick(base/100),base*11//(10*up)*up)
    lower=min(base-tick((base-1)/100),((base*9+10*dn-1)//(10*dn))*dn)
    side=(1 if c==upper else -1 if c==lower else 0) if ordinary(code) and '-DR' not in name else 0
    return [clean(name),c/100,round((c/base-1)*100,3),round(num(volume)/1000,3),side]
def ordinary(code):return bool(re.fullmatch('[1-9][0-9]{3}',code))
def symbol(code):return ordinary(code) or bool(re.fullmatch('00[0-9]{2,4}[A-Z]?',code))
def tw(path,d,**params):
    time.sleep(1.2)
    url='https://www.twse.com.tw/rwd/zh/'+path+'?'+urllib.parse.urlencode(dict(date=d.replace('-',''),response='json',**params))
    obj=json.loads(get(url,28 if path.endswith("MARGN") else 14))
    tabs=obj.get('tables') or [obj]
    dt=obj.get('date','')
    roc=str(int(d[:4])-1911)+'年'+d[5:7]+'月'+d[8:]+'日'
    if obj.get('stat')!='OK' or (day(dt)!=d if dt else roc not in str(obj)[:900]):
        raise ValueError('No confirmed '+path+' '+d)
    return tabs
def table_for(tabs,word):
    for t in tabs:
        if word in ''.join(t.get('fields',[])):return t['data']
    raise ValueError(word+' not in '+str([t.get('fields',[])[:4] for t in tabs])[:125])
def browse(d):
    tabs=tw('afterTrading/MI_INDEX',d,type='ALLBUT0999')
    breadth=[]
    for t in tabs:
        for r in t.get('data',[]):
            if len(r)==3 and ('上漲' in r[0] or '下跌' in r[0] or '持平' in r[0]):
                breadth.extend(map(int,re.findall('[0-9]+',clean(r[2]).replace(',',''))))
    if len(breadth)!=5:raise ValueError('Breadth '+str(breadth))
    q={}
    for r in table_for(tabs,'收盤價'):
        code=clean(r[0])
        if not symbol(code):continue
        sign=clean(r[9])
        if sign not in ('+','-','','−','＋','－'):continue
        try:q[code]=price(code,r[1],r[8],num(r[10])*(-1 if sign in ('-','−','－') else 1),r[2])
        except ValueError:continue
    if len(q)<600:raise ValueError('Few quotes '+str(len(q)))
    return dict(date=d,counts=breadth,quotes=q)
def institutions(d):
    t=tw('fund/T86',d,selectType='ALLBUT0999')[0]
    f=t['fields']
    cols=[next(i for i,x in enumerate(f) if x.startswith(p) and '買賣超股數' in x) for p in ['外陸資','投信','自營商','三大法人']]
    return {clean(r[0]):[int(num(r[i])) for i in cols] for r in t['data'] if symbol(clean(r[0]))}
def margin(d,full):
    tabs=tw('marginTrading/MI_MARGN',d,selectType='ALL' if full else 'MS')
    rr=next(t['data'] for t in tabs if len(t.get('data',[]))==3 and '融資' in str(t['data'][0][0]))
    a,b,c=rr
    if '融券' not in b[0] or '金額' not in c[0]:raise ValueError('Credit order')
    cur,old=num(c[5])/1e5,num(c[4])/1e5
    summary=dict(date=d,balance=cur,change=round(cur-old,5),long=num(a[5]),short=num(b[5]),dl=num(a[5])-num(a[4]),ds=num(b[5])-num(b[4]))
    if full:
        movers={}
        for t in tabs:
            if len(t.get('data',[]))<100:continue
            for r in t['data']:
                if not ordinary(clean(r[0])) or len(r)<13:continue
                try:movers[clean(r[0])]=[clean(r[1]),int(num(r[6])-num(r[5])),int(num(r[12])-num(r[11]))]
                except ValueError:continue
        if movers:summary['leaders']=[max([[i,*r] for i,r in movers.items()],key=lambda r:r[j]*sign) for j in (2,3) for sign in (1,-1)]
    return summary
def micro():
    page=get('https://www.taifex.com.tw/cht/3/futDailyMarketExcel?commodity_id=TMF')
    d=day(re.search(r'日期[：:]?(\d{4}/\d+/\d+)',clean(page)).group(1))
    for r in cells(page):
        if len(r)>=8 and r[0]=='TMF' and re.fullmatch('[0-9]{6}',r[1]) and '%' in r[7]:
            # TAIFEX may supply both a direction marker and a signed value.
            raw=r[7].replace('−','-')
            v=num(raw.replace('▲','').replace('▼','').replace('%',''))
            if '▼' in raw:v=-abs(v)
            if abs(v)<=11:return dict(date=d,contract=r[1],pct=v,close=num(r[5]))
    raise ValueError('TMF missing')
def targets():
    rows=cells(get('https://www.taifex.com.tw/cht/2/stockLists'))
    ids=sorted({r[2] for r in rows if len(r)>4 and symbol(r[2]) and ('●' in r[4] or '股票期貨標的' in r[4])})
    if len(ids)<50:raise ValueError('Stock futures list '+str(len(ids)))
    return ids
def otc(d,kind):
    suffix=('aftertrading/DAILY_CLOSE_quotes/stk_quote_result.php?l=zh-tw&o=data' if kind=='quotes'
            else '3insti/DAILY_TradE/3itrade_hedge_result.php?l=zh-tw&o=data&se=EW&t=D')
    page=get('https://www.tpex.org.tw/web/stock/'+suffix,28)
    out={}
    for row in csv.reader(io.StringIO(page)):
        r=[v.strip(' ="') for v in row]
        if len(r)<10 or not symbol(r[1]):continue
        try:
            if day(r[0])!=d:continue
            k=r[1]
            if kind=='quotes':
                out[k]=price(k,r[2],r[3],r[4],r[9])
            elif len(r)>=25:
                vals=[int(num(r[i])) for i in [5,14,23,24]]
                if sum(vals[:3])==vals[-1]:out[k]=vals
        except ValueError:continue
    if len(out)<300:raise ValueError('TPEx '+str(len(out))+' '+page[:110])
    return out

def overview_update():
    global changed
    before=data.get('twOverview',{})
    o=dict(before)
    days=[r['date'] for r in data['market'][-62:]]
    d=days[-1]
    def assign(k,fn):
        v=fn()
        if v:o[k]=v
    try_run('TWSE prices',lambda:assign('listed',lambda:browse(d)))
    try_run('TMF',lambda:assign('micro',micro))
    try_run('Stock futures',lambda:assign('targets',targets))
    try_run('TPEx quotes',lambda:assign('otc',lambda:dict(date=d,quotes=otc(d,'quotes'))))
    archive=unpack(o.get('archive'))
    for src,fn in [('TW',institutions),('OT',lambda dt:otc(dt,'flows'))]:
        hist=archive.setdefault(src,{})
        for dt in ([d]+[x for x in reversed(days[-30:-1]) if x not in hist])[:(1 if src=="OT" else 31)]:
            try:
                records=fn(dt)
                if len(records)<350:raise ValueError('Few symbols')
                hist[dt]=records
            except Exception as exc:
                errors.append(src+' '+dt+' '+str(exc)[:130])
                print(errors[-1]);break
        archive[src]={x:hist[x] for x in days[-30:] if x in hist}
    o['archive']=pack(archive)
    if o.get('micro',{}).get('date')==d and o.get('listed',{}).get('date')==d:
        lamps=dict(o.get('inputs',{}));lamps[d]=[o['micro']['pct'],*o['listed']['counts'][::2][:2]]
        o['inputs']={k:lamps[k] for k in days if k in lamps}
    o['tradingDays']=days
    margins={r['date']:r for r in o.get('credit',[])}
    for dt in [d]+[x for x in reversed(days[-31:-1]) if x not in margins]:
        try:margins[dt]=margin(dt,dt==d)
        except Exception as exc:
            errors.append('Margin '+dt+' '+str(exc)[:110])
            if dt==d:
                try:
                    margins[dt]=margin(dt,False)
                    continue
                except Exception:pass
            break
    o['credit']=[margins[x] for x in sorted(margins)[-250:]]
    print('Overview',d,{k:len(v) for k,v in archive.items()},len(margins))
    if o!=before:data['twOverview']=o;changed=True

try_run('TW overview',overview_update)

if changed:
    data["status"]="refreshed"
    data["generatedAt"]=datetime.now(timezone.utc).isoformat(timespec="seconds")
data["errors"]=errors
PATH.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':'))+"\n",encoding="utf-8")
print("Data changed:",changed,"errors:",len(errors))
