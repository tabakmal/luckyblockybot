import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { ASSETS, calculateQuote, calculateRequestedQuote, verifyTelegram, canTransition, changeStatus, setAmlStatus, recordPaymentInstruction } from '../domain.mjs';

test('catalog has unique codes and networks for crypto',()=>{
  assert.equal(new Set(ASSETS.map(a=>a.code)).size,ASSETS.length);
  for (const a of ASSETS) if(a.kind==='crypto') assert.ok(a.networks.length);
});
test('quote includes fee and validates directions and limits',()=>{
  const q=calculateQuote('RUB','USDT',5000);
  assert.equal(q.result,49.75);
  assert.equal(q.feePercent,0.5);
  for (const args of [['RUB','USD',5000],['BTC','BTC',1],['RUB','USDT',0],['RUB','USDT',NaN],['RUB','USDT',100],['ABC','BTC',10]]) {
    assert.throws(()=>calculateQuote(...args));
  }
  assert.equal(calculateQuote('RUB','USDT',5000,{RUB:100,USDT:1}).result,49.75);
  assert.throws(()=>calculateQuote('RUB','USDT',5000,{RUB:100}));
});
test('Telegram signature, time and duplicate parameters',()=>{
  const token='test-token', now=1800000000;
  const p=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id:123,first_name:'Test'}),query_id:'q'});
  const check=[...p.entries()].sort(([a],[b])=>a<b?-1:1).map(([k,v])=>k+'='+v).join('\n');
  const secret=createHmac('sha256','WebAppData').update(token).digest();
  p.set('hash',createHmac('sha256',secret).update(check).digest('hex'));
  assert.equal(verifyTelegram(p.toString(),token,now).id,'123');
  assert.equal(verifyTelegram(p.toString(),'wrong',now),null);
  assert.equal(verifyTelegram(p.toString(),token,now+3601),null);
  p.append('user','{}');
  assert.equal(verifyTelegram(p.toString(),token,now),null);
});

test('reverse quote rounds the source up',()=>{
  const q=calculateRequestedQuote('RUB','USDT',100,'receive');
  assert.ok(q.result>=100);
  assert.ok(q.amount>=100/0.995*100);
  assert.throws(()=>calculateRequestedQuote('RUB','USDT',100,'invalid'));
});
test('order transitions stop at terminal states',()=>{
  const order={status:'На рассмотрении',created:new Date().toISOString()};
  assert.equal(canTransition(order.status,'Уточнение данных'),true);
  changeStatus(order,'Уточнение данных','manager');
  changeStatus(order,'Отменена','user');
  assert.equal(order.events.length,3);
  assert.throws(()=>changeStatus(order,'Обработана','manager'));
});

test('manual AML review is required before processing',()=>{
  const order={status:'На рассмотрении',amlStatus:'pending'};
  assert.throws(()=>changeStatus(order,'Обработана','manager'));
  assert.throws(()=>setAmlStatus(order,'approved','manager'));
  setAmlStatus(order,'review','manager');
  setAmlStatus(order,'approved','manager');
  assert.equal(order.amlHistory.length,2);
  changeStatus(order,'Ожидает оплаты','manager');
  changeStatus(order,'Обработана','manager');
  assert.throws(()=>setAmlStatus(order,'review','manager'));
});

test('payment instructions are saved only after AML approval and while payment is open',()=>{
  const order={status:'На рассмотрении',amlStatus:'pending',created:new Date().toISOString()};
  assert.throws(()=>recordPaymentInstruction(order,'Bank details'));
  setAmlStatus(order,'review','manager');setAmlStatus(order,'approved','manager');
  assert.throws(()=>recordPaymentInstruction(order,'Bank details'));
  changeStatus(order,'Ожидает оплаты','manager');
  const first=recordPaymentInstruction(order,'  Bank details\nTransfer reference  ','2026-12-20T18:00:00.000Z');
  assert.deepEqual(first,{text:'Bank details\nTransfer reference',at:'2026-12-20T18:00:00.000Z'});
  for(let i=0;i<21;i++) recordPaymentInstruction(order,'Instruction '+i);
  assert.equal(order.paymentInstructions.length,20);
  assert.equal(order.paymentInstructions[0].text,'Instruction 1');
  order.paymentConfirmedAt=new Date().toISOString();
  assert.throws(()=>recordPaymentInstruction(order,'late update'));
});
