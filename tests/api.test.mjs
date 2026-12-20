import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('API validates consent, isolates orders and deduplicates retries',async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'lucky-test-'));
  const proc=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{
    ...process.env,PORT:'0',HOST:'127.0.0.1',BOT_TOKEN:'',MINI_APP_URL:'',MANAGER_CHAT_ID:'',
    PRICE_MODE:'static',DATA_DIR:dir
  },stdio:['ignore','pipe','pipe']});
  try {
    const port=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('server startup timeout')),8000);
      proc.stdout.on('data',buf=>{const m=buf.toString().match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});
      proc.on('exit',code=>{clearTimeout(timeout);reject(Error('server exited '+code));});
    });
    const base='http://127.0.0.1:'+port;
    let cookie='';
    async function call(route,data,withCookie=true) {
      const headers={};
      if(withCookie && cookie) headers.cookie=cookie;
      if(data!==undefined) headers['content-type']='application/json';
      const r=await fetch(base+'/api/'+route,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data)});
      if(withCookie && r.headers.get('set-cookie')) cookie=r.headers.get('set-cookie').split(';')[0];
      return {status:r.status,data:await r.json()};
    }
    const catalog=await call('catalog');assert.ok(catalog.data.assets.length>=15);
    await call('orders');
    const quote=await call('quote',{from:'USDT',to:'EUR',amount:50});
    assert.equal(quote.data.result,45.77);
    const order={quoteId:quote.data.quoteId,requestKey:'test-request-123456',offer:true,privacy:true,
      version:catalog.data.version,serviceType:'crypto-cash',cashLocation:'Subotica',sourceAddressConfirmed:true,sourceNetwork:'TRC20',sourceAddress:'TTestAddress12345678',payout:'Наличные',method:'Криптокошелёк'};
    assert.equal((await call('orders',{...order,privacy:false})).status,400);
    assert.equal((await call('orders',{...order,sourceAddressConfirmed:false})).status,400);
    assert.equal((await call('orders',{...order,sourceNetwork:'invalid'})).status,400);
    const created=await call('orders',order);assert.equal(created.status,201);
    const retry=await call('orders',order);assert.equal(retry.data.id,created.data.id);
    assert.equal((await call('orders')).data.orders.length,1);
    const prematurePayment=await call('orders/'+created.data.id+'/payment-confirmed',{});
    assert.equal(prematurePayment.status,400,'payment confirmation stays locked until AML approval and manager instructions');
    assert.equal((await call('orders',undefined,false)).data.orders.length,0);
    const reverse=await call('quote',{from:'RUB',to:'USDT',amount:100,mode:'receive'});
    assert.equal(reverse.status,200);assert.ok(reverse.data.result>=100);
    const chart=await call('market/chart?code=BTC&days=7');
    assert.equal(chart.status,200);assert.equal(chart.data.source,'Модельный график');assert.ok(chart.data.points.length>1);
    assert.equal((await call('market/chart?code=BAD&days=1')).status,400);
    const cancel=await call('orders/'+created.data.id+'/cancel',{},false);assert.equal(cancel.status,400);
    const cancelled=await call('orders/'+created.data.id+'/cancel',{});
    assert.equal(cancelled.data.status,'Отменена');assert.equal(cancelled.data.events.length,2);
    assert.equal((await call('orders/'+created.data.id+'/cancel',{})).status,400);
    assert.equal((await call('orders')).data.orders[0].status,'Отменена');
    const cross=await fetch(base+'/api/quote',{method:'POST',headers:{'content-type':'application/json',origin:'https://example.org'},body:'{}'});
    assert.equal(cross.status,403);
  } finally {
    proc.kill();await new Promise(resolve=>proc.once('exit',resolve));
    rmSync(dir,{recursive:true,force:true});
  }
});

