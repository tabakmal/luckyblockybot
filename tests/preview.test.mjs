import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('offline preview mock supports quotes and cancellation',async()=>{
  const html=readFileSync(new URL('../preview.html',import.meta.url),'utf8');
  const script=html.split('<script>')[1].split('</script>')[0];
  const boundary=script.indexOf('/* UI bootstrap */');
  assert.ok(boundary>0);
  const memory=new Map();
  const context=vm.createContext({URL,Response,Date,Math,Number,JSON,Map,location:{href:'file:///preview.html'},
    localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}});
  context.window=context;
  vm.runInContext(script.slice(0,boundary),context);
  async function call(route,data) {
    const response=await context.fetch('/api/'+route,data?{body:JSON.stringify(data)}:{});
    assert.equal(response.status,200);return response.json();
  }
  const catalog=await call('catalog');assert.equal(catalog.assets.length,19);
  const q=await call('quote',{from:'RUB',to:'USDT',amount:100,mode:'receive'});
  assert.ok(q.result>=100);
  const o=await call('orders',{quoteId:q.quoteId,requestKey:'test-123',offer:true,privacy:true,destinationConfirmed:true,destination:'TTestAddress12345',network:'TRC20'});
  const cancelled=await call('orders/'+o.id+'/cancel',{});
  assert.equal(cancelled.status,'Отменена');
  assert.equal((await call('orders')).orders.length,1);
});

test('wallet check page opens AML Rescan as a third-party service',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const translations=JSON.parse(readFileSync(new URL('../public/translations.json',import.meta.url),'utf8'));
  assert.match(html,/id="page-aml"/);
  assert.match(html,/https:\/\/get-check\.me\/\?r=JiOb6Fw04sCc/);
  assert.match(html,/data-external-aml/);
  assert.match(app,/aml:'Проверка кошелька'/);
  assert.match(html,/Отчёт AML Rescan не одобряет заявку автоматически/);
  for(const [key,values] of Object.entries(translations)) {
    assert.equal(values.length,4,`translation count for ${key}`);
    assert.ok(values.every(value=>typeof value==='string'&&value.trim()),`empty translation for ${key}`);
  }
});

test('request confirmation waits for AML, then reveals manager instructions',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const translations=JSON.parse(readFileSync(new URL('../public/translations.json',import.meta.url),'utf8'));
  assert.match(app,/showRequestConfirmation/);
  assert.match(app,/setInterval\(poll,5000\)/);
  assert.match(app,/paymentInstructions/);
  assert.match(server,/linkedOrder\s*&&\s*linkedOrder\.status==='Ожидает оплаты'\s*&&\s*linkedOrder\.amlStatus==='approved'/);
  assert.match(server,/payment-confirmed/);
  for(const key of ['Заявка принята','Ожидайте одобрения','Инструкции менеджера','Я выполнил инструкции']) {
    assert.equal(translations[key]?.length,4,`translation count for ${key}`);
  }
});
