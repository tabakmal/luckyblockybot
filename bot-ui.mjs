import {readFileSync} from 'node:fs';
import {language} from './locale.mjs';

const labels={
  en:{open:'↗ Open exchange',manager:'💬 Contact a manager',about:'ⓘ About us',language:'◎ Language',home:'‹ Main menu',welcome:'Exchange desk',help:'Manager support'},
  de:{open:'↗ Umtausch öffnen',manager:'💬 Team kontaktieren',about:'ⓘ Über uns',language:'◎ Sprache',home:'‹ Hauptmenü',welcome:'Umtauschservice',help:'Support'},
  fr:{open:'↗ Ouvrir l’échange',manager:'💬 Contacter un conseiller',about:'ⓘ À propos',language:'◎ Langue',home:'‹ Menu principal',welcome:'Espace d’échange',help:'Assistance'},
  ru:{open:'↗ Открыть обмен',manager:'💬 Связаться с менеджером',about:'ⓘ О сервисе',language:'◎ Язык',home:'‹ Главное меню',welcome:'Обмен валют',help:'Поддержка'}
};
export const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const card=(title,body)=>'<b>'+escapeHtml(title)+'</b>\n\n'+escapeHtml(body);
export const uiLabels=lang=>labels[language(lang)];
export function navigation(lang,url) {
  const t=uiLabels(lang);
  return {inline_keyboard:[
    [{text:t.open,web_app:{url}}],
    [{text:t.manager,callback_data:'manager'}],
    [{text:t.about,callback_data:'nav:about'},{text:t.language,callback_data:'lang:choose'}]
  ]};
}
export function languageKeyboard(lang) {
  return {inline_keyboard:[
    [{text:'English',callback_data:'lang:en'},{text:'Deutsch',callback_data:'lang:de'},{text:'Français',callback_data:'lang:fr'}],
    [{text:'Русский',callback_data:'lang:ru'}],
    [{text:uiLabels(lang).home,callback_data:'nav:home'}]
  ]};
}
export function backKeyboard(lang) {
  return {inline_keyboard:[[{text:uiLabels(lang).home,callback_data:'nav:home'}]]};
}
export function welcomeCaption(lang,body) {
  return card('Lucky Exchange · '+uiLabels(lang).welcome,body);
}
export function welcomeImage(lang) {
  return readFileSync(new URL('./creative/bot/welcome-'+language(lang)+'.jpg',import.meta.url));
}
export function welcomeForm(chat,lang,body,url) {
  const form=new FormData();
  form.set('chat_id',String(chat));
  form.set('photo',new Blob([welcomeImage(lang)],{type:'image/jpeg'}),'lucky-exchange.jpg');
  form.set('caption',welcomeCaption(lang,body));
  form.set('parse_mode','HTML');
  form.set('reply_markup',JSON.stringify(navigation(lang,url)));
  return form;
}
