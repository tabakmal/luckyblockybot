import {readFileSync} from 'node:fs';
import {config,validateConfig} from '../config.mjs';
import {languages,botCopy,commandsFor} from '../locale.mjs';
validateConfig();
if (!config.token) throw Error('Set BOT_TOKEN');
async function call(method,data,form=false) {
  const res=await fetch('https://api.telegram.org/bot'+config.token+'/'+method,{
    method:'POST',...(form?{}:{headers:{'Content-Type':'application/json'}}),
    body:form?data:JSON.stringify(data),signal:AbortSignal.timeout(20000)
  });
  const result=await res.json();
  if (!result.ok) throw Error(method+' failed ('+(result.error_code||res.status)+')');
  return result.result;
}
const me=await call('getMe',{});
if (me.username?.toLowerCase()!=='lucky_exchange_info_bot_bot') {
  console.warn('BOT_TOKEN belongs to @'+(me.username||'unknown')+'; expected @lucky_exchange_info_bot_bot. Profile not changed.');
  process.exit(0);
}
await call('setMyName',{name:'USDT Crypto Exchange | Buy & Sell Crypto'});
const description='Welcome to Lucky Exchange.\n\nExchange cryptocurrency and traditional currencies in a few simple steps. Choose a currency pair, review the indicative rate and send your request. Our exchange team will confirm availability and the final terms.';
await call('setMyDescription',{description:description+'\n\nExchange requests are currently disabled pending activation.'});
await call('setMyShortDescription',{short_description:'Crypto exchange information · Requests currently disabled'});
for (const lang of ['',...languages]) {
  try {await call('setMyCommands',{commands:commandsFor(lang||'en'),...(lang?{language_code:lang}:{})});}
  catch {console.warn('Could not update commands for '+(lang||'default'));}
}
await call('setChatMenuButton',{menu_button:{type:'web_app',text:'Open exchange',web_app:{url:config.url}}});
try {
  const form=new FormData();
  form.set('photo',JSON.stringify({type:'static',photo:'attach://avatar'}));
  form.set('avatar',new Blob([Buffer.from(readFileSync(new URL('./usdt-avatar.b64',import.meta.url),'utf8').trim(),'base64')],{type:'image/jpeg'}),'avatar.jpg');
  await call('setMyProfilePhoto',form,true);
} catch {console.warn('Profile photo could not be updated; use BotFather /setuserpic.');}
console.log('USDT bot profile and menu configured.');
