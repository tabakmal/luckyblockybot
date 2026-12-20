const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat(window.LuckyLocale?.language||'en',{maximumFractionDigits:8}).format(n);
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n<1?4:2}).format(n);
const date=n=>new Intl.DateTimeFormat(window.LuckyLocale?.language||'en',{dateStyle:'short',timeStyle:'short'}).format(new Date(n));
const names={exchange:'Обмен',aml:'Проверка кошелька',orders:'Мои заявки',about:'О сервисе',support:'Поддержка'};
const routeKinds={'crypto-card':['crypto','fiat'],'crypto-crypto':['crypto','crypto'],'crypto-cash':['crypto','fiat']};
const routeDefaults={'crypto-card':['USDT','EUR'],'crypto-crypto':['USDT','BTC'],'crypto-cash':['USDT','EUR']};
const modal=$('#modal'), mb=$('#modalBody');
let tg=null, quoteTimer, quoteSeq=0, chartSeq=0, currentPage='exchange', modalKind='', requestPollTimer=null, activeRequestOrder=null;
const state={assets:[],from:'USDT',to:'EUR',route:'crypto-card',quote:null,version:'',busy:false,mode:'send',review:null,market:'BTC',days:1,orders:[],filter:'Все'};
let favorites=[];
try {favorites=JSON.parse(localStorage.getItem('lucky-favorites')||'[]');if(!Array.isArray(favorites)) favorites=[];} catch {}
const asset=code=>state.assets.find(a=>a.code===code);
const parseValue=el=>{
  let value=el.value.replace(/[\s\u00a0\u202f]/g,'');
  const lang=window.LuckyLocale?.language||'en';
  const parts=new Intl.NumberFormat(lang).formatToParts(12345.6);
  const group=parts.find(p=>p.type==='group')?.value, decimal=parts.find(p=>p.type==='decimal')?.value||'.';
  if(group && value.includes(group) && !(group===',' && /^\d+,\d{1,2}$/.test(value))) value=value.split(group).join('');
  return Number(value.replace(decimal,'.').replace(',','.'));
};
async function api(path,data) {
  const headers={'X-Lucky-Language':window.LuckyLocale?.language||'en'};
  if(data!==undefined) headers['Content-Type']='application/json';
  if(tg?.initData) headers['X-Telegram-Init-Data']=tg.initData;
  let res;
  try {res=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data)});}
  catch {throw Error('Нет соединения с сервером');}
  let obj;try {obj=await res.json();} catch {throw Error('Ошибка ответа сервера');}
  if(!res.ok) throw Error(obj.error||'Ошибка запроса');
  return obj;
}
function openSheet(title,kind) {
  modal.classList.remove('request-confirmation');modalKind=kind;$('#modalTitle').textContent=title;mb.replaceChildren();
  if(!modal.open) modal.showModal();
}
$('#closeModal').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});
modal.addEventListener('close',()=>{modalKind='';modal.classList.remove('request-confirmation');activeRequestOrder=null;if(requestPollTimer){clearInterval(requestPollTimer);requestPollTimer=null;}});
function page(name) {
  if(!names[name]) return;
  currentPage=name;
  for(const p of $$('.page')) p.hidden=p.id!=='page-'+name;
  for(const b of $$('[data-page]')) {
    b.classList.toggle('active',b.dataset.page===name);
    if(b.classList.contains('active')) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  }
  $('#crumb').textContent=window.LuckyLocale?.translate(names[name])||names[name];window.scrollTo(0,0);
  if(name==='orders') loadOrders();
  if(tg?.BackButton) {if(name==='exchange')tg.BackButton.hide();else tg.BackButton.show();}
}
document.addEventListener('click',e=>{
  const externalAml=e.target.closest('[data-external-aml]');
  if(externalAml&&tg?.openLink){e.preventDefault();tg.openLink(externalAml.href);return;}
  const nav=e.target.closest('[data-page]');if(nav){page(nav.dataset.page);return;}
  const doc=e.target.closest('[data-doc]');if(doc){showDoc(doc.dataset.doc);return;}
});
function coin(a) {
  return '<span class="coin" data-code="'+esc(a.code)+'" aria-hidden="true">'+esc(a.symbol)+'</span>';
}
function orderRoute(o) {
  if(o.serviceType) return o.serviceType;
  if(asset(o.from)?.kind==='fiat') return 'cash-crypto';
  if(asset(o.to)?.kind==='fiat') return 'crypto-card';
  return 'crypto-crypto';
}
function routeName(type) {
  const keys={'crypto-card':'Крипто → карта','crypto-crypto':'Крипто → крипто','crypto-cash':'Крипто → наличные','cash-crypto':'Наличные → крипто'};
  return window.LuckyLocale?.translate(keys[type]||keys['crypto-card'])||keys[type]||keys['crypto-card'];
}
function selectRoute(type) {
  if(!routeKinds[type]) return;
  state.route=type;[state.from,state.to]=routeDefaults[type];
  state.mode='send';state.quote=null;state.review=null;
  $('#amount').value='';$('#result').value='';$('#swap').hidden=type!=='crypto-crypto';
  for(const button of $$('.service-route')) {
    const active=button.dataset.route===type;
    button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
  }
  modal.close();renderDirection();calculate();
}
for(const button of $$('.service-route')) button.onclick=()=>selectRoute(button.dataset.route);
function routeAllows(side,candidate) {
  return candidate.kind===routeKinds[state.route][side==='from'?0:1];
}
function renderDirection() {
  $('#swap').hidden=state.route!=='crypto-crypto';
  for(const [side,code] of [['from',state.from],['to',state.to]]) {
    const a=asset(code);
    $('#'+side+'Button').innerHTML=coin(a)+esc(code)+icon('down');
    $('#'+side+'Button').setAttribute('aria-label','Выбрать валюту '+(side==='from'?'отправки':'получения')+', сейчас '+code);
    $('#'+side+'Type').textContent=a.kind==='fiat'?(window.LuckyLocale?.pick('FIAT','FIAT','Fiat','ФИАТ')||'FIAT'):(window.LuckyLocale?.pick('CRYPTO','Krypto','Crypto','КРИПТО')||'CRYPTO');
  }
  const a=asset(state.from);
  const amounts=a.code==='RUB'?[5000,10000,25000,50000]:a.kind==='fiat'?[50,100,250,500]:
    ['BTC','ETH'].includes(a.code)?[0.001,0.01,0.05,0.1]:[1,10,50,100];
  const quick=$('#quick');quick.replaceChildren();
  for(const n of amounts) {
    const b=document.createElement('button');b.textContent=fmt(n)+' '+a.code;
    b.onclick=()=>{state.mode='send';$('#amount').value=new Intl.NumberFormat(window.LuckyLocale?.language||'en',{useGrouping:false,maximumFractionDigits:8}).format(n);calculate();};quick.append(b);
  }
}
function picker(side) {
  openSheet('Выберите валюту','picker');
  mb.innerHTML='<div class="search-wrap">'+icon('search')+'<input id="assetSearch" placeholder="Название или тикер" aria-label="Поиск валюты"></div><div class="filter-row" id="assetFilters" style="margin-top:10px"></div><div class="asset-list" id="assetList"></div>';
  let filter='Все';
  const filters=$('#assetFilters'), list=$('#assetList'), search=$('#assetSearch');
  function render() {
    filters.replaceChildren();
    for(const f of ['Все','Избранное','Крипто','Фиат']) {
      const b=document.createElement('button');b.textContent=f;b.className=f===filter?'selected':'';
      b.onclick=()=>{filter=f;render();};filters.append(b);
    }
    list.replaceChildren();
    const other=asset(side==='from'?state.to:state.from);
    const q=search.value.trim().toLowerCase();
    const items=state.assets.filter(a=>a.code!==other.code && routeAllows(side,a) &&
      (a.code+' '+a.name+' '+(window.LuckyLocale?.translate(a.name)||'')).toLowerCase().includes(q) &&
      (filter==='Все'||(filter==='Избранное'&&favorites.includes(a.code))||(filter==='Крипто'&&a.kind==='crypto')||(filter==='Фиат'&&a.kind==='fiat')));
    for(const a of items) {
      const row=document.createElement('div');row.className='asset-row';
      const select=document.createElement('button');select.className='asset-select';
      select.innerHTML=coin(a)+'<span><strong>'+esc(a.code)+'</strong><small>'+esc(a.name)+'</small></span>';
      select.onclick=()=>{state[side]=a.code;modal.close();state.mode='send';renderDirection();calculate();};
      const star=document.createElement('button');star.className='star'+(favorites.includes(a.code)?' on':'');
      star.innerHTML=icon('star');star.setAttribute('aria-label','Избранное '+a.code);star.setAttribute('aria-pressed',String(favorites.includes(a.code)));
      star.onclick=()=>{
        favorites=favorites.includes(a.code)?favorites.filter(c=>c!==a.code):[...favorites,a.code];
        try{localStorage.setItem('lucky-favorites',JSON.stringify(favorites));}catch{}
        render();
      };
      row.append(select,star);list.append(row);
    }
    if(!items.length) list.innerHTML='<div class="empty">Валюты не найдены.</div>';
  }
  search.oninput=render;render();
}
$('#fromButton').onclick=()=>picker('from');
$('#toButton').onclick=()=>picker('to');
$('#swap').onclick=()=>{
  if(state.route==='crypto-crypto') {
    [state.from,state.to]=[state.to,state.from];
    state.mode='send';renderDirection();calculate();return;
  }
  selectRoute(state.route==='crypto-card'?'crypto-cash':'crypto-card');
};
function setMessage(text,kind='') {
  $('#formMessage').textContent=text;$('#formMessage').className='form-message '+kind;
}
function updateTTL() {
  const q=state.quote;
  const left=q?Math.max(0,Math.ceil((q.expires-Date.now())/1000)):0;
  $('#ttl').textContent=left?left+'s':'Обновить';
  $('#review').disabled=!left||state.busy;
  if(q&&!left) setMessage('Расчёт устарел. Обновите курс.');
}
function calculate() {
  state.quote=null;const seq=++quoteSeq;clearTimeout(quoteTimer);
  const other=state.mode==='send'?$('#result'):$('#amount');other.value='';
  $('#rate').textContent='—';$('#fee').textContent='0,5%';updateTTL();
  const n=parseValue(state.mode==='send'?$('#amount'):$('#result'));
  if(!Number.isFinite(n)||n<=0) {setMessage('Введите сумму для расчёта.');return;}
  setMessage('Рассчитываем курс…');
  quoteTimer=setTimeout(async()=>{
    try {
      const q=await api('quote',{from:state.from,to:state.to,amount:n,mode:state.mode});
      if(seq!==quoteSeq) return;
      state.quote=q;other.value=fmt(state.mode==='send'?q.result:q.amount);
      if(state.mode==='receive' && document.activeElement!==$('#result')) $('#result').value=fmt(q.result);
      $('#rate').textContent='1 '+q.from+' = '+fmt(q.baseRate)+' '+q.to;
      $('#fee').textContent=fmt(q.feePercent)+'% · '+fmt(q.feeAmount)+' '+q.to;
      setMessage('Источник: '+q.priceSource+'. Условия уточняет менеджер.');
      updateTTL();
    } catch(e) {if(seq===quoteSeq){setMessage(e.message,'error');updateTTL();}}
  },250);
}
$('#amount').oninput=()=>{state.mode='send';calculate();};
$('#result').oninput=()=>{state.mode='receive';calculate();};
$('#result').onblur=()=>{if(state.mode==='receive' && state.quote) $('#result').value=fmt(state.quote.result);};
$('#refresh').onclick=calculate;
setInterval(updateTTL,1000);
function renderMarketTabs() {
  const box=$('#marketTabs');box.replaceChildren();
  for(const code of ['BTC','ETH','SOL','USDT']) {
    const b=document.createElement('button');b.textContent=code;b.className=state.market===code?'selected':'';
    b.onclick=()=>{state.market=code;renderMarketTabs();loadChart();};box.append(b);
  }
  for(const b of $$('[data-days]')) b.classList.toggle('selected',Number(b.dataset.days)===state.days);
}
for(const b of $$('[data-days]')) b.onclick=()=>{state.days=Number(b.dataset.days);renderMarketTabs();loadChart();};
function drawChart(points) {
  const vals=points.map(p=>p[1]), low=Math.min(...vals), high=Math.max(...vals);
  const span=high-low||Math.max(high*.001,1e-8);
  const coords=vals.map((v,i)=>[320*i/(vals.length-1),120-(v-low)/span*105]);
  const line=coords.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ');
  $('#chartLine').setAttribute('d',line);$('#chartArea').setAttribute('d',line+' L320 135 L0 135 Z');
}
async function loadChart() {
  const seq=++chartSeq;
  $('#marketPrice').textContent='—';$('#marketChange').textContent='Загрузка…';$('#chartSource').textContent='';
  $('#chartLine').setAttribute('d','');$('#chartArea').setAttribute('d','');
  try {
    const data=await api('market/chart?code='+state.market+'&days='+state.days);
    if(seq!==chartSeq) return;
    const first=data.points[0][1], last=data.points.at(-1)[1], change=(last/first-1)*100;
    $('#marketPrice').textContent=usd(last);
    $('#marketChange').textContent=(change>=0?'+':'')+change.toFixed(2)+'% / '+(state.days===1?'24h':'7d');
    $('#chartSource').textContent=data.source;drawChart(data.points);
  } catch(e) {if(seq===chartSeq) $('#marketChange').textContent=e.message;}
}
function newKey() {
  if(crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function options(items,selected) {
  return items.map(v=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(v)+'</option>').join('');
}
function beginReview() {
  if(!state.quote || state.quote.expires<=Date.now()) {setMessage('Обновите расчёт.','error');return;}
  const a=asset(state.quote.from), b=asset(state.quote.to);
  state.review={quote:state.quote,key:newKey(),draft:{
    sourceNetwork:a.networks?.[0]||'',network:b.networks?.[0]||'',
    method:'Криптокошелёк',
    payout:state.route==='crypto-cash'?'Наличные':'Банковская карта',sourceAddress:'',sourceAddressConfirmed:false,destination:'',memo:'',cashLocation:'',destinationConfirmed:false,offer:false,privacy:false
  }};
  renderReview();
}
$('#review').onclick=beginReview;
function renderReview() {
  const r=state.review;if(!r) return;
  const q=r.quote, d=r.draft, a=asset(q.from), b=asset(q.to);
  openSheet('Проверка заявки','review');
  mb.innerHTML=`<div class="review-summary">
    <div class="quote-line"><span>Отдаёте</span><strong>${esc(fmt(q.amount)+' '+q.from)}</strong></div>
    <div class="quote-line"><span>Получаете</span><strong>${esc(fmt(q.result)+' '+q.to)}</strong></div>
    <div class="quote-line"><span>Тип обмена</span><strong>${esc(routeName(state.route))}</strong></div>
    <div class="quote-line"><span>Комиссия</span><strong>${esc(fmt(q.feePercent)+'% · '+fmt(q.feeAmount)+' '+q.to)}</strong></div>
  </div>
  <form id="reviewForm">
    ${a.networks?`<div class="modal-section"><label class="input-label" for="sourceNetwork">Сеть отправки</label><select id="sourceNetwork" name="sourceNetwork">${options(a.networks,d.sourceNetwork)}</select></div>`:''}
    ${a.kind==='crypto'?`<div class="modal-section">
      <label class="input-label" for="sourceAddress">Адрес кошелька отправки</label>
      <input id="sourceAddress" class="text-input" name="sourceAddress" maxlength="150" autocomplete="off" placeholder="Адрес кошелька для AML-проверки" value="${esc(d.sourceAddress)}">
      <div class="hint">Перед оплатой оператор вручную проверит криптокошелёк. Не отправляйте средства до подтверждения AML-проверки и получения реквизитов.</div>
      <label class="check"><input type="checkbox" name="sourceAddressConfirmed" ${d.sourceAddressConfirmed?'checked':''}><span>Адрес отправки подтверждён</span></label>
    </div>`:''}
    <div class="modal-section"><label class="input-label" for="method">Способ отправки</label><select id="method" name="method">${options(a.kind==='crypto'?['Криптокошелёк']:['Наличные'],d.method)}</select></div>
    ${state.route==='crypto-cash'?`<div class="modal-section"><label class="input-label" for="cashLocation">Город получения наличных</label><input id="cashLocation" class="text-input" name="cashLocation" minlength="2" maxlength="80" autocomplete="address-level2" placeholder="Город получения наличных" value="${esc(d.cashLocation)}"><div class="hint">Укажите город, точное место согласуйте с менеджером.</div></div>`:''}
    ${b.kind==='crypto'?`<div class="modal-section">
      <label class="input-label" for="network">Сеть получения</label><select id="network" name="network">${options(b.networks,d.network)}</select>
      <label class="input-label" for="destination">Адрес получения</label><input id="destination" class="text-input" name="destination" maxlength="150" autocomplete="off" placeholder="Адрес кошелька" value="${esc(d.destination)}">
      <label class="input-label" for="memo">Memo / Tag при необходимости</label><input id="memo" class="text-input" name="memo" maxlength="80" autocomplete="off" placeholder="Необязательно" value="${esc(d.memo)}">
      <div class="hint">Проверьте сеть, адрес и тег у получателя. Адрес кошелька будет проверен оператором в рамках AML до согласования обмена.</div><label class="check"><input type="checkbox" name="destinationConfirmed" ${d.destinationConfirmed?'checked':''}><span>Адрес и сеть проверены</span></label>
    </div>`:`<div class="modal-section"><label class="input-label" for="payout">Способ получения</label><select id="payout" name="payout">${options(state.route==='crypto-card'?['Банковская карта']:['Наличные'],d.payout)}</select><div class="hint">Реквизиты или место получения согласуйте с менеджером.</div></div>`}
    <label class="check"><input type="checkbox" name="offer" ${d.offer?'checked':''}><span>Принимаю <button type="button" class="text-link" data-review-doc="offer">договор оферты</button></span></label>
    <label class="check"><input type="checkbox" name="privacy" ${d.privacy?'checked':''}><span>Подтверждаю ознакомление с <button type="button" class="text-link" data-review-doc="privacy">политикой конфиденциальности</button></span></label>
    <p id="reviewError" class="modal-note" role="status"></p>
    <button type="submit" id="sendOrder" class="primary">Отправить заявку ${icon('arrow')}</button>
  </form>`;
  const form=$('#reviewForm');
  function capture() {
    const f=new FormData(form);
    for(const k of ['sourceNetwork','network','method','payout','sourceAddress','destination','memo','cashLocation']) if(f.has(k)) d[k]=String(f.get(k)).trim();
    d.offer=f.has('offer');d.privacy=f.has('privacy');d.destinationConfirmed=f.has('destinationConfirmed');d.sourceAddressConfirmed=f.has('sourceAddressConfirmed');
  }
  function validate() {
    capture();
    const expired=q.expires<=Date.now();
    $('#sendOrder').disabled=state.busy||expired||!d.offer||!d.privacy||
      (a.kind==='crypto'&&(!d.sourceAddressConfirmed||d.sourceAddress.length<12||d.sourceAddress.length>150||!/^[a-zA-Z0-9:_\-.]+$/.test(d.sourceAddress)))||
      (b.kind==='crypto' && (!d.destinationConfirmed || d.destination.length<12 || !/^[a-zA-Z0-9:_\-.]+$/.test(d.destination) || (d.memo && !/^[a-zA-Z0-9_-]{1,80}$/.test(d.memo))))||
      (state.route==='crypto-cash'&&(d.cashLocation.length<2||d.cashLocation.length>80));
    if(expired) {$('#reviewError').innerHTML='Расчёт устарел. <button type="button" class="text-link" id="newQuote">Обновить курс</button>';
      $('#newQuote').onclick=()=>{modal.close();calculate();};}
  }
  form.addEventListener('input',validate);form.addEventListener('change',validate);
  for(const link of $$('[data-review-doc]')) link.onclick=e=>{e.preventDefault();capture();showDoc(link.dataset.reviewDoc,true);};
  form.onsubmit=async e=>{
    e.preventDefault();validate();if($('#sendOrder').disabled) return;
    state.busy=true;$('#sendOrder').disabled=true;$('#reviewError').textContent='Отправляем…';
    try {
      const o=await api('orders',{...d,serviceType:state.route,quoteId:q.quoteId,requestKey:r.key,version:state.version});
      state.quote=null;state.review=null;updateTTL();
      setMessage('Заявка '+o.id+' создана.','success');
      showRequestConfirmation({...o,amount:q.amount,result:q.result,from:q.from,to:q.to,serviceType:state.route,
        sourceNetwork:d.sourceNetwork,network:d.network,payout:d.payout,cashLocation:d.cashLocation,amlStatus:'pending',paymentInstructions:[]});
      tg?.HapticFeedback?.notificationOccurred('success');
    } catch(err) {if($('#reviewError')) $('#reviewError').textContent=err.message;}
    finally {state.busy=false;updateTTL();if($('#reviewForm')) validate();}
  };
  validate();
  const expiry=setInterval(()=>{
    if(!modal.open || modalKind!=='review' || state.review!==r) {clearInterval(expiry);return;}
    if(q.expires<=Date.now()) {validate();clearInterval(expiry);}
  },1000);
}
async function showDoc(type,back=false) {
  openSheet(type==='privacy'?'Политика конфиденциальности':'Договор оферты','doc');
  mb.textContent='Загрузка…';
  try {
    const doc=await api('docs/'+type);
    if(modalKind!=='doc') return;
    const text=document.createElement('div');text.className='doc-text';text.textContent=doc.text;
    mb.replaceChildren(text);
    if(back) {
      const b=document.createElement('button');b.className='secondary';b.style.marginTop='12px';b.textContent='Вернуться к заявке';
      b.onclick=renderReview;mb.append(b);
    }
  } catch(e) {mb.textContent=e.message;}
}
function amlText(status) {
  const labels={pending:['Pending','Ausstehend','En attente','Ожидает проверки'],review:['In review','In Prüfung','En cours d’examen','На проверке'],
    approved:['Approved','Freigegeben','Approuvé','Одобрена'],rejected:['Not approved','Nicht freigegeben','Non approuvé','Не одобрена']};
  return window.LuckyLocale?.pick(...(labels[status]||labels.pending))||'Pending';
}
const l10n=value=>window.LuckyLocale?.translate(value)||value;
function requestDetailsRows(o) {
  const rows=[
    [l10n('Заявка'),'#'+o.id],
    [l10n('Отдаёте'),fmt(o.amount)+' '+o.from],
    [l10n('Получаете'),fmt(o.result)+' '+o.to]
  ];
  const networks=[o.sourceNetwork,o.network].filter(Boolean);
  if(networks.length) rows.push([l10n('Сеть'),networks.join(' → ')]);
  if(o.payout) rows.push([l10n('Способ получения'),[o.payout,o.cashLocation].filter(Boolean).join(' · ')]);
  return rows;
}
function requestView(o) {
  const instructions=Array.isArray(o.paymentInstructions)?o.paymentInstructions:[];
  if(o.status==='Отменена') return {kind:'cancelled',title:'Заявка отменена',body:'Срок оплаты истёк или оператор закрыл заявку. Можно создать новую — курс пересчитается.',cta:'Создать новую заявку'};
  if(o.status==='Обработана') return {kind:'done',title:'Обмен завершён',body:'Менеджер отметил заявку обработанной.',cta:'Открыть мои заявки'};
  if(o.status==='Уточнение данных') return {kind:'attention',title:'Нужно уточнить детали',body:'Оператор запросил дополнительную информацию. Напишите менеджеру, чтобы продолжить.',cta:'Связаться с менеджером'};
  if(o.paymentConfirmedAt) return {kind:'approved',title:'Инструкции выполнены',body:'Отметка отправлена менеджеру. Он вручную проверит поступление.',cta:'Отправлено менеджеру'};
  if(o.status==='Ожидает оплаты'&&instructions.length) return {kind:'approved',title:'Заявка принята — можно оплачивать',body:'Проверка AML пройдена. Сверьте инструкции менеджера перед отправкой средств.',cta:'Я выполнил инструкции'};
  if(o.status==='Ожидает оплаты') return {kind:'approved',title:'Проверка AML пройдена',body:'Менеджер готовит реквизиты. Этот экран обновится, когда инструкции появятся.',cta:'Ожидайте реквизиты'};
  if(o.amlStatus==='approved') return {kind:'approved',title:'Проверка AML пройдена',body:'Менеджер подтвердит условия и отправит инструкции по заявке.',cta:'Ожидайте менеджера'};
  return {kind:'pending',title:'Заявка принята',body:'Оператор проверяет адрес кошелька перед передачей реквизитов.',cta:'Ожидайте одобрения'};
}
function renderRequestConfirmation(o) {
  const view=requestView(o), instructions=Array.isArray(o.paymentInstructions)?o.paymentInstructions:[];
  const rows=requestDetailsRows(o).map(([label,value])=>`<div class="request-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
  const instructionMarkup=instructions.length?`<section class="request-instructions"><h3>${esc(l10n('Инструкции менеджера'))}</h3>${instructions.map(item=>`<pre>${esc(item.text)}</pre>`).join('')}</section>`:'';
  const note=instructions.length?l10n('Если реквизиты или сеть отличаются от согласованных, свяжитесь с менеджером до перевода.'):l10n('Экран обновится сам после решения оператора и сообщения с инструкциями.');
  const clickable=['cancelled','done','attention'].includes(view.kind)||(view.kind==='approved'&&instructions.length&&!o.paymentConfirmedAt);
  mb.innerHTML=`<section class="request-card" aria-live="polite">
    <div class="request-heading"><span class="request-dot ${esc(view.kind)}"></span><div><h2>${esc(l10n(view.title))}</h2><p>${esc(l10n(view.body))}</p></div></div>
    <div class="request-details">${rows}</div>
    ${instructionMarkup}
    <button class="request-cta ${clickable?'':'waiting'}" id="requestAction" ${clickable?'':'disabled'}>${esc(l10n(view.cta))}${clickable?' '+icon('arrow'):''}</button>
    <p id="requestError" class="request-error" role="status" hidden></p>
    <p class="request-footnote">${esc(note)}</p>
  </section>`;
  $('#requestAction').onclick=async()=>{
    if(view.kind==='cancelled'){modal.close();page('exchange');return;}
    if(view.kind==='done'){modal.close();page('orders');return;}
    if(view.kind==='attention'){modal.close();page('support');$('#supportText').value='Вопрос по заявке '+o.id+': ';return;}
    const button=$('#requestAction');button.disabled=true;button.textContent=l10n('Отправляем менеджеру…');
    try {
      const result=await api('orders/'+encodeURIComponent(o.id)+'/payment-confirmed',{});
      activeRequestOrder={...activeRequestOrder,paymentConfirmedAt:result.paymentConfirmedAt};
      renderRequestConfirmation(activeRequestOrder);
      tg?.HapticFeedback?.notificationOccurred('success');
    } catch(error) {button.disabled=false;button.textContent=l10n(view.cta);const message=$('#requestError');message.textContent=error.message;message.hidden=false;}
  };
}
function showRequestConfirmation(order) {
  activeRequestOrder=order;
  openSheet('','request');modal.classList.add('request-confirmation');renderRequestConfirmation(order);
  const poll=async()=>{
    if(!modal.open||modalKind!=='request'||document.hidden) return;
    try {
      const response=await api('orders');
      const latest=response.orders.find(item=>item.id===activeRequestOrder?.id);
      if(latest&&JSON.stringify(latest)!==JSON.stringify(activeRequestOrder)) {
        activeRequestOrder=latest;renderRequestConfirmation(latest);
      }
    } catch {}
  };
  if(requestPollTimer) clearInterval(requestPollTimer);
  requestPollTimer=setInterval(poll,5000);
}
function statusClass(s) {return s==='Обработана'?'done':s==='Отменена'?'cancelled':'';}
function statusBadge(s) {return '<span class="status '+statusClass(s)+'">'+esc(s)+'</span>';}
async function loadOrders(openId=null) {
  $('#orderList').innerHTML='<div class="empty">Загрузка…</div>';
  try {
    const r=await api('orders');state.orders=r.orders;renderOrders();
    if(openId) {const o=state.orders.find(x=>x.id===openId);if(o) orderDetails(o);}
  } catch(e) {$('#orderList').textContent=e.message;}
}
function renderOrders() {
  const filters=$('#orderFilters');filters.replaceChildren();
  for(const f of ['Все','В работе','Обработаны','Отменены']) {
    const b=document.createElement('button');b.textContent=f;b.className=f===state.filter?'selected':'';
    b.onclick=()=>{state.filter=f;renderOrders();};filters.append(b);
  }
  const list=$('#orderList');list.replaceChildren();
  const query=$('#orderSearch').value.trim().toLowerCase();
  const orders=state.orders.filter(o=>(o.id+' '+o.from+' '+o.to).toLowerCase().includes(query) &&
    (state.filter==='Все'||(state.filter==='В работе'&&['На рассмотрении','Уточнение данных','Ожидает оплаты'].includes(o.status))||
    (state.filter==='Обработаны'&&o.status==='Обработана')||(state.filter==='Отменены'&&o.status==='Отменена')));
  if(!orders.length) {
    const e=document.createElement('div');e.className='empty';e.textContent='Заявок в этой категории пока нет.';list.append(e);
    if(!state.orders.length) {
      const b=document.createElement('button');b.className='secondary';b.textContent='Перейти к обмену';b.onclick=()=>page('exchange');list.append(b);
    }
    return;
  }
  for(const o of orders) {
    const b=document.createElement('button');b.className='order-row';
    b.innerHTML='<span><strong>'+esc(fmt(o.amount)+' '+o.from+' → '+fmt(o.result)+' '+o.to)+'</strong><small>'+esc(o.id+' · '+date(o.created))+'</small></span>'+statusBadge(o.status);
    b.onclick=()=>orderDetails(o);list.append(b);
  }
}
$('#orderSearch').oninput=renderOrders;
$('#reloadOrders').onclick=()=>loadOrders();
setInterval(async()=>{
  if(currentPage!=='orders'||modal.open||document.hidden) return;
  try {
    const {orders}=await api('orders');
    if(JSON.stringify(orders)!==JSON.stringify(state.orders)) {state.orders=orders;renderOrders();}
  } catch {}
},20000);
function orderDetails(o) {
  openSheet('Заявка '+o.id,'order');
  const events=o.events||[{status:o.status,at:o.created}];
  mb.innerHTML=`<div class="review-summary">
    <div class="quote-line"><span>Отдаёте</span><strong>${esc(fmt(o.amount)+' '+o.from)}</strong></div>
    <div class="quote-line"><span>Получаете</span><strong>${esc(fmt(o.result)+' '+o.to)}</strong></div>
    ${o.sourceAddress?`<div class="quote-line"><span>Адрес кошелька отправки</span><strong>${esc(o.sourceAddress)}</strong></div>`:''}
    ${o.destination?`<div class="quote-line"><span>Адрес получения</span><strong>${esc(o.destination)}</strong></div>`:''}
    <div class="quote-line"><span>Статус</span>${statusBadge(o.status)}</div>
    <div class="quote-line"><span>Тип обмена</span><strong>${esc(routeName(orderRoute(o)))}</strong></div>
    <div class="quote-line"><span>AML</span><strong>${esc(amlText(o.amlStatus))}</strong></div>
    ${o.paymentExpiresAt&&o.status==='Ожидает оплаты'?`<div class="quote-line"><span>Оплатить до</span><strong>${esc(date(o.paymentExpiresAt))}</strong></div>`:''}
    ${o.network?`<div class="quote-line"><span>Сеть</span><strong>${esc(o.network)}</strong></div>`:''}
    <div class="quote-line"><span>Отправка</span><strong>${esc(o.method)}</strong></div>
    ${o.paymentConfirmedAt?`<div class="quote-line"><span>${esc(l10n('Оплата отмечена'))}</span><strong>${esc(date(o.paymentConfirmedAt))}</strong></div>`:''}
  </div>
  ${(o.paymentInstructions||[]).length?`<section class="order-instructions"><h3>${esc(l10n('Инструкции менеджера'))}</h3>${o.paymentInstructions.map(item=>`<pre>${esc(item.text)}</pre>`).join('')}</section>`:''}
  ${o.status==='На рассмотрении'?'<p class="modal-note">Перед оплатой оператор вручную проверит криптокошелёк. Не отправляйте средства до подтверждения AML-проверки и получения инструкций.</p>':o.status==='Ожидает оплаты'?'<p class="modal-note">Проверка AML пройдена. Сначала дождитесь сообщения оператора с реквизитами и не переводите деньги заранее.</p>':o.status==='Отменена'?'<p class="modal-note">'+((events.at(-1)?.actor==='user')?'Вы сами отменили заявку. Можно создать новую.':'Истёк срок оплаты или оператор закрыл заявку. Можно создать новую — курс пересчитается.')+'</p>':''}
  ${o.cashLocation?'<p class="hint">Город: '+esc(o.cashLocation)+'</p>':''}
  <div class="timeline">${events.map(e=>'<div><strong>'+esc(e.status)+'</strong><div class="hint">'+esc(date(e.at))+'</div></div>').join('')}</div>
  <div class="modal-actions"><button class="secondary" id="orderHelp">Поддержка</button>
  ${o.status==='Ожидает оплаты'&&(o.paymentInstructions||[]).length&&!o.paymentConfirmedAt?`<button class="primary" id="confirmPayment">${esc(l10n('Я выполнил инструкции'))}</button>`:''}
  ${['На рассмотрении','Уточнение данных'].includes(o.status)?'<button class="secondary" id="cancelOrder">Отменить</button>':''}</div>`;
  $('#orderHelp').onclick=()=>{modal.close();page('support');$('#supportText').value='Вопрос по заявке '+o.id+': ';};
  if($('#confirmPayment')) $('#confirmPayment').onclick=async()=>{
    const button=$('#confirmPayment');button.disabled=true;
    try {await api('orders/'+encodeURIComponent(o.id)+'/payment-confirmed',{});await loadOrders(o.id);}
    catch(error){button.disabled=false;setMessage(error.message,'error');}
  };
  if($('#cancelOrder')) $('#cancelOrder').onclick=()=>{
    openSheet('Отменить заявку?','cancel');
    mb.innerHTML='<p class="modal-note">Заявка '+esc(o.id)+' будет отменена.</p><div class="modal-actions"><button id="confirmCancel" class="primary">Отменить заявку</button><button id="keepOrder" class="secondary">Назад</button></div><p id="cancelError" role="status"></p>';
    $('#keepOrder').onclick=()=>orderDetails(o);
    $('#confirmCancel').onclick=async()=>{
      $('#confirmCancel').disabled=true;
      try {await api('orders/'+o.id+'/cancel',{});modal.close();await loadOrders();}
      catch(e){$('#cancelError').textContent=e.message;$('#confirmCancel').disabled=false;}
    };
  };
}
$('#supportForm').onsubmit=async e=>{
  e.preventDefault();const b=e.currentTarget.querySelector('button[type=submit]'), msg=$('#supportMessage');
  b.disabled=true;msg.textContent='Отправляем…';
  try {
    const r=await api('support',{message:$('#supportText').value});
    msg.textContent=r.ok?'Обращение поставлено в очередь менеджеру.':'Поддержка сейчас недоступна.';
    if(r.ok) $('#supportText').value='';
  } catch(err){msg.textContent=err.message;}
  finally{b.disabled=false;}
};
function showPausedExchange(notice) {
  const pick=(en,de,fr,ru)=>window.LuckyLocale?.pick(en,de,fr,ru)||en;
  const title=pick('Exchange unavailable','Umtausch nicht verfügbar','Échange indisponible','Обмен недоступен');
  const details=pick('Details','Details','Détails','Подробнее');
  const banner=document.createElement('section');
  banner.className='help-card activation-banner';
  banner.setAttribute('role','status');
  const heading=document.createElement('strong');heading.textContent=title;
  const copy=document.createElement('p');copy.textContent=notice;
  const button=document.createElement('button');button.type='button';button.className='help-link';button.textContent=details;
  button.onclick=()=>{openSheet(title,'activation');const p=document.createElement('p');p.className='modal-note';p.textContent=notice;mb.append(p);};
  banner.append(heading,copy,button);
  $('.service-routes').before(banner);
  for(const el of $('.service-route, #amount, #result, #fromButton, #toButton, #swap, #refresh, #quick button')) el.disabled=true;
  $('#review').disabled=true;
  $('#formMessage').textContent=notice;
}
async function init() {
  if(location.hash.includes('tgWebAppData')||window.TelegramWebviewProxy||window.Telegram?.WebApp) {
    if(!window.Telegram?.WebApp) await new Promise(resolve=>{
      const s=document.createElement('script');s.src='https://telegram.org/js/telegram-web-app.js';
      s.onload=resolve;s.onerror=resolve;document.head.append(s);setTimeout(resolve,6000);
    });
    tg=window.Telegram?.WebApp||null;tg?.ready();tg?.expand();
    tg?.BackButton?.onClick(()=>{if(modal.open) modal.close();else page('exchange');});
  }
  try {
    const status=await api('status');
    const catalog=await api('catalog');state.assets=catalog.assets;state.version=catalog.version;
    renderDirection();renderMarketTabs();loadChart();
    if(!status.exchangeEnabled) showPausedExchange(status.notice);
  } catch(e){setMessage(e.message,'error');}
}
Promise.resolve(window.luckyLocaleReady).then(init);

