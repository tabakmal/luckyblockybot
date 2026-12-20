import { createHmac, timingSafeEqual } from 'node:crypto';

export const DOC_VERSION = '2026-12-20-v6';
export const ASSETS = [
  {code:'RUB', name:'Российский рубль', kind:'fiat', rate:100, symbol:'₽'},
  {code:'USDT', name:'Tether', kind:'crypto', rate:1, symbol:'₮', networks:['TRC20','ERC20','BEP20']},
  {code:'BTC', name:'Bitcoin', kind:'crypto', rate:1/65000, symbol:'₿', networks:['Bitcoin']},
  {code:'ETH', name:'Ethereum', kind:'crypto', rate:1/3200, symbol:'Ξ', networks:['Ethereum','Arbitrum','Base']},
  {code:'USDC', name:'USD Coin', kind:'crypto', rate:1, symbol:'$', networks:['ERC20','Solana','Base','Arbitrum']},
  {code:'SOL', name:'Solana', kind:'crypto', rate:1/150, symbol:'◎', networks:['Solana']},
  {code:'BNB', name:'BNB', kind:'crypto', rate:1/600, symbol:'◆', networks:['BEP20']},
  {code:'TON', name:'Toncoin', kind:'crypto', rate:1/5, symbol:'◈', networks:['TON']},
  {code:'TRX', name:'TRON', kind:'crypto', rate:1/0.15, symbol:'△', networks:['TRON']},
  {code:'LTC', name:'Litecoin', kind:'crypto', rate:1/85, symbol:'Ł', networks:['Litecoin']},
  {code:'XRP', name:'XRP', kind:'crypto', rate:1/0.6, symbol:'✕', networks:['XRP Ledger']},
  {code:'DOGE', name:'Dogecoin', kind:'crypto', rate:1/0.12, symbol:'Ð', networks:['Dogecoin']},
  {code:'ADA', name:'Cardano', kind:'crypto', rate:1/0.45, symbol:'₳', networks:['Cardano']},
  {code:'AVAX', name:'Avalanche', kind:'crypto', rate:1/30, symbol:'▲', networks:['Avalanche C-Chain']},
  {code:'DOT', name:'Polkadot', kind:'crypto', rate:1/6, symbol:'●', networks:['Polkadot']},
  {code:'EUR', name:'Евро', kind:'fiat', rate:0.92, symbol:'€'},
  {code:'USD', name:'Доллар США', kind:'fiat', rate:1, symbol:'$'},
  {code:'KZT', name:'Казахстанский тенге', kind:'fiat', rate:500, symbol:'₸'},
  {code:'RSD', name:'Сербский динар', kind:'fiat', rate:108, symbol:'дин'},
];
export const getAsset = code => ASSETS.find(a=>a.code===code);
export function calculateQuote(from, to, amount, rates=null) {
  const a=getAsset(from), b=getAsset(to);
  if (!a || !b || from===to || (a.kind==='fiat' && b.kind==='fiat')) throw Error('Выберите доступное направление');
  if (typeof amount!=='number' || !Number.isFinite(amount) || amount<=0) throw Error('Введите корректную сумму');
  const decimals=a.kind==='fiat'?2:8;
  if (Number(amount.toFixed(decimals))!==amount) throw Error('Слишком много знаков после запятой');
  const ar=rates ? rates[from] : a.rate, br=rates ? rates[to] : b.rate;
  if (!Number.isFinite(ar) || !Number.isFinite(br) || ar<=0 || br<=0) throw Error("Курс недоступен");
  const usd=amount/ar;
  if (usd<10 || usd>10000) throw Error('Сумма должна быть от 10 до 10 000 USD в эквиваленте');
  const rate=br/ar;
  const result=Number((amount*rate*0.995).toFixed(b.kind==='fiat'?2:8));
  if (result<=0) throw Error('Слишком маленькая сумма');
  return {from,to,amount,result,rate:rate*0.995,baseRate:rate,feePercent:0.5,feeAmount:Number((amount*rate*0.005).toFixed(b.kind==='fiat'?2:8))};
}

export function calculateRequestedQuote(from,to,amount,mode='send',rates=null) {
  if (mode==='send') return calculateQuote(from,to,amount,rates);
  if (mode!=='receive' || !Number.isFinite(amount) || amount<=0) throw Error('Введите корректную сумму');
  const a=getAsset(from), b=getAsset(to);
  if (!a || !b || from===to || (a.kind==='fiat' && b.kind==='fiat')) throw Error('Выберите доступное направление');
  const decimals=b.kind==='fiat'?2:8;
  if (Number(amount.toFixed(decimals))!==amount) throw Error('Слишком много знаков после запятой');
  const ar=rates?rates[from]:a.rate, br=rates?rates[to]:b.rate;
  if (!Number.isFinite(ar) || !Number.isFinite(br) || ar<=0 || br<=0) throw Error('Курс недоступен');
  const scale=a.kind==='fiat'?100:100000000;
  const required=Math.ceil((amount/(br/ar*0.995))*scale-1e-8)/scale;
  return calculateQuote(from,to,required,rates);
}
export function verifyTelegram(raw, token, now=Math.floor(Date.now()/1000)) {
  if (!raw || !token || raw.length>16384) return null;
  try {
    const p=new URLSearchParams(raw);
    const hash=p.get('hash');
    if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || [...p.keys()].length!==new Set(p.keys()).size) return null;
    p.delete('hash');
    const check=[...p.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
    const secret=createHmac('sha256','WebAppData').update(token).digest();
    const expected=createHmac('sha256',secret).update(check).digest();
    if (!timingSafeEqual(expected,Buffer.from(hash,'hex'))) return null;
    const date=Number(p.get('auth_date'));
    if (!Number.isSafeInteger(date) || date>now+30 || now-date>3600) return null;
    const user=JSON.parse(p.get('user')||'null');
    return user && Number.isSafeInteger(user.id) && user.id>0 ? {id:String(user.id),name:String(user.first_name||'').slice(0,80)} : null;
  } catch { return null; }
}
export const COMMANDS=[
  {command:'start',description:'Открыть обменник'},
  {command:'exchange',description:'Открыть мини-приложение'},
  {command:'orders',description:'Мои заявки'},
  {command:'manager',description:'Связаться с менеджером'},
  {command:'about',description:'О Lucky Exchange'},
  {command:'privacy',description:'Политика конфиденциальности'},
  {command:'offer',description:'Договор оферты'},
  {command:'consent',description:'Согласие и документы'},
];

export const ORDER_STATES=['На рассмотрении','Уточнение данных','Ожидает оплаты','Обработана','Отменена'];
export function canTransition(from,to) {
  return (from===ORDER_STATES[0] && [ORDER_STATES[1],ORDER_STATES[2],ORDER_STATES[4]].includes(to)) ||
    (from===ORDER_STATES[1] && [ORDER_STATES[0],ORDER_STATES[2],ORDER_STATES[4]].includes(to)) ||
    (from===ORDER_STATES[2] && [ORDER_STATES[3],ORDER_STATES[4]].includes(to));
}
export const AML_STATES=['pending','review','approved','rejected'];
export function setAmlStatus(order,status,actor) {
  if (!actor || !AML_STATES.includes(status)) throw Error('Invalid AML status');
  if (['Ожидает оплаты','Обработана','Отменена'].includes(order.status)) throw Error('AML review is already closed for this request');
  const previous=order.amlStatus||'pending';
  if (previous===status) return;
  const allowed={pending:['review'],review:['pending','approved','rejected'],approved:['review'],rejected:['review']};
  if (!allowed[previous]?.includes(status)) throw Error('Invalid AML transition');
  order.amlStatus=status;order.amlHistory ||= [];
  order.amlHistory.push({from:previous,status,actor,at:new Date().toISOString()});
}
export function recordPaymentInstruction(order,text,at=new Date().toISOString()) {
  if (!order || order.status!=='Ожидает оплаты' || order.amlStatus!=='approved' || order.paymentConfirmedAt) throw Error('Payment instructions require approved AML and an open payment request');
  const instruction=typeof text==='string'?text.trim().slice(0,1500):'';
  if (!instruction) throw Error('Payment instructions cannot be empty');
  order.paymentInstructions ||= [];
  order.paymentInstructions.push({text:instruction,at});
  order.paymentInstructions=order.paymentInstructions.slice(-20);
  return order.paymentInstructions.at(-1);
}
export function changeStatus(order,status,actor,paymentWindowMinutes=30) {
  if (['Ожидает оплаты','Обработана'].includes(status) && order.amlStatus!=='approved') throw Error('Complete the manual AML review first');
  if (!canTransition(order.status,status)) throw Error('Недопустимый переход статуса');
  order.status=status;
  if (status==='Ожидает оплаты') order.paymentExpiresAt=new Date(Date.now()+paymentWindowMinutes*60_000).toISOString();
  if (status==='Отменена') order.paymentExpiresAt=null;
  order.events ||= [{status:'На рассмотрении',at:order.created}];
  order.events.push({status,at:new Date().toISOString(),actor});
}

