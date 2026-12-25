(() => {
  const languages=['en','de','fr','ru'];
  const normalize=value=>languages.includes(String(value||'').toLowerCase().split(/[-_]/)[0])?String(value).toLowerCase().split(/[-_]/)[0]:'en';
  let stored='';
  try {stored=localStorage.getItem('lucky-language')||'';} catch {}
  const language=normalize(stored||'en');
  let dictionary={}, matcher=null;
  const translate=value=>{
    if(typeof value!=='string'||!/[А-Яа-яЁё]/.test(value)) return value;
    const index=languages.indexOf(language);
    if(dictionary[value]) return dictionary[value][index];
    return matcher?value.replace(matcher,key=>dictionary[key][index]):value;
  };
  window.LuckyLocale={language,translate,normalize,pick:(en,de,fr,ru)=>[en,de,fr,ru][languages.indexOf(language)],setLanguage(value){
    try {localStorage.setItem('lucky-language',normalize(value));} catch {}
    location.reload();
  }};
  const attributes=['placeholder','aria-label','title','alt'];
  function visit(node) {
    if(node.nodeType===3) {
      const value=node.nodeValue, next=translate(value);
      if(next!==value) node.nodeValue=next;
      return;
    }
    if(node.nodeType!==1 && node.nodeType!==9) return;
    if(node.nodeType===1) {
      if(['SCRIPT','STYLE','TEXTAREA'].includes(node.tagName)) return;
      for(const attr of attributes) if(node.hasAttribute(attr)) {
        const old=node.getAttribute(attr), next=translate(old);
        if(next!==old) node.setAttribute(attr,next);
      }
    }
    for(const child of node.childNodes) visit(child);
  }
  window.luckyLocaleReady=fetch('/translations.json').then(r=>r.json()).then(data=>{
    dictionary=data;
    const keys=Object.keys(data).sort((a,b)=>b.length-a.length);
    matcher=new RegExp(keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
  }).catch(()=>{}).then(()=>{
    document.documentElement.lang=language;
    const extras={
      amlTitle:['AML review','AML-Prüfung','Examen LCB-FT','AML-проверка'],
      amlNotice:['Before any payment, the operator manually reviews the wallet for AML. Do not send funds until the check is approved and you receive instructions.','Vor einer Zahlung prüft das Team die Wallet manuell auf AML-Risiken. Senden Sie kein Geld, bevor die Prüfung bestätigt ist und Sie Anweisungen erhalten.','Avant tout paiement, un conseiller vérifie manuellement le portefeuille dans le cadre du contrôle AML. N’envoyez pas de fonds avant validation et réception des instructions.','Перед оплатой оператор вручную проверит криптокошелёк. Не переводите средства до подтверждения AML-проверки и получения инструкций.'],
      language:['Language','Sprache','Langue','Язык']
    };
    for(const el of document.querySelectorAll('[data-l10n]')) {
      if(extras[el.dataset.l10n]) el.textContent=extras[el.dataset.l10n][languages.indexOf(language)];
    }
    document.querySelector('#languageSelect')?.setAttribute('aria-label',extras.language[languages.indexOf(language)]);
    visit(document);
    const observer=new MutationObserver(records=>{
      for(const record of records) {
        if(record.type==='characterData'||record.type==='attributes') {
          if(record.type==='characterData') visit(record.target);
          else {
            const old=record.target.getAttribute(record.attributeName);
            const next=translate(old);
            if(next!==old) record.target.setAttribute(record.attributeName,next);
          }
        } else for(const node of record.addedNodes) visit(node);
      }
    });
    observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
    const select=document.querySelector('#languageSelect');
    if(select) {
      select.value=language;
      select.onchange=async()=>{
        const selected=normalize(select.value), tg=window.Telegram?.WebApp;
        try {
          if(tg?.initData) await fetch('/api/language',{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':tg.initData},body:JSON.stringify({language:selected})});
        } catch {}
        window.LuckyLocale.setLanguage(selected);
      };
    }
  });
})();
