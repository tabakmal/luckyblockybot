// Build an offline, browser-only preview. It never sends data to Telegram.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8');
const source=read('domain.mjs');
const domain=source.slice(source.indexOf('export const ASSETS'),source.indexOf('export function verifyTelegram')).replaceAll('export ','');
const version=source.match(/export const DOC_VERSION = '([^']+)'/)[1];
const docs=Object.fromEntries(['privacy','offer'].map(t=>[t,read('legal/'+t+'.txt')
  .replaceAll('{{VERSION}}',version).replaceAll('{{OPERATOR}}','[Оператор]')
  .replaceAll('{{EMAIL}}','[Email]').replaceAll('{{JURISDICTION}}','[Юрисдикция]')]));
const art='data:image/png;base64,'+readFileSync(path.join(root,'public/assets/orbits.png')).toString('base64');
const hero='data:image/webp;base64,'+readFileSync(path.join(root,'public/assets/hero-orbit.webp')).toString('base64');
const mock=`
const DOC_VERSION=${JSON.stringify(version)};
const docs=${JSON.stringify(docs).replaceAll('<','\\u003c')};
let orders=[];
try {orders=JSON.parse(localStorage.getItem('lucky-preview-orders')||'[]');} catch {}
const save=()=>{try{localStorage.setItem('lucky-preview-orders',JSON.stringify(orders));}catch{}};
const quotes=new Map();
const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
const random=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
window.fetch=async function(url,opts={}) {
  const u=new URL(String(url),location.href);
  const p=u.pathname.replace(/^.*\\/api\\//,'');
  const b=opts.body?JSON.parse(opts.body):{};
  try {
    if(p==='catalog') return reply({assets:ASSETS.map(({rate,...a})=>a),version:DOC_VERSION});
    if(p.startsWith('docs/')) return reply({text:docs[p.split('/')[1]],version:DOC_VERSION});
    if(p==='quote') {
      const q={...calculateRequestedQuote(b.from,b.to,b.amount,b.mode||'send'),priceSource:'Справочный курс',quoteId:random(),expires:Date.now()+60000};
      quotes.set(q.quoteId,q);return reply(q);
    }
    if(p==='orders' && !opts.body) return reply({orders:[...orders].reverse()});
    if(p==='orders') {
      const existing=orders.find(o=>o.requestKey===b.requestKey);
      if(existing) return reply({id:existing.id,status:existing.status});
      const q=quotes.get(b.quoteId);
      if(!q || q.expires<Date.now()) throw Error('Расчёт устарел');
      if(!b.offer || !b.privacy || (getAsset(q.to).kind==='crypto'&&(!b.destinationConfirmed||!b.destination))) throw Error('Проверьте данные заявки');
      const o={...q,id:random().toUpperCase(),requestKey:b.requestKey,network:b.network,method:b.method,status:'На рассмотрении',created:new Date().toISOString()};
      o.events=[{status:o.status,at:o.created}];orders.push(o);save();quotes.delete(b.quoteId);
      return reply({id:o.id,status:o.status});
    }
    const m=p.match(/^orders\\/([^/]+)\\/cancel$/);
    if(m) {
      const o=orders.find(x=>x.id===m[1]);if(!o||o.status!=='На рассмотрении') throw Error('Нельзя отменить заявку');
      o.status='Отменена';o.events.push({status:o.status,at:new Date().toISOString()});save();return reply(o);
    }
    if(p==='support') return reply({error:'Поддержка доступна в Telegram'},503);
    if(p==='market/chart') {
      const code=u.searchParams.get('code'),days=Number(u.searchParams.get('days')),a=getAsset(code);
      if(!a||a.kind!=='crypto'||![1,7].includes(days)) throw Error('Недоступный график');
      const price=1/a.rate,phase=code.charCodeAt(0)*0.6,now=Date.now();
      const points=Array.from({length:48},(_,i)=>{const t=i/47;return [now-days*86400000*(1-t),price*(1+Math.sin(t*12+phase)*.009+Math.sin(t*31+phase)*.003+(t-1)*.012)];});
      points[47][1]=price;return reply({code,days,points,source:'Модельный график'});
    }
    return reply({error:'Недоступно в офлайн-превью'},404);
  } catch(e){return reply({error:e.message},400);}
};
`;
let html=read('public/index.html')
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('public/style.css')+'</style>')
  .replace('<script src="/i18n.js" defer></script>','')
  .replace('<script src="/app.js" defer></script>','')
  .replaceAll('/assets/orbits.png',art)
  .replaceAll('/assets/hero-orbit.webp',hero)
  .replace('</body>',()=>'<script>'+domain+'\n'+mock+'\n/* UI bootstrap */\n'+
    read('public/i18n.js').replace("fetch('/translations.json')",
      'Promise.resolve({json:()=>Promise.resolve('+read('public/translations.json')+')})')+
    '\n'+read('public/app.js')+'</script>\n</body>');
writeFileSync(path.join(root,'preview.html'),html);
console.log('Создан preview.html');

