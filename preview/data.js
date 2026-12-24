const RAW_MARKET_URL='https://raw.githubusercontent.com/sisyphusyc-debug/sisyphusyc-debug.github.io/main/preview/data/market.json';
async function loadMarket(){
  const read=async(url,ms)=>{const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),ms);try{const r=await fetch(url,{cache:'no-store',signal:ctrl.signal});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.series||!Array.isArray(d.flows))throw Error('Invalid data');return d}finally{clearTimeout(t)}};
  // Pages may not rebuild after an Actions-authored data commit; raw GitHub is fetched in the background.
  if(location.protocol==='file:')throw Error('需要使用 HTTP 伺服器');
  const results=await Promise.allSettled([read('data/market.json',4500),read(RAW_MARKET_URL+'?t='+Math.floor(Date.now()/60000),3500)]);
  const available=results.filter(x=>x.status==='fulfilled').map(x=>x.value);
  if(!available.length)throw Error('無法取得資料');
  return available.sort((a,b)=>String(b.generatedAt).localeCompare(String(a.generatedAt)))[0];
}
