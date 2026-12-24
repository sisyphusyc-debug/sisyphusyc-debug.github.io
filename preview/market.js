'use strict';
const $=id=>document.getElementById(id), S=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}), colors=['#54c8ff','#ffbd64','#c69aff'];
let data=null,limit=60,flowMode='daily',redrawTimer;
const point=(key)=>data.series[key]?.points?.at(-1);
const num=(v,digits=2)=>Number.isFinite(v)?Number(v).toLocaleString('zh-TW',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—';
const signed=(v,digits=2)=>Number.isFinite(v)?(v>0?'+':'')+num(v,digits):'—';
const trend=v=>v>0?'up':v<0?'down':'flat';
const seriesPoints=key=>data.series[key]?.points||[];
function element(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}

// Both dashboard views load this file. Keep the times aligned with update-market.yml (UTC+8).
function manualNote(){
  const note=element('small','（非自動更新）','manual-note');
  note.style.cssText='font-size:12px;font-weight:400;color:var(--muted);white-space:nowrap';
  return note;
}
function showUpdatePolicy(){
  const schedule=element('div',null,'update-schedule');
  schedule.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:3px 16px;margin:0 0 16px;font-size:13px;color:var(--muted)';
  const title=element('span','GitHub Actions 自動更新');
  title.style.color='var(--blue)';
  schedule.append(title,element('span','台灣時間（UTC+8）'),element('span','週一至週六 08:15'),element('span','週一至週五 20:30'));
  document.querySelector('.lab-heading')?.after(schedule);
  document.querySelector('.fed-detail > div > span')?.append(manualNote());
  document.querySelector('#calendar .lab-section-title h2')?.append(manualNote());
  const legend=$('vix-chart')?.closest('.panel')?.querySelector('.legend');
  const taiwan=legend?.querySelector('i')?.nextSibling;
  if(taiwan?.nodeType===Node.TEXT_NODE){
    const label=element('span',taiwan.textContent.trim());
    label.append(manualNote());
    taiwan.replaceWith(label);
  }
  $('overview-cards')?.querySelector('.metric > span')?.append(manualNote());
}
function extlink(url,txt){const a=element('a',txt);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function metric(label,value,date,extra='',delta=null,url=''){let e=url?extlink(url,''):element('article');e.className='metric';e.append(element('span',label),element('strong',value));if(extra)e.append(element('span',extra,'delta '+(delta===null?'flat':trend(delta))));e.append(element('small',date));return e;}
function seriesMetric(k,digits=2){const s=data.series[k],p=s?.points?.at(-1),prev=s?.points?.at(-2);if(!s)return metric(k,'—','無資料');let diff=p&&prev?p[1]-prev[1]:null;let m=diff===null?'':('前值 '+signed(diff,digits)+(s.unit==='%'?' 個百分點':' '+s.unit));const card=metric(s.name,p?num(p[1],digits)+(s.unit==='%'?'%':' '+s.unit):'—',p?(k==='cpi'||k==='nfp'||k==='unrate'?p[0].slice(0,7):p[0])+' · '+s.source:'未取得',m,diff,s.url);
 if(k==='twvix') card.firstElementChild.append(manualNote());
 return card;
}
function sameDateSpread(){let b=new Map(seriesPoints('us2y'));return seriesPoints('us10y').filter(p=>b.has(p[0])).map(p=>[p[0],Math.round((p[1]-b.get(p[0]))*10000)/100]);}
function overview(){const sp=sameDateSpread(),last=sp.at(-1),prev=sp.at(-2);
 $('overview-cards').replaceChildren(seriesMetric('twvix'),seriesMetric('usvix'),seriesMetric('us2y'),seriesMetric('us10y'),metric('10Y − 2Y 利差',last?signed(last[1],1)+' bp':'—',last?last[0]+' · 同日殖利率差':'無同日資料',last&&prev?'前值 '+signed(last[1]-prev[1],1)+' bp':'',last&&prev?last[1]-prev[1]:null,'https://fred.stlouisfed.org/series/T10Y2Y'));
 const low=point('fedLower'),high=point('fedUpper'); $('fed-value').textContent=low&&high?num(low[1])+'–'+num(high[1])+'%':'—';$('fed-dated').textContent=low&&high?'觀測日期：'+(low[0]<high[0]?low[0]:high[0])+' · FRED / Federal Reserve':'暫無資料';$('economy-cards').replaceChildren(seriesMetric('cpi',1),seriesMetric('nfp',0),seriesMetric('unrate',1));
}
function getRows(keys,n=limit){const dates=[...new Set(keys.flatMap(k=>seriesPoints(k).map(p=>p[0])))].sort().slice(-n);const maps=keys.map(k=>new Map(seriesPoints(k)));return dates.map(dt=>[dt,...maps.map(m=>m.has(dt)?m.get(dt):null)]);}
function table(target,headers,rows,formatter=(v)=>v??'—',signedCols=false){let t=element('table'),head=element('thead'),tr=element('tr');headers.forEach(h=>tr.append(element('th',h)));head.append(tr);t.append(head);let body=element('tbody');for(const row of [...rows].reverse()){let r=element('tr');row.forEach((v,i)=>{let d=element('td',i===0?v:formatter(v,i));if(signedCols&&i>0&&Number.isFinite(v))d.className=trend(v);r.append(d)});body.append(r)}t.append(body);$(target).replaceChildren(t)}
function formatDate(s){return s.length===10?s.slice(5):s;}
function renderChart(id,tipId,rows,labels,{mode='line',unit='',digits=2}={}){
 const canvas=$(id), tip=$(tipId),ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();if(rect.width<20)return;const dpr=Math.min(2,window.devicePixelRatio||1),w=rect.width,h=rect.height;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const vals=rows.flatMap(r=>r.slice(1)).filter(Number.isFinite),pad={l:51,r:15,t:15,b:30},pw=w-pad.l-pad.r,ph=h-pad.t-pad.b;
 canvas.onpointermove=null;canvas.onpointerleave=null;tip.hidden=true;
 if(!vals.length){ctx.fillStyle='#adbdcd';ctx.font='13px sans-serif';ctx.textAlign='center';ctx.fillText('目前沒有可用數據',w/2,h/2);return}
 let lo=Math.min(...vals),hi=Math.max(...vals);if(mode==='bar'){lo=Math.min(0,lo);hi=Math.max(0,hi)}let diff=hi-lo;if(diff===0){diff=Math.max(Math.abs(hi)*.1,1);lo-=diff/2;hi+=diff/2}else if(mode!=='bar'){lo-=diff*.12;hi+=diff*.12}else{lo-=diff*.08;hi+=diff*.08}
 const xt=i=>mode==='bar'?pad.l+pw*(i+.5)/rows.length:rows.length===1?pad.l+pw/2:pad.l+i*pw/(rows.length-1);
 const yt=v=>pad.t+ph*(hi-v)/(hi-lo);
 ctx.font='11px "Segoe UI",sans-serif';ctx.lineWidth=1;ctx.textAlign='right';ctx.textBaseline='middle';
 for(let i=0;i<=4;i++){let v=lo+(hi-lo)*i/4,y=yt(v);ctx.strokeStyle='#263341';ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillStyle='#aebfd1';ctx.fillText(num(v,Math.min(digits,Math.abs(hi-lo)<1?2:1)),pad.l-5,y);}
 if(lo<0&&hi>0){ctx.strokeStyle='#647b92';ctx.beginPath();ctx.moveTo(pad.l,yt(0));ctx.lineTo(w-pad.r,yt(0));ctx.stroke()}
 let step=Math.max(1,Math.ceil(rows.length/(w<460?4:7)));ctx.textBaseline='top';ctx.fillStyle='#aebfd1';for(let i=0;i<rows.length;i+=step){ctx.textAlign=i===0?'left':'center';ctx.fillText(formatDate(rows[i][0]),xt(i),h-pad.b+9)}if(rows.length>1&&(rows.length-1)%step!==0){ctx.textAlign='right';ctx.fillText(formatDate(rows.at(-1)[0]),w-pad.r,h-pad.b+9)}
 labels.forEach((label,j)=>{ctx.strokeStyle=colors[j];ctx.fillStyle=colors[j];if(mode==='bar'){let bw=Math.min(15,pw/rows.length/(labels.length+1));rows.forEach((r,i)=>{const v=r[j+1];if(!Number.isFinite(v))return;const x=xt(i)+(j-(labels.length-1)/2)*(bw+2)-bw/2,y=yt(v),base=yt(0);ctx.fillRect(x,Math.min(y,base),bw,Math.max(1,Math.abs(base-y)))});}else{ctx.lineWidth=2.25;ctx.beginPath();let started=false;rows.forEach((r,i)=>{const v=r[j+1];if(!Number.isFinite(v)){started=false;return}const x=xt(i),y=yt(v);if(!started){ctx.moveTo(x,y);started=true}else ctx.lineTo(x,y)});ctx.stroke();rows.forEach((r,i)=>{if(!Number.isFinite(r[j+1]))return;ctx.beginPath();ctx.arc(xt(i),yt(r[j+1]),rows.length>60?1.8:3.0,0,Math.PI*2);ctx.fill()});}});
 canvas.onpointermove=ev=>{let x=ev.clientX-canvas.getBoundingClientRect().left,nearest=rows.reduce((a,r,i)=>Math.abs(xt(i)-x)<Math.abs(xt(a)-x)?i:a,0),r=rows[nearest];tip.textContent=[r[0],...labels.map((l,j)=>l+'：'+(Number.isFinite(r[j+1])?num(r[j+1],digits)+unit:'—'))].join('\n');tip.hidden=false;tip.style.left=Math.max(2,Math.min(w-tip.offsetWidth-2,x+9))+'px';tip.style.top='5px';};canvas.onpointerleave=()=>tip.hidden=true;
}
function rateCharts(){let yr=getRows(['us2y','us10y']),vr=getRows(['twvix','usvix']);renderChart('yield-chart','yield-tip',yr,['2年期','10年期'],{unit:'%',digits:2});renderChart('vix-chart','vix-tip',vr,['台灣VIX','美國VIX'],{unit:'點',digits:2});const meta=r=>r.length?(r[0][0]+' ～ '+r.at(-1)[0]+' · '+r.length+'個日期（無資料不補值）'):'無資料';$('yield-meta').textContent=meta(yr);$('vix-meta').textContent=meta(vr);table('yield-table',['日期','2Y (%)','10Y (%)'],yr,v=>num(v));table('vix-table',['日期','台灣 VIX','美國 VIX'],vr,v=>num(v));}
function econChart(){const k=$('econ-select').value,s=data.series[k],rows=getRows([k],Math.min(limit,60)),mode=k==='nfp'?'bar':'line';renderChart('econ-chart','econ-tip',rows,[s.name],{mode,unit:s.unit,digits:k==='nfp'?0:1});$('econ-meta').textContent=rows.length?rows[0][0].slice(0,7)+' ～ '+rows.at(-1)[0].slice(0,7)+' · '+rows.length+'筆月度資料（依資料更新狀態）':'尚無歷史資料';table('econ-table',['月份',s.name+' ('+s.unit+')'],rows,v=>num(v,k==='nfp'?0:1));$('econ-source').replaceChildren(extlink(s.url,s.source+' ↗'));}
function flow(){const a=data.flows.slice(-limit),last=a.at(-1);$('flow-cards').classList.add('four');$('flow-cards').replaceChildren(...[['foreign','外資'],['trust','投信'],['dealer','自營商'],['total','三大法人合計']].map(([key,label])=>{const v=last?.[key];const e=metric(label,Number.isFinite(v)?signed(v,2)+' 億':'—',last?.date||'無資料');e.querySelector('strong').className=trend(v);return e}));let accum=[0,0,0],rows=a.map(x=>{let v=[x.foreign,x.trust,x.dealer];if(flowMode==='cumulative'){v=v.map((n,i)=>{accum[i]+=n;return accum[i]})}return[x.date,...v]});renderChart('flow-chart','flow-tip',rows,['外資','投信','自營商'],{mode:flowMode==='daily'?'bar':'line',unit:' 億',digits:2});$('flow-meta').textContent=a.length?a[0].date+' ～ '+a.at(-1).date+' · '+a.length+' 個已收錄交易日期。累計僅包含已收錄數值，不代表完整月累計。':'無資料';table('flow-table',['日期','外資','投信','自營商','合計'],a.map(x=>[x.date,x.foreign,x.trust,x.dealer,x.total]),v=>signed(v,2),true);$('flow-note').textContent=data.notes?.flows||'';}
function posBars(target,arr,diverging,digits){const root=$(target),max=Math.max(1,...arr.map(a=>Math.abs(a[1])));root.replaceChildren(...arr.map(([name,n])=>{let row=element('div',null,'pos-row'),track=element('div',null,'pos-track'),fill=element('span');row.append(element('span',name,'pos-name'));if(diverging){fill.style.background=n>=0?'#ff747e':'#46d9a1';fill.style.width=(Math.abs(n)/max*50)+'%';fill.style.left=(n>=0?50:50-Math.abs(n)/max*50)+'%';}else{fill.style.background='#54c8ff';fill.style.width=(Math.abs(n)/max*100)+'%';fill.style.left='0';}track.append(fill);row.append(track,element('b',diverging?signed(n,digits):num(n,digits),diverging?trend(n):''));return row}));}
function derivatives(){let f=data.futures||[],o=data.options||[],last=f.at(-1),olast=o.at(-1);$('futures-date').textContent=last?.date||'尚無資料';$('options-date').textContent=olast?.date||'尚無資料';posBars('futures-bars',last?[['外資',last.foreign],['投信',last.trust],['自營商',last.dealer],['合計',last.foreign+last.trust+last.dealer]]:[],true,0);posBars('options-bars',olast?[['Buy Call',olast.buyCall],['Sell Call',olast.sellCall],['Buy Put',olast.buyPut],['Sell Put',olast.sellPut]]:[],false,2);table('futures-table',['日期','外資','投信','自營商'],f.slice(-limit).map(x=>[x.date,x.foreign,x.trust,x.dealer]),v=>signed(v,0),true);table('options-table',['日期','Buy Call','Sell Call','Buy Put','Sell Put'],o.slice(-limit).map(x=>[x.date,x.buyCall,x.sellCall,x.buyPut,x.sellPut]),v=>num(v,2));}
function events(){const today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Taipei'}).format(new Date());const root=$('events');root.replaceChildren(...data.events.map(x=>{const e=extlink(x.url,'');e.className='event';const days=Math.round((Date.parse(x.date)-Date.parse(today))/864e5);e.append(element('span',x.date,'event-date'),element('span',x.name,'event-name'),element('small',x.time+' · '+x.source+(Number.isFinite(days)?(days<0?' · 日期已過':' · '+days+'天後'):'')+' ↗'));return e}));}
function renderAll(){overview();rateCharts();econChart();flow();derivatives();events();$('data-status').textContent=(data.status==='initial'?'初始核對資料':'資料檔更新')+' · '+data.generatedAt.slice(0,10);$('update-note').textContent=data.status==='initial'?'目前為初始核對資料。自動更新尚未成功確認；請透過來源核對最新數值。台指 VIX 暫為手動快照。':'自動更新資料檔已產生；各指標仍須依個別觀測日期判斷是否最新。台指 VIX 暫為手動快照。'+(data.errors?.length?' 部分來源未能更新，保留先前資料。':'');}
async function refresh(){const btn=$('refresh');btn.disabled=true;btn.textContent='讀取中…';try{data=await loadMarket();$('load-error').hidden=true;renderAll()}catch(e){$('load-error').hidden=false;$('data-status').textContent=data?'更新失敗，保留既有資料':'資料讀取失敗';console.error(e)}finally{btn.disabled=false;btn.textContent='重新讀取'}}
function exportCSV(){if(!data)return;let rows=[['系列','日期','數值','單位','來源']];Object.values(data.series).forEach(s=>s.points.forEach(p=>rows.push([s.name,p[0],p[1],s.unit,s.url])));for(const x of data.flows)for(const [k,label] of [['foreign','外資'],['trust','投信'],['dealer','自營商'],['total','合計']])rows.push(['台股法人 '+label,x.date,x[k],'億元','https://www.twse.com.tw/zh/trading/foreign/bfi82u.html']);for(const x of data.futures||[])for(const [k,l] of [['foreign','外資'],['trust','投信'],['dealer','自營商']])rows.push(['期貨 '+l,x.date,x[k],'口','https://www.taifex.com.tw/cht/3/futContractsDate']);for(const x of data.options||[])for(const k of ['buyCall','sellCall','buyPut','sellPut'])rows.push(['選擇權 '+k,x.date,x[k],'億元','https://www.taifex.com.tw/cht/3/callsAndPutsDate']);const csv='\ufeff'+rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');const a=element('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='sisyphus-market-'+data.generatedAt.slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500);}
document.querySelectorAll('[data-range]').forEach(btn=>btn.addEventListener('click',()=>{limit=Number(btn.dataset.range);document.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));if(data){rateCharts();econChart();flow();derivatives()}}));
document.querySelectorAll('[data-flow]').forEach(btn=>btn.addEventListener('click',()=>{flowMode=btn.dataset.flow;document.querySelectorAll('[data-flow]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));if(data)flow()}));
$('econ-select').addEventListener('change',()=>{if(data)econChart()});$('refresh').addEventListener('click',refresh);$('export').addEventListener('click',exportCSV);
window.addEventListener('resize',()=>{clearTimeout(redrawTimer);redrawTimer=setTimeout(()=>{if(data){rateCharts();econChart();flow()}},120)});
showUpdatePolicy();
refresh();
