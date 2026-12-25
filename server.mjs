import http from 'node:http';
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { ASSETS, getAsset, calculateRequestedQuote, verifyTelegram, DOC_VERSION, COMMANDS, ORDER_STATES, changeStatus, setAmlStatus, recordPaymentInstruction, AML_STATES } from './domain.mjs';
import { config, validateConfig } from './config.mjs';
import { marketRates, priceChart } from './prices.mjs';
import {language,translate,botCopy,commandsFor,welcomes,legal} from './locale.mjs';
import {card,escapeHtml,navigation,languageKeyboard,backKeyboard,uiLabels,welcomeCaption,welcomeForm} from './bot-ui.mjs';

validateConfig();
const pausedCopy={
  en:'Exchange and requests are currently disabled. To activate them, the full development fee must be paid and setup completed.',
  de:'Umtausch und Anfragen sind derzeit deaktiviert. Für die Freischaltung muss die vollständige Entwicklungsgebühr bezahlt und die Einrichtung abgeschlossen werden.',
  fr:'Les échanges et les demandes sont actuellement désactivés. Leur activation nécessite le paiement intégral du développement et la fin de la configuration.',
  ru:'Обмен и заявки сейчас отключены. Для включения необходимо оплатить полную стоимость разработки и завершить настройку.'
};
const pausedText=lang=>pausedCopy[language(lang)];
const root=path.dirname(fileURLToPath(import.meta.url));
const dataDir=process.env.DATA_DIR?path.resolve(process.env.DATA_DIR):path.join(root,'data');
mkdirSync(dataDir,{recursive:true,mode:0o700});
const dbPath=path.join(dataDir,'store.json');
const db=existsSync(dbPath)?JSON.parse(readFileSync(dbPath,'utf8')):{orders:[],consents:[],outbox:[],routes:{}};
const creativeAssets=JSON.parse(readFileSync(path.join(root,'creative','broadcast-assets.json'),'utf8'));
const creativeCaptions=JSON.parse(readFileSync(path.join(root,'creative','broadcast-captions.json'),'utf8'));
db.languages ||= {};
const adminChat=config.manager;
if (typeof db.managerChatId==='string' && /^-?[1-9]\d{0,15}$/.test(db.managerChatId)) config.manager=db.managerChatId;
function save() {
  const temporary=path.join(dataDir,'store.'+process.pid+'.'+randomBytes(8).toString('hex')+'.tmp');
  writeFileSync(temporary,JSON.stringify(db,null,2),{mode:0o600,flag:'wx'});
  renameSync(temporary,dbPath);
}
const sessions=new Map(), quotes=new Map(), rateLimits=new Map();
const id=()=>randomBytes(18).toString('hex');
const now=()=>new Date().toISOString();
function documentText(type,lang='en') {
  if (!['privacy','offer'].includes(type)) throw Error('Документ не найден');
  return legal[language(lang)][type].replaceAll('{{VERSION}}',DOC_VERSION)
    .replaceAll('{{OPERATOR}}',config.operator).replaceAll('{{EMAIL}}',config.email)
    .replaceAll('{{JURISDICTION}}',config.jurisdiction);
}
const amlStates=AML_STATES;
function amlLabel(state,lang='en') {
  const labels={
    en:['Pending','In review','Approved','Not approved'],
    de:['Ausstehend','In Prüfung','Freigegeben','Nicht freigegeben'],
    fr:['En attente','En cours d’examen','Approuvé','Non approuvé'],
    ru:['Ожидает проверки','На проверке','Одобрено','Не одобрено']
  };
  return labels[language(lang)][amlStates.indexOf(state)]||labels[language(lang)][0];
}

function enqueue(text,userId,chat=null,orderId=null) {
  if (!config.token || !config.manager) return;
  db.outbox.push({id:id(),text,userId,chat,orderId,created:now()});
}
function json(res,status,obj) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(obj));
}
function auth(req,res) {
  if (config.token) {
    const user=verifyTelegram(req.headers['x-telegram-init-data'],config.token);
    if (!user) throw Error('Откройте приложение из Telegram');
    return user.id;
  }
  const cookie=(req.headers.cookie||'').match(/(?:^|;\s*)lucky_session=([a-f0-9]{36})(?:;|$)/)?.[1];
  if (cookie && sessions.has(cookie)) return 'session:'+cookie;
  const token=id();
  sessions.set(token,Date.now());
  res.setHeader('Set-Cookie','lucky_session='+token+'; HttpOnly; SameSite=Strict; Path=/');
  return 'session:'+token;
}
function consent(userId,offer,privacy) {
  if (offer!==true || privacy!==true) throw Error('Подтвердите оба документа');
  db.consents.push({userId,version:DOC_VERSION,offerAccepted:true,privacyAcknowledged:true,at:now()});
}
async function body(req) {
  let s='';
  for await (const chunk of req) {
    s+=chunk;
    if (s.length>12000) throw Error('Слишком большой запрос');
  }
  try { return JSON.parse(s||'{}'); } catch { throw Error('Некорректный JSON'); }
}
function limit(key) {
  const t=Date.now(), entry=rateLimits.get(key)||{start:t,count:0};
  if (t-entry.start>60000) {entry.start=t;entry.count=0;}
  entry.count++;rateLimits.set(key,entry);
  return entry.count<=90;
}
function validateDestination(asset,network,destination) {
  if (asset.kind!=='crypto') return;
  if (!asset.networks.includes(network)) throw Error('Выберите сеть получения');
  if (typeof destination!=='string' || destination.trim().length<12 || destination.trim().length>150 ||
      !/^[a-zA-Z0-9:_\-.]+$/.test(destination.trim())) throw Error('Укажите адрес получения (12–150 символов)');
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.json':'application/json; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  try {
    const url=new URL(req.url,'http://localhost');
    const p=url.pathname;
    if (p.startsWith('/api/')) {
      if (!limit(req.socket.remoteAddress||'unknown')) return json(res,429,{error:'Слишком много запросов'});
      if (req.method==='POST') {
        if (!(req.headers['content-type']||'').startsWith('application/json')) return json(res,415,{error:'Требуется JSON'});
        if (req.headers.origin) {
          const allowed=new Set(['http://'+req.headers.host,'https://'+req.headers.host]);
          if (config.url) allowed.add(new URL(config.url).origin);
          if (!allowed.has(req.headers.origin)) return json(res,403,{error:'Недопустимый источник'});
        }
      }
      if (req.method==='GET' && p==='/api/status') return json(res,200,{exchangeEnabled:config.exchangeEnabled,notice:pausedText(req.headers['x-lucky-language'])});
      if (!config.exchangeEnabled && req.method==='POST' && ['/api/quote','/api/orders'].includes(p)) return json(res,503,{error:pausedText(req.headers['x-lucky-language'])});
      if (req.method==='GET' && p==='/api/market/chart') {
        const code=url.searchParams.get('code'), days=Number(url.searchParams.get('days'));
        return json(res,200,await priceChart(code,days,config.priceMode,config.priceKey));
      }
      if (req.method==='GET' && p==='/api/catalog') return json(res,200,{assets:ASSETS.map(({rate,...a})=>a),version:DOC_VERSION});
      if (req.method==='GET' && /^\/api\/docs\/(privacy|offer)$/.test(p)) return json(res,200,{text:documentText(p.split('/').at(-1),req.headers['x-lucky-language']),version:DOC_VERSION});
      const user=auth(req,res);
      if (req.method==='POST' && p==='/api/language') {
        const b=await body(req), selected=String(b.language||'').toLowerCase();
        if (!['en','de','fr','ru'].includes(selected)) throw Error('Unsupported language');
        db.languages[String(user)]=selected;save();
        return json(res,200,{language:selected});
      }
      if (req.method==='GET' && p==='/api/orders') return json(res,200,{orders:db.orders.filter(o=>o.userId===user).map(({userId,destination,requestKey,amlHistory,...o})=>({...o,amlStatus:o.amlStatus||'pending'})).reverse()});
      if (req.method==='POST' && p==='/api/quote') {
        const b=await body(req);
        const rates=config.priceMode==='coingecko'?await marketRates(b.from,b.to,config.priceKey):null;
        const q={...calculateRequestedQuote(b.from,b.to,b.amount,b.mode||'send',rates),priceSource:rates?'CoinGecko':'Справочный курс'};
        const quoteId=id(), expires=Date.now()+60000;
        quotes.set(quoteId,{...q,user,expires});
        return json(res,200,{...q,quoteId,expires});
      }
      if (req.method==='POST' && p==='/api/orders') {
        const b=await body(req);
        if (typeof b.requestKey!=='string' || !/^[a-zA-Z0-9-]{12,80}$/.test(b.requestKey)) throw Error('Некорректный ключ заявки');
        const existing=db.orders.find(o=>o.userId===user && o.requestKey===b.requestKey);
        if (existing) return json(res,200,{id:existing.id,status:existing.status});
        const q=quotes.get(b.quoteId);
        if (!q || q.user!==user || q.expires<Date.now()) throw Error('Курс устарел. Обновите расчёт');
        if (b.version!==DOC_VERSION || b.offer!==true || b.privacy!==true) throw Error('Подтвердите актуальные документы');
        const target=getAsset(q.to);
        validateDestination(target,b.network,b.destination);
        if (target.kind==='crypto' && b.destinationConfirmed!==true) throw Error('Подтвердите адрес и сеть');
        const source=getAsset(q.from);
        if (source.kind==='crypto' && !source.networks.includes(b.sourceNetwork)) throw Error('Выберите сеть отправки');
        if (source.kind==='crypto' && (typeof b.sourceAddress!=='string' || b.sourceAddress.trim().length<12 || b.sourceAddress.trim().length>150 || !/^[a-zA-Z0-9:_\-.]+$/.test(b.sourceAddress.trim()))) throw Error('Проверьте адрес кошелька отправки (12–150 символов)');
        if (source.kind==='crypto' && b.sourceAddressConfirmed!==true) throw Error('Подтвердите адрес кошелька отправки');
        const routeKinds={
          'crypto-card':['crypto','fiat'],
          'crypto-crypto':['crypto','crypto'],
          'crypto-cash':['crypto','fiat']
        };
        const kinds=routeKinds[b.serviceType];
        if (!kinds || source.kind!==kinds[0] || target.kind!==kinds[1]) throw Error('Выберите тип обмена');
        const requiredMethod='Криптокошелёк';
        if (b.method!==requiredMethod) throw Error('Выберите способ оплаты');
        const cashLocation=typeof b.cashLocation==='string'?b.cashLocation.trim():'';
        if (b.serviceType==='crypto-cash' && (cashLocation.length<2 || cashLocation.length>80)) throw Error('Введите город (2–80 символов)');
        if (b.serviceType==='crypto-card' && b.payout!=='Банковская карта') throw Error('Выберите способ получения');
        if (b.serviceType==='crypto-cash' && b.payout!=='Наличные') throw Error('Выберите способ получения');
        if (b.memo && (typeof b.memo!=='string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(b.memo))) throw Error('Некорректный тег');
        const order={id:randomBytes(5).toString('hex').toUpperCase(),userId:user,requestKey:b.requestKey,
          from:q.from,to:q.to,amount:q.amount,result:q.result,rate:q.rate,baseRate:q.baseRate,feePercent:q.feePercent,feeAmount:q.feeAmount,priceSource:q.priceSource,
          network:target.kind==='crypto'?b.network:null,sourceNetwork:source.kind==='crypto'?b.sourceNetwork:null,sourceAddress:source.kind==='crypto'?b.sourceAddress.trim():null,
          destination:target.kind==='crypto'?b.destination.trim():null,memo:target.kind==='crypto'?(b.memo||null):null,payout:target.kind==='fiat'?b.payout:null,method:b.method,serviceType:b.serviceType,cashLocation:b.serviceType==='crypto-cash'?cashLocation:null,status:'На рассмотрении',created:now(),language:language(req.headers['x-lucky-language']),amlStatus:'pending',amlHistory:[]};
        order.events=[{status:order.status,at:order.created}];
        consent(user,b.offer,b.privacy);
        db.orders.push(order);
        const routeLabel=translate(({ 'crypto-card':'Крипто → карта','crypto-crypto':'Крипто → крипто','crypto-cash':'Крипто → наличные'})[order.serviceType],order.language);
        enqueue('NEW REQUEST #'+order.id+'\nUser: '+user+'\nRoute: '+routeLabel+'\n'+q.amount+' '+q.from+' → '+q.result+' '+q.to+'\nSource wallet: '+(order.sourceAddress||'—')+'\nSource network: '+(order.sourceNetwork||'—')+'\nCity: '+(order.cashLocation||'—')+'\nNetwork: '+(order.network||'—')+'\nAddress: '+(order.destination||'—')+'\nTag: '+(order.memo||'—')+'\nSending: '+b.method+'\nReceiving: '+(order.payout||'—')+'\nAML: pending · /aml '+order.id+' review. Approve before sending payment details. After AML approval, set /status '+order.id+' 2, then reply to this message with the payment instructions. They will appear in the customer mini app.',user,null,order.id);
        const userCopy=botCopy[order.language];
        enqueue(userCopy.orderAccepted+'\n'+userCopy.orderLabel+' #'+order.id+' · '+q.amount+' '+q.from+'\n\n'+userCopy.orderAcceptedBody,user,user);
        save(); quotes.delete(b.quoteId);
        return json(res,201,{id:order.id,status:order.status});
      }
      const cancelMatch=p.match(/^\/api\/orders\/([A-F0-9]{10})\/cancel$/);
      if (req.method==='POST' && cancelMatch) {
        const order=db.orders.find(o=>o.id===cancelMatch[1] && o.userId===user);
        if (!order) throw Error('Заявка не найдена');
        if (order.status!=='На рассмотрении' && order.status!=='Уточнение данных') throw Error('Заявку уже нельзя отменить');
        changeStatus(order,'Отменена','user');
        enqueue('Request '+order.id+' cancelled by user.',user);
        const userCopy=botCopy[language(order.language)];
        enqueue(userCopy.orderCancelled+'\n'+userCopy.orderLabel+' #'+order.id+' · '+order.amount+' '+order.from+'\n\n'+userCopy.userCancelled,order.userId,order.userId);
        save();
        return json(res,200,{id:order.id,status:order.status,events:order.events});
      }
      const paymentConfirmMatch=p.match(/^\/api\/orders\/([A-F0-9]{10})\/payment-confirmed$/);
      if (req.method==='POST' && paymentConfirmMatch) {
        const order=db.orders.find(o=>o.id===paymentConfirmMatch[1] && o.userId===user);
        if (!order) throw Error('Заявка не найдена');
        if (order.status!=='Ожидает оплаты' || order.amlStatus!=='approved' || !(order.paymentInstructions||[]).length) throw Error('Сначала дождитесь одобрения AML и реквизитов менеджера');
        if (order.paymentConfirmedAt) return json(res,200,{id:order.id,paymentConfirmedAt:order.paymentConfirmedAt});
        order.paymentConfirmedAt=now();
        enqueue('PAYMENT CONFIRMATION #'+order.id+'\nUser: '+user+'\n'+order.amount+' '+order.from+' → '+order.result+' '+order.to+'\nThe customer says they followed the payment instructions. Please verify the transfer manually.',user,null,order.id);
        save();
        return json(res,200,{id:order.id,paymentConfirmedAt:order.paymentConfirmedAt});
      }
      if (req.method==='POST' && p==='/api/support') {
        const b=await body(req), msg=typeof b.message==='string'?b.message.trim():'';
        if (msg.length<3 || msg.length>1500) throw Error('Введите сообщение от 3 до 1500 символов');
        if (!config.token || !config.manager) return json(res,503,{error:'Поддержка сейчас недоступна'});
        enqueue('Обращение пользователя '+user+'\n'+msg,user);save();
        return json(res,200,{ok:true});
      }
      return json(res,404,{error:'Не найдено'});
    }
    if (!['GET','HEAD'].includes(req.method)) return json(res,405,{error:'Метод не поддерживается'});
    const relative=p==='/'?'landing.html':(p==='/exchange'||p==='/exchange/'?'index.html':decodeURIComponent(p).replace(/^\//,''));
    const base=path.join(root,'public'), file=path.resolve(base,relative);
    if (!file.startsWith(base+path.sep) || !existsSync(file) || !statSync(file).isFile() || !types[path.extname(file)]) {
      return json(res,404,{error:'Не найдено'});
    }
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':['index.html','landing.html'].includes(relative)?'no-cache':'public, max-age=300'});
    res.end(req.method==='HEAD'?'':readFileSync(file));
  } catch(e) { if (!res.headersSent) json(res,400,{error:e.message||'Ошибка запроса'}); else res.end(); }
});
async function telegram(method,payload={}) {
  const response=await fetch('https://api.telegram.org/bot'+config.token+'/'+method,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
    signal:AbortSignal.timeout(method==='getUpdates'?35000:12000)
  });
  const result=await response.json();
  if (!result.ok) throw Error('Telegram API: '+result.description);
  return result.result;
}
const appButton=lang=>navigation(lang,config.url);
async function sendWelcome(chat,lang,body) {
  try {
    const response=await fetch('https://api.telegram.org/bot'+config.token+'/sendPhoto',{
      method:'POST',body:welcomeForm(chat,lang,body,config.url),signal:AbortSignal.timeout(15000)
    });
    const result=await response.json();
    if (!result.ok) throw Error('Photo delivery failed');
    return result.result;
  } catch {
    console.error('Welcome image unavailable; using text');
    return send(chat,welcomeCaption(lang,body),{parse_mode:'HTML',reply_markup:appButton(lang)});
  }
}
async function sendCard(chat,title,body,markup) {
  return send(chat,card(title,body),{parse_mode:'HTML',...(markup?{reply_markup:markup}:{})});
}
function splitTelegramText(value,max=3600) {
  const paragraphs=String(value).split(/\n{2,}/);
  const chunks=[];
  let current='';
  for (const paragraph of paragraphs) {
    if (paragraph.length>max) {
      if (current) {chunks.push(current);current='';}
      let part='';
      for (const line of paragraph.split('\n')) {
        if (line.length>max) {
          if (part) {chunks.push(part);part='';}
          const chars=Array.from(line);
          for (let i=0;i<chars.length;i+=max) chunks.push(chars.slice(i,i+max).join(''));
        } else if (part && part.length+line.length+1>max) {
          chunks.push(part);part=line;
        } else part=part?part+'\n'+line:line;
      }
      if (part) chunks.push(part);
      continue;
    }
    const next=current?current+'\n\n'+paragraph:paragraph;
    if (next.length>max) {chunks.push(current);current=paragraph;}
    else current=next;
  }
  if (current) chunks.push(current);
  return chunks.map((chunk,index)=>chunks.length>1?'('+ (index+1)+'/'+chunks.length+')\n\n'+chunk:chunk);
}
async function sendLongText(chat,text) {
  const parts=splitTelegramText(text);
  let result;
  for (const part of parts) result=await send(chat,part);
  return result;
}
async function send(chat,text,extra={}) { return telegram('sendMessage',{chat_id:chat,text,...extra}); }
let broadcastActive=false;
const broadcastPause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const creativeButton={en:'Open mini app',de:'Mini-App öffnen',fr:'Ouvrir la mini-app',ru:'Открыть мини-приложение'};
async const creativeManagerButton={en:'Message manager',de:'Manager kontaktieren',fr:'Contacter le conseiller',ru:'Написать менеджеру'};
function sendCreativePhoto(chat,index,lang) {
  const selected=language(lang), image=creativeAssets[String(index)], caption=creativeCaptions[index-1]?.[selected];
  if (!image || !caption) throw Error('Creative is unavailable');
  const form=new FormData();
  form.set('chat_id',String(chat));
  form.set('photo',new Blob([Buffer.from(image,'base64')],{type:'image/jpeg'}),'lucky-creative-'+index+'.jpg');
  form.set('caption',caption);
  const managerUrl=index===4 && /^[1-9]\\d{0,15}$/.test(String(config.manager))?'tg://user?id='+config.manager:null;
  const action=managerUrl?{text:creativeManagerButton[selected],url:managerUrl}:{text:creativeButton[selected],web_app:{url:config.url}};
  form.set('reply_markup',JSON.stringify({inline_keyboard:[[action]]}));
  const response=await fetch('https://api.telegram.org/bot'+config.token+'/sendPhoto',{method:'POST',body:form,signal:AbortSignal.timeout(20000)});
  const result=await response.json();
  if (!result.ok) throw Error(result.description||'Telegram photo delivery failed');
  return result.result;
}
async function sendCreativeBroadcast(index,recipients,adminChatId) {
  let sent=0,failed=0;
  try {
    for (const recipient of recipients) {
      const prior=db.orders.find(order=>String(order.userId)===recipient);
      const lang=language(db.languages[recipient]||prior?.language||'en');
      try {
        try { await sendCreativePhoto(recipient,index,lang); }
        catch (error) {
          const retry=Number(String(error?.message||'').match(/retry after (\d+)/i)?.[1]||0);
          if (!retry) throw error;
          await broadcastPause((retry+1)*1000);
          await sendCreativePhoto(recipient,index,lang);
        }
        sent++;
      } catch { failed++; }
      await broadcastPause(100);
    }
  } finally { broadcastActive=false; }
  await send(adminChatId,'Креатив #'+index+' отправлен. Доставлено: '+sent+'. Не доставлено: '+failed+'.').catch(()=>{});
}
async function managerAllowed(chat,uid,allowedChat=config.manager) {
  if (!allowedChat || chat!==allowedChat) return false;
  if (chat===uid) return true;
  if (!chat.startsWith('-')) return false;
  try {
    const member=await telegram('getChatMember',{chat_id:chat,user_id:Number(uid)});
    return ['administrator','creator'].includes(member.status);
  } catch { return false; }
}
function userLanguage(uid) {return language(db.languages[uid]||'en');}
async function handleUpdate(u) {
  if (u.callback_query) {
    const c=u.callback_query, uid=String(c.from.id);
    await telegram('answerCallbackQuery',{callback_query_id:c.id}).catch(()=>{});
    if (c.message?.chat?.type!=='private') return;
    let lang=userLanguage(uid,c.from.language_code), copy=botCopy[lang];
    if (/^lang:(en|de|fr|ru)$/.test(c.data||'')) {
      lang=c.data.split(':')[1];db.languages[uid]=lang;save();copy=botCopy[lang];
      await telegram('setChatMenuButton',{chat_id:c.message.chat.id,menu_button:{type:'web_app',text:copy.menu,web_app:{url:config.url}}}).catch(()=>console.error('Could not update chat button'));
      await send(uid,copy.saved,{reply_markup:appButton(lang)});
    } else if (c.data==='lang:choose') await sendCard(uid,copy.language,copy.choose,languageKeyboard(lang));
    else if (c.data==='nav:about') await sendCard(uid,uiLabels(lang).about,copy.about,backKeyboard(lang));
    else if (c.data==='nav:home') await sendCard(uid,'Lucky Exchange',uiLabels(lang).welcome,appButton(lang));
    else if (c.data==='manager') await sendCard(uid,uiLabels(lang).help,copy.message,backKeyboard(lang));
    else if (c.data==='accept_documents:'+DOC_VERSION) {
      consent(uid,true,true);save();await send(uid,copy.accepted+' '+DOC_VERSION);
    }
    return;
  }
  const m=u.message;
  if (!m?.text || !m.from) return;
  const uid=String(m.from.id), chat=String(m.chat.id), cmd=m.text.match(/^\/(\w+)(?:@\w+)?(?:\s|$)/)?.[1];
  const lang=userLanguage(uid,m.from.language_code), copy=botCopy[lang];
  if (process.env.BOT_MODE==='redirect' && cmd==='start') return send(chat,'our bot @lucky_exch_bot_bot\nour bot @lucky_exch_bot_bot\nour bot @lucky_exch_bot_bot');
  if (cmd==='setmanager') {
    if (!await managerAllowed(chat,uid,adminChat)) return;
    const [,target,...extra]=m.text.trim().split(/\s+/);
    if (!target || !/^-?[1-9]\d{0,15}$/.test(target) || extra.length) return send(chat,'Usage: /setmanager TELEGRAM_CHAT_ID\nCurrent contact: '+(config.manager||'—'));
    db.managerChatId=target;save();config.manager=target;
    return send(chat,'Manager contact updated: '+target);
  }
  if (cmd==='creative') {
    if (!await managerAllowed(chat,uid,adminChat)) return;
    const [,number,...extra]=m.text.trim().split(/\s+/);
    const index=Number(number);
    if (!number || extra.length || !Number.isInteger(index) || index<1 || index>15) return send(chat,'Использование: /creative 1 ... /creative 15');
    if (broadcastActive) return send(chat,'Рассылка уже выполняется. Дождитесь отчёта.');
    const recipients=[...new Set([...Object.keys(db.languages),...db.orders.map(order=>String(order.userId))])]
      .filter(id=>/^\d+$/.test(id));
    if (!recipients.length) return send(chat,'Пока нет пользователей, которые запускали бота.');
    broadcastActive=true;
    await send(chat,'Началась рассылка креатива #'+index+'. Получателей: '+recipients.length+'.');
    void sendCreativeBroadcast(index,recipients,chat);
    return;
  }
  if (chat===config.manager && ['status','aml'].includes(cmd)) {
    if (!await managerAllowed(chat,uid)) return;
    const [,orderId,value]=m.text.trim().split(/\s+/);
    const order=db.orders.find(o=>o.id===orderId?.toUpperCase());
    if (cmd==='aml') {
      if (!order || !amlStates.includes(value)) return send(chat,'Usage: /aml ID pending|review|approved|rejected');
      if (['Обработана','Отменена'].includes(order.status)) return send(chat,'Request is closed.');
      try {setAmlStatus(order,value,uid);} catch(e) {return send(chat,e.message);}
      if (value==='rejected') changeStatus(order,'Отменена','manager',config.paymentWindowMinutes);
      save();
      const l=language(order.language);
      const amlMessage=value==='approved'
        ? botCopy[l].aml+': '+amlLabel(value,l)+'\n'+botCopy[l].orderLabel+' #'+order.id+'\n\n'+botCopy[l].amlApproved
        : value==='rejected'
          ? botCopy[l].aml+': '+amlLabel(value,l)+'\n'+botCopy[l].orderLabel+' #'+order.id+'\n\n'+botCopy[l].amlRejected
          : botCopy[l].aml+': '+amlLabel(value,l);
      enqueue(amlMessage,order.userId,order.userId);save();
      return send(chat,'AML '+order.id+': '+value);
    }
    if (!order || !/^[0-4]$/.test(value||'')) return send(chat,'Usage: /status ID 0|1|2|3|4');
    if ((value==='2'||value==='3') && order.amlStatus!=='approved') return send(chat,'Complete the manual AML review first: /aml ID approved');
    try {
      changeStatus(order,ORDER_STATES[Number(value)],'manager',config.paymentWindowMinutes);
      const l=language(order.language);
      const update=order.status==='Отменена'
        ? botCopy[l].orderCancelled+'\n'+botCopy[l].orderLabel+' #'+order.id+' · '+order.amount+' '+order.from+'\n\n'+botCopy[l].orderCancelledBody
        : order.status==='Ожидает оплаты'
          ? botCopy[l].paymentReady+'\n'+botCopy[l].orderLabel+' #'+order.id+'\n'+botCopy[l].payBefore+' '+new Date(order.paymentExpiresAt).toISOString().replace('T',' ').slice(0,16)+' UTC'
          : botCopy[l].status+' '+order.id+': '+translate(order.status,l);
      enqueue(update,order.userId,order.userId);
      save();return send(chat,'Status '+order.id+': '+translate(order.status,'en'));
    } catch(e) {return send(chat,translate(e.message,'en'));}
  }
  if (chat===config.manager && m.reply_to_message) {
    if (!await managerAllowed(chat,uid)) return;
    const route=db.routes[String(m.reply_to_message.message_id)];
    const recipient=typeof route==='object'?route.userId:route;
    const linkedOrder=route?.orderId?db.orders.find(o=>o.id===route.orderId):null;
    if (linkedOrder && ['Обработана','Отменена'].includes(linkedOrder.status)) return send(chat,'This request is closed. Ask the customer to create a new request before sending further instructions.');
    const pendingOrder=linkedOrder||db.orders.find(o=>o.userId===String(recipient)&&!['Обработана','Отменена'].includes(o.status)&&o.amlStatus!=='approved');
    if (recipient && pendingOrder && pendingOrder.amlStatus!=='approved') {
      return send(chat,'Payment details are blocked until AML is approved. Complete the manual wallet review with /aml '+pendingOrder.id+' review, then /aml '+pendingOrder.id+' approved.');
    }
    if (recipient) {
      if (linkedOrder && linkedOrder.status==='Ожидает оплаты' && linkedOrder.amlStatus==='approved' && !linkedOrder.paymentConfirmedAt) {
        recordPaymentInstruction(linkedOrder,m.text,now());
        save();
      }
      await send(recipient,'Manager: '+m.text);
    }
    return;
  }
  if (m.chat.type!=='private') return;
  if (cmd==='language') return sendCard(chat,copy.language,copy.choose,languageKeyboard(lang));
  if (cmd==='help') return send(chat,config.exchangeEnabled?copy.helpText:pausedText(lang)+'\n\n/manager\n/language\n/about',{parse_mode:'HTML',reply_markup:appButton(lang)});
  if (cmd==='support') return sendCard(chat,uiLabels(lang).help,copy.supportHint,backKeyboard(lang));
  if (cmd==='start' || cmd==='exchange') {
    db.languages[uid]=lang;save();
    try {
      await telegram('setChatMenuButton',{chat_id:m.chat.id,menu_button:{type:'web_app',text:copy.menu,web_app:{url:config.url}}});
    } catch { console.error('Could not update chat button'); }
    const variant=Math.min(welcomes.length,Math.max(1,Math.trunc(Number(process.env.WELCOME_VARIANT))||1))-1;
    return sendWelcome(chat,lang,config.exchangeEnabled?welcomes[variant][lang]:pausedText(lang));
  }
  if (cmd==='about') return sendCard(chat,uiLabels(lang).about,config.exchangeEnabled?copy.about:pausedText(lang),backKeyboard(lang));
  if (cmd==='offer' || cmd==='privacy') return sendLongText(chat,documentText(cmd,lang));
  if (cmd==='consent') return send(chat,copy.consent+' '+DOC_VERSION,{reply_markup:{inline_keyboard:[[{text:copy.accept,callback_data:'accept_documents:'+DOC_VERSION}]]}});
  if (cmd==='orders') {
    const orders=db.orders.filter(o=>o.userId===uid).slice(-10).reverse();
    if (!orders.length) return sendCard(chat,copy.status,copy.empty,appButton(lang));
    const lines=orders.map(o=>'<b>'+escapeHtml(o.id)+'</b>  ·  '+escapeHtml(translate(o.status,lang))+'\n'+
      escapeHtml(o.amount+' '+o.from+' → '+o.result+' '+o.to)+'\n'+escapeHtml(copy.aml+': '+amlLabel(o.amlStatus||'pending',lang)));
    return send(chat,'<b>'+escapeHtml(copy.status)+'</b>\n\n'+lines.join('\n\n'),{parse_mode:'HTML',reply_markup:backKeyboard(lang)});
  }
  if (cmd==='manager') return sendCard(chat,uiLabels(lang).help,config.manager?copy.message:pausedText(lang),backKeyboard(lang));
  if (cmd) return send(chat,copy.commands,{reply_markup:appButton(lang)});
  if (!config.manager) return send(chat,pausedText(lang),{reply_markup:appButton(lang)});
  enqueue('Message from '+uid+'\n'+m.text.slice(0,1500),uid);save();
  return send(chat,copy.queued);
}

let flushing=false;
async function flush() {
  if (flushing) return;
  flushing=true;
  try {
    for (const item of [...db.outbox]) {
      try {
        const msg=await send(item.chat||config.manager,item.text);
        if (!item.chat) db.routes[String(msg.message_id)]={userId:item.userId,orderId:item.orderId||null};
        db.outbox=db.outbox.filter(x=>x.id!==item.id);save();
      } catch(e) { console.error('Доставка менеджеру не удалась:',e.message.replaceAll(config.token,'[redacted]'));break; }
    }
  } finally {flushing=false;}
}
async function poll() {
  let offset=0;
  while (true) {
    try {
      const updates=await telegram('getUpdates',{offset,timeout:25,allowed_updates:['message','callback_query']});
      for (const u of updates) {
        try {await handleUpdate(u);} catch(e) {
          console.error('Telegram update failed:',String(e?.message||'unknown').replaceAll(config.token,'[redacted]'));
          const message=u.message||u.callback_query?.message;
          const sender=u.message?.from||u.callback_query?.from;
          if (message?.chat?.type==='private' && sender) {
            const lang=userLanguage(String(sender.id),sender.language_code);
            await send(message.chat.id,botCopy[lang].error,{reply_markup:appButton(lang)}).catch(()=>{});
          }
        }
        offset=u.update_id+1;
      }
    } catch(e) {
      console.error('Telegram polling unavailable:',String(e?.message||'unknown').replaceAll(config.token,'[redacted]'));
      await new Promise(r=>setTimeout(r,5000));
    }
  }
}
setInterval(()=>{
  const t=Date.now();
  for (const [k,v] of quotes) if(v.expires<t) quotes.delete(k);
  for (const [k,v] of sessions) if(t-v>86400000) sessions.delete(k);
  for (const [k,v] of rateLimits) if(t-v.start>60000) rateLimits.delete(k);
},60000).unref();
function expirePayments() {
  const timestamp=Date.now();
  let changed=false;
  for (const order of db.orders) {
    if (order.status!=='Ожидает оплаты' || !order.paymentExpiresAt || new Date(order.paymentExpiresAt).getTime()>timestamp) continue;
    changeStatus(order,'Отменена','system',config.paymentWindowMinutes);
    const details=botCopy[language(order.language)];
    enqueue('PAYMENT WINDOW EXPIRED #'+order.id+' · '+order.amount+' '+order.from+' · '+order.userId,order.userId,null,order.id);
    enqueue(details.orderCancelled+'\n'+details.orderLabel+' #'+order.id+' · '+order.amount+' '+order.from+'\n\n'+details.orderCancelledBody,order.userId,order.userId);
    changed=true;
  }
  if (changed) save();
}
setInterval(expirePayments,15000).unref();
server.listen(config.port,config.host,()=>{
  console.log('Lucky Exchange: http://'+config.host+':'+server.address().port);
  if (config.token) {
    telegram('getMe').then(async me=>{
      const expected=(process.env.BOT_EXPECTED_USERNAME||'').replace(/^@/,'').toLowerCase();
      if (expected && me.username?.toLowerCase()!==expected) {
        console.warn('Bot polling disabled: BOT_TOKEN belongs to @'+(me.username||'unknown')+'. Expected @'+expected+'.');
        return;
      }
      for (const lang of ['','en','de','fr','ru']) {
        try { await telegram('setMyCommands',{commands:commandsFor(lang||'en'),...(lang?{language_code:lang}:{})}); }
        catch { console.error('Could not update Telegram commands for '+(lang||'default')); }
        await new Promise(r=>setTimeout(r,900));
      }
      poll();setInterval(flush,3000).unref();
    }).catch(()=>console.error('Bot polling disabled: could not verify BOT_TOKEN.'));
  }
});

