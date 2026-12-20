import { getAsset } from './domain.mjs';
const ids={BTC:'bitcoin',ETH:'ethereum',USDT:'tether',USDC:'usd-coin',SOL:'solana',
  BNB:'binancecoin',TON:'the-open-network',TRX:'tron',LTC:'litecoin',XRP:'ripple',
  DOGE:'dogecoin',ADA:'cardano',AVAX:'avalanche-2',DOT:'polkadot'};
const cache=new Map();
export async function marketRates(from,to,key='') {
  const a=getAsset(from), b=getAsset(to);
  if (!a || !b) throw Error('Неизвестная валюта');
  const crypto=[a,b].filter(x=>x.kind==='crypto').map(x=>ids[x.code]);
  const fiat=[a,b].filter(x=>x.kind==='fiat').map(x=>x.code.toLowerCase());
  const coinIds=[...new Set([...crypto,'bitcoin'])].sort();
  const currencies=[...new Set(['usd',...fiat])].sort();
  const cacheKey=coinIds.join(',')+'|'+currencies.join(',');
  let data=cache.get(cacheKey);
  if (!data || Date.now()-data.at>30000) {
    const url=new URL('https://api.coingecko.com/api/v3/simple/price');
    url.search=new URLSearchParams({ids:coinIds.join(','),vs_currencies:currencies.join(','),
      include_last_updated_at:'true',precision:'full'});
    try {
      const response=await fetch(url,{headers:key?{'x-cg-demo-api-key':key}:{},signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error('provider');
      const payload=await response.json();
      for (const coin of coinIds) {
        const updated=payload[coin]?.last_updated_at;
        const age=Date.now()/1000-updated;
        if (!Number.isFinite(updated) || age>600 || age< -60 || !Number.isFinite(payload[coin]?.usd) || payload[coin].usd<=0) throw Error('stale');
      }
      data={at:Date.now(),payload};cache.set(cacheKey,data);
    } catch { throw Error('Рыночный курс недоступен. Попробуйте позже.'); }
  }
  const p=data.payload, rates={};
  for (const asset of [a,b]) {
    const value=asset.kind==='crypto' ? 1/p[ids[asset.code]]?.usd : p.bitcoin[asset.code.toLowerCase()]/p.bitcoin.usd;
    if (!Number.isFinite(value) || value<=0) throw Error('Курс валюты недоступен');
    rates[asset.code]=value;
  }
  return rates;
}

const chartCache=new Map();
export async function priceChart(code,days,mode='static',key='') {
  const a=getAsset(code);
  if (!a || a.kind!=='crypto' || ![1,7].includes(days)) throw Error('Недоступный график');
  const now=Date.now(), cacheKey=code+':'+days;
  const cached=chartCache.get(cacheKey);
  if (cached && now-cached.at<60000 && mode==='coingecko') return cached.data;
  if (mode==='static') {
    // Illustrative series, labelled in the UI.
    const price=1/a.rate, count=48, phase=Object.keys(ids).indexOf(code)*0.6;
    const points=Array.from({length:count},(_,i)=>{
      const t=i/(count-1);
      const wave=(Math.sin(t*12+phase)*0.009+Math.sin(t*31+phase)*0.003+(t-1)*0.012);
      return [Math.round(now-days*86400000*(1-t)),price*(1+wave)];
    });
    points[points.length-1][1]=price;
    return {code,days,points,source:'Модельный график'};
  }
  try {
    const url=new URL('https://api.coingecko.com/api/v3/coins/'+ids[code]+'/market_chart');
    url.search=new URLSearchParams({vs_currency:'usd',days:String(days)});
    const res=await fetch(url,{headers:key?{'x-cg-demo-api-key':key}:{},signal:AbortSignal.timeout(8000)});
    if (!res.ok) throw Error('provider');
    const json=await res.json();
    const points=(json.prices||[]).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0);
    if (points.length<2 || now-points.at(-1)[0]>3600000) throw Error('stale');
    const stride=Math.max(1,Math.floor(points.length/100));
    const sampled=points.filter((_,i)=>i%stride===0);
    if (sampled.at(-1)[0]!==points.at(-1)[0]) sampled.push(points.at(-1));
    const data={code,days,points:sampled,source:'CoinGecko'};
    chartCache.set(cacheKey,{at:now,data});return data;
  } catch { throw Error('График временно недоступен'); }
}

