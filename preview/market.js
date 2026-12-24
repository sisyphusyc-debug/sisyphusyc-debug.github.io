// Sisyphus Market Lab · shared by the home page and full screen view
(()=>{
'use strict';
const $=id=>document.getElementById(id),root=document.querySelector('.lab-main'),head=root.querySelector('.lab-heading');
head.querySelector('p:last-child').textContent='V4.0　／　總經動向　·　利率政策　·　市場反應';
root.replaceChildren(head);
const area=document.createElement('div');area.id='v4';root.append(area);
const style=document.createElement('style');
style.textContent=`
#v4{font:15px/1.65 Arial,"Microsoft JhengHei",sans-serif;color:#ecf3ff;font-variant-numeric:tabular-nums;letter-spacing:0;text-align:left;min-width:0}
#v4 *{box-sizing:border-box}#v4 a{color:#85ccff;text-decoration:none}#v4 a:hover{text-decoration:underline}
#v4 .vrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0}
#v4 button{font:inherit;font-size:14px;cursor:pointer;padding:6px 13px;background:#0e141d;color:#b3c3d6;border:1px solid #263546;border-radius:7px;text-align:left}
#v4 button:hover,#v4 button[aria-pressed=true]{color:#9bdfff;border-color:#57bbfa;background:#102638}
#v4 .countries button{flex:1;font-size:clamp(17px,2vw,22px);padding:15px 4%;font-weight:700}
#v4 .countries button[aria-pressed=true]{color:#07131e;background:#86d4ff}
#v4 .tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(192px,46%),1fr));margin:16px 0}
#v4 .tiles>*{padding:14px;min-width:0;background:#0b1017;border:1px solid #202d3a;border-radius:10px}
#v4 strong{display:block;font:600 clamp(19px,2vw,26px)/1.5 Arial,sans-serif;color:white;overflow-wrap:anywhere}
#v4 .box{background:#090e15;border:1px solid #202c39;border-radius:12px;padding:clamp(12px,2vw,24px);margin:16px 0}
#v4 h3{font:bold 19px/1.5 "Microsoft JhengHei",sans-serif;color:#f4f8ff;margin:0 0 9px;letter-spacing:.3px}
#v4 small,#v4 .note{display:block;color:#99acbf;font:13px/1.85 Arial,"Microsoft JhengHei",sans-serif}
#v4 .warn{color:#ffd280}#v4 .pos{color:#ff8d92}#v4 .neg{color:#55dfb4}
#v4 .scroll{overflow:auto;max-height:480px;margin:12px 0}
#v4 table{border-collapse:separate;border-spacing:0;width:100%;font-size:14px;min-width:0}
#v4 th,#v4 td{padding:10px 13px;text-align:right;white-space:nowrap;border:0;border-bottom:1px solid #1c2938}
#v4 th{position:sticky;top:0;color:#a2b7cc;background:#111c29;z-index:2}
#v4 tr>*:first-child{position:sticky;left:0;text-align:left;background:#101a25;z-index:1}
#v4 th:first-child{z-index:3}#v4 tr:hover td{box-shadow:inset 0 0 0 40px #92cfff13}
#v4 svg{width:100%;display:block;overflow:visible;touch-action:pan-y}
#v4 summary{cursor:pointer;color:#92cfff;margin:14px 0}
#v4 .tip{font-size:14px;min-height:30px;margin:6px 0;color:#d6e7fa}
#v4 .dot{color:#7ccfff;font-size:12px;letter-spacing:2px}
@media(max-width:550px){#v4 .tiles>*{padding:9px}#v4 button{padding:6px 9px}#v4 .tiles small{font-size:12px}#v4 .tiles strong{font-size:18px}#v4 td,#v4 th{padding:9px}}
`;
document.head.append(style);
const fmt=(x,n=2)=>Number.isFinite(x)?x.toLocaleString('zh-TW',{maximumFractionDigits:n}):'—',
signed=x=>(x>0?'+':'')+fmt(x),tone=x=>x>0?'pos':x<0?'neg':'',
link=(u,t)=>`<a href="${u}" target="_blank" rel="noopener">${t} ↗</a>`,
box=(title,body)=>`<div class="box"><h3>${title}</h3>${body}</div>`,
note=t=>`<small>${t}</small>`,
table=(h,rows)=>`<div class="scroll"><table><thead><tr>${h.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`,
btn=(k,v,t,on)=>`<button data-act="${k}" data-val="${v}" aria-pressed="${on}">${t}</button>`,
group=(k,items,active,cls='')=>`<div class="vrow ${cls}">${items.map(([v,t])=>btn(k,v,t,String(active)===String(v))).join('')}</div>`,
choices=(k,ns,a)=>group(k,ns.map(n=>[n,n+' 日']),a),
colors=['#75cbff','#ffc56c','#bc9dff','#64e4bd','#ff8498'],
fed='https://www.federalreserve.gov/monetarypolicy/',fx='https://www.taifex.com.tw/cht/3/',se='https://www.twse.com.tw/zh/',
tabs=[['經濟數據','Fed 與點陣圖','美債與利差','匯率與波動','事件日曆'],['籌碼總覽','法人趨勢','期現四象限','期貨與選擇權','台灣總經']];
let D,S,dates,rows,plots,country=0,tab=0,key='',months=12,period=5,trail=10,look=60,selected=['top5','top10','tx','taiex'];
const points=k=>S[k]?.points||[],latest=k=>points(k).at(-1)?.[1],diff=(k,n=1)=>latest(k)-points(k).at(-1-n)?.[1];
function prepare(){
 S={...D.series};
 const two=new Map(points('us2y'));
 S.spread={name:'10Y − 2Y 利差',unit:'bp',url:S.us10y.url,points:points('us10y').filter(([d])=>two.has(d)).map(([d,v])=>[d,Math.round((v-two.get(d))*100)])};
 const fields=[
 ['market','amount','成交金額','億',se+'trading/historical/fmtqik.html'],['market','taiex','加權指數','點',se+'trading/historical/fmtqik.html'],
 ...['外資','投信','自營商','三大法人合計'].map((n,i)=>['flows',['foreign','trust','dealer','total'][i],n,'億',se+'trading/foreign/bfi82u.html']),
 ...['外資 TX','投信 TX','自營商 TX'].map((n,i)=>['futures',['foreign','trust','dealer'][i],n+' 淨留倉','口',fx+'futContractsDate',['tx','tt','td'][i]]),
 ...['前五大淨留倉','前十大淨留倉','全市場未平倉'].map((n,i)=>['large',['top5','top10','oi'][i],n,'口',fx+'largeTraderFutQry']),
 ['ratios','pcr','未平倉 PCR','%',fx+'pcRatioExcel'],
 ...['買進買權','賣出買權','買進賣權','賣出賣權'].map((n,i)=>['options',['buyCall','sellCall','buyPut','sellPut'][i],'外資 '+n,'億',fx+'callsAndPutsDate'])];
 rows={};
 for(const [src,col,name,unit,url,k=col] of fields){
 const a=(D[src]||[]).filter(r=>Number.isFinite(r[col])).map(r=>[r.date,r[col]]);
 S[k]={name,unit,url,points:a};for(const [d,v] of a)(rows[d]??={})[k]=v;
 }
 dates=Object.keys(rows).sort();
}
function tile(k){
 const s=S[k],a=points(k),v=latest(k),c=diff(k),d=a.at(-1)?.[0];
 if(!s||!d)return '';
 const age=(Date.now()-Date.parse(d))/86400000;
 return btn('key',k,`${s.name}<strong>${fmt(v,k==='twd'?3:2)} <span style="font-size:14px">${s.unit}</span></strong>${note(d+(age>(k==='gdp'?190:['cpi','core','ppi','pce','cpce','nfp','unrate'].includes(k)?80:k==='claims'?20:8)?' · 資料較舊':'')+(k==='twvix'?' · 非自動更新':''))}${Number.isFinite(c)?`<small>前值 ${fmt(a.at(-2)[1])}　<span class="${tone(c)}">${signed(c)}${s.unit==='%'?' pp':''}</span></small>`:''}`,key===k)
}
function plot(series,base=null,xy=false){
 const id='graph'+plots.length;plots.push([id,series,base,xy]);
 return `<div id="${id}"></div>`;
}
function draw([id,series,base,xy]){
 const el=$(id),W=Math.max(265,el.clientWidth),H=280,left=W<480?54:76,right=W-14,top=21,bottom=244;
 const data=series.filter(s=>s[1].length);
 if(!data.length){el.innerHTML=note('尚無符合日期的資料');return}
 const all=data.flatMap(s=>s[1]),X=p=>xy?p[0]:Date.parse(p[0]),xs=all.map(X),ys=all.map(p=>p[1]);
 if(base!==null)ys.push(base);
 let lo=Math.min(...ys),hi=Math.max(...ys),from=Math.min(...xs),to=Math.max(...xs);
 if(xy){hi=Math.max(1,hi,-lo)*1.15;lo=-hi;to=Math.max(1,to,-from)*1.15;from=-to}
 if(lo===hi){lo--;hi++}
 const x=v=>left+(right-left)*(v-from)/(to-from||1),y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo),
 line=(a,b,c,d,col='#233142')=>`<path d="M${a} ${b}L${c} ${d}" stroke="${col}"/>`,
 label=(a,b,t,anchor='start')=>`<text x="${a}" y="${b}" fill="#a2b6cd" text-anchor="${anchor}" font-size="11">${t}</text>`;
 let svg='';
 for(let i=0;i<=4;i++){let v=lo+(hi-lo)*i/4;svg+=line(left,y(v),right,y(v))+label(left-6,y(v)+4,fmt(v),'end')}
 if(base!==null)svg+=line(left,y(base),right,y(base),'#b0bed2');
 if(xy){
 svg+=line(x(0),top,x(0),bottom,'#b0bed2');
 for(const [i,t] of ['現賣 · 期增','現買 · 期增','現賣 · 期減','現買 · 期減'].entries())svg+=label(i%2?right:left,i<2?13:239,t,i%2?'end':'start');
 }
 for(let i=0;i<=(W<560?2:4);i++){
 const n=W<560?2:4,v=from+(to-from)*i/n;
 if(i&&from===to)break;
 svg+=label(x(v),268,xy?fmt(v,0):new Date(v).toISOString().slice(0,10),!i?'start':i===n?'end':'middle')
 }
 data.forEach(([name,a],j)=>{
 let col=colors[j],coords=a.map(p=>x(X(p)).toFixed(1)+','+y(p[1]).toFixed(1));
 svg+=`<polyline points="${coords.join(' ')}" fill="none" stroke="${col}" stroke-width="${xy?1:2}" opacity="${xy?.52:1}"/>`;
 a.forEach((p,i)=>{if(xy||i===a.length-1||a.length<25)svg+=`<circle cx="${x(X(p))}" cy="${y(p[1])}" r="${xy?(i===a.length-1?7:4):3}" fill="${xy&&i===a.length-1?'#ffd477':col}"/>`})
 });
 el.innerHTML=`<div class="vrow">${data.map(([n],i)=>`<span style="color:${colors[i]}">● ${n}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${data.map(a=>a[0]).join('、')}">${svg}<path stroke="#eee9" stroke-dasharray="3 4"/></svg><div class="tip"></div>`;
 const chart=el.querySelector('svg'),tip=el.querySelector('.tip');
 function show(p){
 tip.textContent=xy?p[2]+'　現貨 '+signed(p[0])+' 億　期貨變化 '+signed(p[1])+' 口':p[0]+'　'+data.map(([n,a])=>n+' '+fmt(a.find(q=>q[0]===p[0])?.[1],3)).join('　');
 chart.lastElementChild.setAttribute('d',`M${x(X(p))} ${top}V${bottom}`);
 }
 show(xy?all.at(-1):all.find(p=>X(p)===to));
 chart.onpointermove=e=>{let r=chart.getBoundingClientRect(),dist=p=>Math.hypot(x(X(p))-(e.clientX-r.left)*W/r.width,xy?y(p[1])-(e.clientY-r.top)*H/r.height:0);show(all.reduce((p,q)=>dist(p)<dist(q)?p:q))};
}

function explore(keys,compare=[]){
 const valid=keys.filter(k=>points(k).length);
 if(!valid.length)return note('尚未取得資料');
 if(!valid.includes(key))key=valid[0];
 const s=S[key],last=points(key).at(-1),cut=new Date(last[0]);cut.setUTCMonth(cut.getUTCMonth()-months);
 const range=k=>points(k).filter(p=>!months||Date.parse(p[0])>=+cut);
 const list=compare.includes(key)?[key,...compare.filter(k=>k!==key&&S[k])]:[key];
 const start=new Date(last[0]);start.setUTCFullYear(start.getUTCFullYear()-look);
 const a=range(key),sample=look<10?points(key).filter(p=>Date.parse(p[0])>=+start):points(key).slice(-look),enough=look<10?Date.parse(points(key)[0][0])<=+start:sample.length>=look,pct=100*sample.filter(p=>p[1]<=last[1]).length/sample.length;
 return '<div class="tiles">'+valid.map(tile).join('')+'</div>'+box(s.name+'　·　'+s.unit,
 group('months',[[3,'3M'],[6,'6M'],[12,'1Y'],[36,'3Y'],[60,'5Y'],[120,'10Y'],[0,'全部']],months)+
 plot(list.map(k=>[S[k].name,range(k)]),['spread','nfp','foreign','trust','dealer','total','tx','tt','td','top5','top10'].includes(key)?0:key==='pcr'?100:null)+
 note(`${a[0][0]} 至 ${last[0]}　·　${a.length} 筆　·　${link(s.url,'資料來源')}　${['cpi','nfp','core','ppi','unrate','pce','cpce','gdp'].includes(key)?'日期為統計期起日，數值可能修訂。':''}`)+
 group('look',[60,120,250,3,5].map(n=>[n,n+(n<10?' 年':' 筆')]),look)+
 note(`近 ${sample.length} 筆　低 ${fmt(Math.min(...sample.map(p=>p[1])))}　高 ${fmt(Math.max(...sample.map(p=>p[1])))}　${!enough?'樣本未滿，暫不計算百分位':'小於或等於現值的比例 '+fmt(pct,1)+'%'}`)+
 '<details><summary>檢視區間明細</summary>'+table(['觀測日',s.name+' ('+s.unit+')'],a.slice().reverse().map(([d,v])=>[d,fmt(v,4)]))+'</details>')
}
function usa(){
 if(tab===0)return link('https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/','ISM 採購經理人報告')+'　'+link('https://www.conference-board.org/topics/consumer-confidence/','美國消費者信心指數')+explore(['unrate','nfp','claims','cpi','core','ppi','pce','cpce','gdp'],['cpi','core','ppi','pce','cpce'])+note('初領為週資料，非農為季調後月增減。CPI 採未季調指數，PPI 與 PCE 採季調指數計算年增率。pp 代表百分點。');
 if(tab===1){
 const lower=new Map(points('fedLower')),changes=points('fedUpper').filter(([d,v],i,a)=>i&&lower.has(d)&&v!==a[i-1][1]).reverse();
 const dots=[[4.875,0,8,1,0,0],[4.625,0,9,3,0,0],[4.375,0,0,2,0,0],[4.125,18,0,5,2,0],[4,0,0,0,0,1],[3.875,0,0,5,6,2],[3.625,0,1,1,4,3],[3.5,0,0,0,0,3],[3.375,0,0,0,3,3],[3.25,0,0,0,0,2],[3.125,0,0,0,2,1],[3,0,0,0,0,3]];
 const hdr=['利率 %','2026','2027','2028','2029','長期'];
 return box('聯邦基金利率目標區間　'+fmt(latest('fedLower'))+'% – '+fmt(latest('fedUpper'))+'%',
 link(fed+'fomccalendars.htm','FOMC 聲明、會議紀錄與日程')+'　'+link('https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html','CME FedWatch 升降息機率')+note('機率請至 CME 查看。下表為參與者對適當利率的評估，並非市場機率。'))+
 box('FOMC 點陣圖　／　2026.12.09',note('非自動更新　·　每點代表一位參與者的年末或長期利率預測，空白列已省略。')+
 table(hdr,[['12 月中位數','4.1','4.6','4.1','3.6','3.4'],['9 月中位數','4.1','4.1','3.9','3.6','3.2'],...dots.map(([v,...a])=>[v.toFixed(3),...a.map(n=>n?'<span class="dot">'+'●'.repeat(n)+'</span> '+n:'')])])+link(fed+'fomcprojtabl20261209.htm','聯準會經濟預測摘要'))+
 explore(['fedUpper','fedLower','us2y'],['fedUpper','fedLower','us2y'])+
 box('歷次目標利率變動',table(['生效日','下限','上限','變動 bp'],changes.map(([d,v],i)=>[d,fmt(lower.get(d))+'%',fmt(v)+'%',signed((v-(changes[i+1]?.[1]??points('fedUpper')[0][1]))*100)])))
 }
 if(tab===2)return box('殖利率曲線　／　'+(latest('spread')<0?'倒掛':latest('spread')===0?'持平':'正斜率'),note('同日 10 年期減 2 年期。1 bp 為 0.01 個百分點，變化按各序列觀測筆數計算。')+table(['美債','最新日期','5 筆 Δ bp','20 筆 Δ bp','60 筆 Δ bp'],['us2y','us10y','spread'].map(k=>[S[k].name,points(k).at(-1)[0],...[5,20,60].map(n=>signed(Math.round(diff(k,n)*(k==='spread'?1:100))))])))+explore(['us10y','us2y','spread'],['us10y','us2y']);
 if(tab===3)return note('廣義美元指數為 Fed 貿易加權指數，與 ICE DXY 的幣別及權重不同。匯率顯示 1 美元可兌換的當地貨幣。')+explore(['usd','yen','twd','usvix']);
 return box('重要事件　／　非自動更新',table(['日期','美東時間','事件'],D.events.map(e=>[e.date,e.time,link(e.url,e.name)]))+link(fed+'fomccalendars.htm','聯準會日程')+'　'+link('https://www.bls.gov/schedule/','美國勞工統計局日程'))
}
function macro(){
 const mof='https://www.mof.gov.tw/singlehtml/384fb3077bb349ea973e7fc6f13b6974?cntId=';
 return note('官方發布快照 · 非自動更新　／　各指標依發布月份列示')+
 box('景氣與製造業', '<div class="tiles"><div>景氣對策信號<strong class="pos">● 紅燈　40 分</strong>'+note('2026.10　9 月為 41 分')+link('https://www.ndc.gov.tw/nc_14813_40725','國發會')+'</div><div>製造業 PMI · 季調<strong>58.6%</strong>'+note('2026.11　10 月為 62.5% · 高於 50% 為擴張')+link('https://www.cier.edu.tw/eco_cat/pmi-ch/','中經院')+'</div></div>'+plot([['製造業 PMI %',[['2026-10-01',62.5],['2026-11-01',58.6]]]],50))+
 box('海關進出口　／　億美元',table(['財政部初估','出口','年增','進口','年增','出超'],[[link(mof+'718d8f98a9444e04a7bdf995b5f44169','2026.11'),927.3,'44.8%',768.4,'59.9%',158.9],[link(mof+'f9fc5a222a1148e6b642c711a7b507fb','2026.10'),967.6,'58.9%',688.9,'75.1%',278.7]])+note('出超按表中金額相減。'))+
 box('實質 GDP　／　成長與預測',table(['期間','統計性質','年增率','季增年率'],[['2026 Q3','初步統計','14.39%','11.94%'],['2026 全年','預測','13.28%','—'],['2027 全年','預測','6.51%','—']])+link('https://www.stat.gov.tw/Point.aspx?n=3580&sid=t.1&sms=11480','主計總處 · 2026.11.27'))
}

const cash=['foreign','trust','dealer','total'],inst=['tx','tt','td','top5','top10','oi','pcr','buyCall','sellCall','buyPut','sellPut'];
function overview(){
 const cols=['taiex','amount',...cash,'tx','top5','top10','pcr','oi'];
 const days=dates.filter(d=>cols.some(k=>k in rows[d])).slice(-60).reverse();
 const max=Object.fromEntries(cols.map(k=>[k,Math.max(1,...days.map(d=>Math.abs(rows[d][k]||0)))]));
 const heat=table(['日期',...cols.map(k=>S[k].name)],days.map(d=>[d,...cols.map(k=>{
 const v=rows[d][k];if(!Number.isFinite(v))return '—';
 if(![...cash,'tx','top5','top10'].includes(k))return fmt(v);
 return `<span class="${tone(v)}" style="display:block;margin:-9px -12px;padding:9px 12px;background:rgba(${v>=0?'250,81,94':'22,199,154'},${.32*Math.abs(v)/max[k]})">${signed(v)}</span>`
 })]));
 return box('每日籌碼　／　近 60 個觀測日',note('現貨單位為億元，期貨為口，PCR 為百分比。紅色為正、綠色為負，各欄顏色越深代表絕對值越大。可左右捲動。')+heat+note('TX 為外資臺股期貨淨未平倉。前五大及前十大採所有契約買方減賣方，含小型與微型折算。未公布或尚未累積的欄位以 — 顯示。'))+explore(['taiex','amount','foreign','tx','pcr','twvix'])
}
function flow(){
 const a=D.flows.slice(-period);
 const stats=cash.map(k=>{
 const v=a.reduce((sum,r)=>sum+r[k],0),b=points(k).slice().reverse(),sign=Math.sign(b[0]?.[1]);let n=0;
 for(const p of b){if(!sign||Math.sign(p[1])!==sign)break;n++}
 return `<div>${S[k].name}<strong class="${tone(v)}">${signed(v)}</strong>${note(sign?'連續'+n+' 筆'+(sign>0?'買超':'賣超'):'持平')}</div>`
 });
 const price=a.filter(r=>rows[r.date].taiex).map(r=>[r.date,rows[r.date].taiex]);
 const cumulative=cash.map(k=>{let sum=0;return [S[k].name,a.map(r=>[r.date,sum+=r[k]])]});
 return box('三大法人累計買賣超　／　億元',choices('period',[1,5,10,20,60,120],period)+note(`${a[0]?.date} 至 ${a.at(-1)?.date}　·　實有 ${a.length} 筆${a.length<period?'，未滿所選區間':''}　·　連續筆數按全部已收錄資料計算`)+'<div class="tiles">'+stats.join('')+'</div>'+plot(cumulative,0)+plot([['同期加權指數 · 點',price]])+(price.length>1?note('同期間相對走勢 · 各線以區間最低為 0、最高為 100，僅比較方向。')+plot([cumulative[0],['加權指數',price]].map(([n,p])=>{const v=p.map(r=>r[1]),l=Math.min(...v),h=Math.max(...v);return [n,h>l?p.map(([d,x])=>[d,100*(x-l)/(h-l)]):[]]})):''))+explore(cash)
}
function scatter(){
 const a=points('tx'),pairs=[];
 a.slice(1).forEach(([d,v],i)=>{
 const prev=a[i][0],j=dates.indexOf(d);
 if(Number.isFinite(rows[d].foreign)&&dates[j-1]===prev)pairs.push([rows[d].foreign,v-a[i][1],d])
 });
 const q=pairs.slice(-trail);
 return box('外資現貨與期貨　／　四象限',choices('trail',[5,10,20],trail)+note('橫軸為上市現貨買賣超（億元），縱軸為 TX 淨留倉較前一交易日變化（口）。黃點是最近一筆。期增可能來自空單回補。')+plot([['外資期現軌跡 · '+q.length+' 筆',q]],0,true)+table(['日期','現貨買賣超（億）','淨留倉變化（口）','方向'],q.slice().reverse().map(([x,y,d])=>[d,signed(x),signed(y),!x||!y?'軸上':(x>0?'現買':'現賣')+(y>0?'期增':'期減')])))
}
function derivatives(){
 const opts=['top5','top10','tx','taiex'],a=selected.map(k=>{
 const p=points(k).slice(-60),v=p.map(r=>r[1]),min=Math.min(...v),max=Math.max(...v);
 return [S[k].name,p.length<2||min===max?[]:p.map(([d,x])=>[d,(x-min)/(max-min)*100])]
 });
 return box('大額部位與指數　／　相對位置','<div class="vrow">'+opts.map(k=>btn('toggle',k,S[k].name,selected.includes(k))).join('')+'</div>'+note('各序列近 60 筆的最低值設為 0、最高值設為 100。少於兩筆或無變化時不畫線。')+plot(a)+note('前五大、前十大與全市場未平倉均含 TX、MTX ÷ 4、TMF ÷ 20。選擇權為外資未平倉契約金額，PCR 為賣權未平倉量除以買權未平倉量。'))+explore(inst)
}
function render(){
 plots=[];
 const content=country?[overview,flow,scatter,derivatives,macro][tab]():usa();
 area.innerHTML=group('country',[[0,'美國市場　US'],[1,'台灣市場　TW']],country,'countries')+
 group('tab',tabs[country].map((t,i)=>[i,t]),tab)+
 note('非即時行情・每項顯示自身觀測日期　／　月度數據・經濟發布時可能修訂')+
 (D.errors?.length?'<div class="warn">部分來源未更新，保留上次資料。請核對個別日期。</div>':'')+
 content+box('資料更新',note('GitHub Actions 自動更新 · 台灣時間週一至週六 08:15、週一至週五 20:30 排程執行，實際完成時間可能延後。重新讀取只會載入已發布的資料。')+note('點陣圖、事件日曆、台指 VIX 與台灣總經為非自動更新。圖表依可取得的歷史範圍顯示，折線連接有效觀測點。')+link('https://github.com/sisyphusyc-debug/sisyphusyc-debug.github.io/actions/workflows/update-market.yml','檢視排程紀錄'));
 plots.forEach(draw)
}
area.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const {act,val}=b.dataset,n=Number(val);
 if(act==='country'){country=n;tab=0;key=''}
 if(act==='tab'){tab=n;key=''}
 if(act==='key')key=val;
 if(act==='period')period=n;
 if(act==='months')months=n;
 if(act==='look')look=n;
 if(act==='trail')trail=n;
 if(act==='toggle')selected=selected.includes(val)?selected.filter(k=>k!==val):selected.concat(val);
 render();
};
async function refresh(){
 $('refresh').disabled=true;
 try{
 const data=await loadMarket();
 if(!D||data.generatedAt>=D.generatedAt)D=data;
 prepare();render();
 $('data-status').textContent='資料檔更新 · '+new Date(D.generatedAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
 }catch(err){console.error(err);$('data-status').textContent=D?'顯示異常，請重新讀取':'資料載入失敗，請重新讀取'}
 finally{$('refresh').disabled=false}
}
$('export').onclick=()=>{
 if(!S)return;
 const csv=[['系列','日期','數值','單位','來源'],...Object.values(S).flatMap(s=>s.points.map(([d,v])=>[s.name,d,v,s.unit,s.url]))].map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='sisyphus-series-'+D.generatedAt.slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
$('refresh').onclick=refresh;
let timer;
window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>plots?.forEach(draw),150)});
refresh();
})();

