import {readFileSync} from 'node:fs';
import {config,validateConfig} from '../config.mjs';
import {languages,commandsFor} from '../locale.mjs';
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
const mode=process.env.BOT_PROFILE_MODE||'redirect';
const expected=(process.env.BOT_EXPECTED_USERNAME||'').replace(/^@/,'').toLowerCase();
const isRedirect=mode==='redirect';
const name=isRedirect?'USDT Crypto Exchange | Buy & Sell Crypto':'Lucky Exchange';
const description=isRedirect
  ? 'our bot @lucky_exch_bot_bot\n\nWelcome to Lucky Exchange.\n\nExchange cryptocurrency and traditional currencies in a few simple steps. Choose a currency pair, review the indicative rate and send your request. Our exchange team will confirm availability and the final terms.\n\nExchange requests are currently disabled pending activation.\n\nour bot @lucky_exch_bot_bot'
  : 'Welcome to Lucky Exchange.\n\nExchange cryptocurrency and traditional currencies in a few simple steps. Choose a currency pair, review the indicative rate and send your request. Our exchange team will confirm availability and the final terms.\n\nExchange requests are currently disabled pending activation.';
const me=await call('getMe',{});
if (expected && me.username?.toLowerCase()!==expected) {
  console.warn('BOT_TOKEN belongs to @'+(me.username||'unknown')+'; expected @'+expected+'. Profile not changed.');
  process.exit(0);
}
if (config.exchangeEnabled && !isRedirect) {
  const activeDescriptions={
    en:'Welcome to Lucky Exchange.\n\nExchange cryptocurrency and traditional currencies in a few simple steps. Choose a currency pair, review the indicative rate and send your request. Our exchange team will confirm availability and the final terms.',
    de:'Willkommen bei Lucky Exchange. Tauschen Sie Kryptowährungen und traditionelle Währungen in wenigen Schritten. Wählen Sie ein Währungspaar, prüfen Sie den Richtkurs und senden Sie Ihre Anfrage. Unser Team bestätigt Verfügbarkeit und endgültige Bedingungen.',
    fr:'Bienvenue chez Lucky Exchange. Échangez des cryptomonnaies et des devises traditionnelles en quelques étapes. Choisissez une paire, consultez le taux indicatif et envoyez votre demande. Notre équipe confirmera la disponibilité et les conditions finales.',
    ru:'Добро пожаловать в Lucky Exchange. Обменивайте криптовалюты и традиционные валюты в несколько шагов. Выберите пару, проверьте ориентировочный курс и отправьте заявку. Команда подтвердит доступность и окончательные условия.'
  };
  for (const lang of ['',...new Set(languages)]) {
    const locale=lang?{language_code:lang}:{};
    await call('setMyDescription',{description:activeDescriptions[lang||'en'],...locale});
    await call('setMyCommands',{commands:commandsFor(lang||'en'),...locale});
    await new Promise(r=>setTimeout(r,1200));
  }
  await call('setChatMenuButton',{menu_button:{type:'web_app',text:'Open exchange',web_app:{url:config.url}}});
  console.log('Active exchange description and commands updated.');
  process.exit(0);
}
const langs=['',...new Set(languages)];
for (const lang of langs) {
  const locale=lang?{language_code:lang}:{};
  await call('setMyName',{name,...locale});
  await call('setMyDescription',{description,...locale});
  await call('setMyShortDescription',{short_description:'',...locale});
  const commands=isRedirect?[{command:'start',description:'Open Lucky Exchange'}]:commandsFor(lang||'en');
  try {await call('setMyCommands',{commands,...locale});}
  catch {console.warn('Could not update commands for '+(lang||'default'));}
}
if (isRedirect) {
  await call('setChatMenuButton',{menu_button:{type:'default'}});
} else {
  await call('setChatMenuButton',{menu_button:{type:'web_app',text:'Open exchange',web_app:{url:config.url}}});
}
try {
  const form=new FormData();
  form.set('photo',JSON.stringify({type:'static',photo:'attach://avatar'}));
  const redirectBytes=Buffer.from(readFileSync(new URL('./usdt-avatar.b64',import.meta.url),'utf8').trim(),'base64');
  const photo=isRedirect?redirectBytes:readFileSync(new URL('../creative/avatar.png',import.meta.url));
  const type=isRedirect?'image/jpeg':'image/png', filename=isRedirect?'avatar.jpg':'avatar.png';
  form.set('avatar',new Blob([photo],{type}),filename);
  await call('setMyProfilePhoto',form,true);
} catch (e) {console.warn('Profile photo could not be updated:',String(e?.message||'unknown'));}
console.log((isRedirect?'Redirect':'Mini App')+' bot profile and menu configured.');
