import {readFileSync} from 'node:fs';
const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
export const dictionary=read('./public/translations.json');
export const welcomes=read('./creative/messages.json');
export const legal=read('./legal/translations.json');
export const languages=['en','de','fr','ru'];
export const language=value=>{
  const code=String(value||'').toLowerCase().split(/[-_]/)[0];
  return languages.includes(code)?code:'en';
};
export function translate(value,lang='en') {
  const i=languages.indexOf(language(lang));
  return dictionary[value]?.[i]??value;
}
export const botCopy={
  en:{open:'Open mini app',manager:'Contact a manager',menu:'Mini app',language:'Language',payBefore:'Pay before:',
    about:'Lucky Exchange offers crypto-to-card, crypto-to-cash and crypto-to-crypto requests. Every sending wallet receives a manual AML check before payment details are shared. Ask the manager any questions.',
    message:'Write your message here. Never share passwords, seed phrases or card details.',
    consent:'Read /offer and /privacy. Confirm to accept the terms and acknowledge the privacy policy.',
    accept:'Accept and confirm',accepted:'Your acceptance and acknowledgement were saved.',
    queued:'Your message is queued for a manager.',empty:'You have no requests yet.',
    commands:'I did not recognize that command. Use /help to see the options.',choose:'Choose your language.',saved:'Language updated.',
    helpText:'<b>Lucky Exchange</b>\n\nOpen the mini app to calculate an estimate and send a request. Every sending wallet receives a manual AML review before payment details are shared.\n\n/manager — contact the team\n/orders — view your requests\n/language — change language\n/about — about the service\n/offer and /privacy — read the documents\n/consent — confirm the documents',
    supportHint:'Send your question in a message and the team will receive it. Never share passwords, seed phrases, private keys or full card details.',
    error:'That did not go through. Please try again or contact the team.',
    orderAccepted:'⏳ Request accepted',paymentReady:'Payment is ready to arrange. Check the manager’s message before sending anything.',
    orderAcceptedBody:'The operator is manually checking the wallet for AML. This usually takes 3–10 minutes. Do not send funds until the check is approved and you receive instructions.',
    orderCancelled:'❌ Request cancelled',
    orderCancelledBody:'The payment window expired or the operator closed the request. You can create a new request with an updated rate.',
    userCancelled:'You cancelled this request. You can create a new one.',
    orderLabel:'Request',amlApproved:'AML review passed. The operator will send the next instructions shortly.',amlRejected:'The wallet did not pass the AML review. This request is closed. Contact the team if you think this is a mistake.',
    command:['Open Lucky Exchange','Help and bot commands','Open the mini app','My requests','Contact a manager','Contact support','About the service','Privacy policy','Terms of service','Accept documents','Change language'],
    status:'Request status',aml:'AML review',description:'Request crypto-to-cash, crypto-to-crypto or crypto-to-card. Manual wallet AML review comes before payment details.',
    short:'Currency estimates and requests · AML review'
  },
  de:{open:'Mini-App öffnen',manager:'Team kontaktieren',menu:'Mini-App',language:'Sprache',payBefore:'Zahlbar bis:',
    about:'Lucky Exchange bietet Krypto-zu-Karte, Krypto-zu-Bargeld und Krypto-zu-Krypto an. Jede Absender-Wallet wird vor der Weitergabe von Zahlungsdaten manuell auf AML geprüft. Fragen beantwortet das Team.',
    message:'Schreiben Sie Ihre Nachricht hier. Teilen Sie keine Passwörter, Seed-Phrasen oder Kartendaten.',
    consent:'Lesen Sie /offer und /privacy. Bestätigen Sie die Vertragsbedingungen und die Kenntnisnahme der Datenschutzerklärung.',
    accept:'Akzeptieren und bestätigen',accepted:'Ihre Bestätigung wurde gespeichert.',
    queued:'Ihre Nachricht wurde zur Weiterleitung vorgemerkt.',empty:'Sie haben noch keine Anfragen.',
    commands:'Diesen Befehl kenne ich nicht. Mit /help sehen Sie alle Optionen.',choose:'Wählen Sie Ihre Sprache.',saved:'Sprache aktualisiert.',
    helpText:'<b>Lucky Exchange</b>\n\nÖffnen Sie die Mini-App für eine Schätzung und Anfrage. Jede Absender-Wallet wird vor Zahlungsdetails manuell auf AML geprüft.\n\n/manager — Team kontaktieren\n/orders — eigene Anfragen ansehen\n/language — Sprache ändern\n/about — über den Dienst\n/offer und /privacy — Dokumente lesen\n/consent — Dokumente bestätigen',
    supportHint:'Senden Sie Ihre Frage als Nachricht. Das Team erhält sie. Teilen Sie niemals Passwörter, Seed-Phrasen, private Schlüssel oder vollständige Kartendaten.',
    error:'Das hat nicht funktioniert. Bitte versuchen Sie es erneut oder kontaktieren Sie das Team.',
    orderAccepted:'⏳ Anfrage angenommen',paymentReady:'Die Zahlung kann vorbereitet werden. Lesen Sie zuerst die Nachricht des Teams, bevor Sie Geld senden.',
    orderAcceptedBody:'Das Team prüft die Wallet manuell auf AML-Risiken. Das dauert normalerweise 3–10 Minuten. Senden Sie kein Geld, bevor die Prüfung bestätigt ist und Sie Anweisungen erhalten.',
    orderCancelled:'❌ Anfrage storniert',
    orderCancelledBody:'Die Zahlungsfrist ist abgelaufen oder das Team hat die Anfrage geschlossen. Sie können eine neue Anfrage mit aktualisiertem Kurs erstellen.',
    userCancelled:'Sie haben diese Anfrage storniert. Sie können eine neue erstellen.',
    orderLabel:'Anfrage',amlApproved:'AML-Prüfung bestanden. Das Team sendet Ihnen in Kürze die nächsten Schritte.',amlRejected:'Die Wallet hat die AML-Prüfung nicht bestanden. Diese Anfrage wurde geschlossen. Kontaktieren Sie das Team, wenn Sie glauben, dass dies ein Fehler ist.',
    command:['Lucky Exchange öffnen','Hilfe und Bot-Befehle','Mini-App öffnen','Meine Anfragen','Team kontaktieren','Support kontaktieren','Über den Dienst','Datenschutzerklärung','Vertragsbedingungen','Dokumente bestätigen','Sprache ändern'],
    status:'Anfragestatus',aml:'AML-Prüfung',description:'Krypto gegen Bargeld, Karte oder Krypto anfragen. Vor Zahlungsdaten wird die Absender-Wallet manuell auf AML geprüft.',
    short:'Richtkurse und Anfragen · AML-Prüfung'
  },
  fr:{open:'Ouvrir la mini-app',manager:'Contacter un conseiller',menu:'Mini-app',language:'Langue',payBefore:'À payer avant :',
    about:'Lucky Exchange propose crypto vers carte, espèces ou crypto. Chaque portefeuille d’envoi fait l’objet d’un contrôle AML manuel avant l’envoi des modalités de paiement. Posez vos questions au conseiller.',
    message:'Écrivez votre message ici. Ne partagez aucun mot de passe, phrase de récupération ou donnée de carte.',
    consent:'Lisez /offer et /privacy. Confirmez les conditions et la prise de connaissance de la politique de confidentialité.',
    accept:'Accepter et confirmer',accepted:'Votre confirmation a été enregistrée.',
    queued:'Votre message est en attente d’envoi au conseiller.',empty:'Vous n’avez pas encore de demandes.',
    commands:'Commande inconnue. Utilisez /help pour voir les options.',choose:'Choisissez votre langue.',saved:'Langue mise à jour.',
    helpText:'<b>Lucky Exchange</b>\n\nOuvrez la mini-app pour calculer une estimation et envoyer une demande. Chaque portefeuille d’envoi est vérifié manuellement avant les modalités de paiement.\n\n/manager — contacter un conseiller\n/orders — voir vos demandes\n/language — changer de langue\n/about — à propos du service\n/offer et /privacy — lire les documents\n/consent — confirmer les documents',
    supportHint:'Envoyez votre question par message pour la transmettre à notre équipe. Ne partagez jamais de mot de passe, phrase de récupération, clé privée ni numéro complet de carte.',
    error:'L’envoi a échoué. Réessayez ou contactez notre équipe.',
    orderAccepted:'⏳ Demande acceptée',paymentReady:'Le paiement peut être organisé. Lisez le message du conseiller avant tout envoi de fonds.',
    orderAcceptedBody:'Un conseiller vérifie manuellement le portefeuille dans le cadre du contrôle AML. Cela prend généralement 3 à 10 minutes. N’envoyez pas de fonds avant la validation et la réception des instructions.',
    orderCancelled:'❌ Demande annulée',
    orderCancelledBody:'Le délai de paiement a expiré ou un conseiller a clôturé la demande. Vous pouvez en créer une nouvelle avec un taux actualisé.',
    userCancelled:'Vous avez annulé cette demande. Vous pouvez en créer une nouvelle.',
    orderLabel:'Demande',amlApproved:'Contrôle LCB-FT validé. Un conseiller vous enverra bientôt les prochaines instructions.',amlRejected:'Le portefeuille n’a pas passé le contrôle AML. Cette demande est clôturée. Contactez le conseiller si vous pensez qu’il s’agit d’une erreur.',
    command:['Ouvrir Lucky Exchange','Aide et commandes du bot','Ouvrir la mini-app','Mes demandes','Contacter un conseiller','Contacter le support','À propos du service','Politique de confidentialité','Conditions de service','Accepter les documents','Changer de langue'],
    status:'Statut de la demande',aml:'Examen LCB-FT',description:'Demandez un échange crypto contre espèces, carte ou crypto. Le portefeuille est vérifié manuellement avant les modalités de paiement.',
    short:'Estimations et demandes · Examen LCB-FT'
  },
  ru:{open:'Открыть мини-приложение',manager:'Связаться с менеджером',menu:'Обмен',language:'Язык',payBefore:'Оплатить до:',
    about:'В Lucky Exchange доступны обмены крипты на карту, наличные или другую крипту. Оператор вручную проверяет кошелёк отправки по AML до передачи реквизитов. Любые вопросы можно задать менеджеру.',
    message:'Напишите сообщение. Не отправляйте пароли, seed-фразы, приватные ключи или полные данные банковской карты.',
    consent:'Прочитайте /offer и /privacy. Нажимая кнопку, вы принимаете условия и подтверждаете ознакомление с политикой конфиденциальности.',
    accept:'Принять и подтвердить',accepted:'Ваше согласие сохранено.',
    queued:'Сообщение отправлено в очередь оператору.',empty:'У вас пока нет заявок.',
    commands:'Не удалось распознать команду. Используйте /help, чтобы увидеть доступные команды.',
    choose:'Выберите язык.',saved:'Язык изменён.',
    helpText:'<b>Lucky Exchange</b>\n\nОткройте мини-приложение, чтобы рассчитать сумму и отправить заявку. Оператор вручную проверяет кошелёк отправки по AML до передачи реквизитов.\n\n/manager — связаться с менеджером\n/orders — посмотреть заявки\n/language — выбрать язык\n/about — о сервисе\n/offer и /privacy — документы\n/consent — подтвердить документы',
    supportHint:'Отправьте вопрос сообщением, и оператор получит его. Не отправляйте пароли, seed-фразы, приватные ключи и полные данные банковской карты.',
    error:'Не удалось выполнить действие. Попробуйте ещё раз или напишите менеджеру.',
    orderAccepted:'⏳ Заявка принята',paymentReady:'Проверка AML пройдена. Сначала дождитесь сообщения оператора с реквизитами и не переводите деньги заранее.',
    orderAcceptedBody:'Оператор вручную проверяет криптокошелёк в рамках AML-проверки. Обычно это занимает 3–10 минут. Не переводите средства до подтверждения оператора и получения инструкций.',
    orderCancelled:'❌ Заявка отменена',
    orderCancelledBody:'Истёк срок оплаты или оператор закрыл заявку. Можно создать новую — курс пересчитается.',
    userCancelled:'Вы сами отменили заявку. Можно создать новую.',
    orderLabel:'Заявка',amlApproved:'Проверка AML пройдена. Оператор скоро пришлёт дальнейшие инструкции.',amlRejected:'Кошелёк не прошёл AML-проверку. Заявка закрыта. Если считаете, что это ошибка, напишите менеджеру.',
    command:['Открыть Lucky Exchange','Помощь и команды','Открыть мини-приложение','Мои заявки','Связаться с менеджером','Поддержка','О сервисе','Политика конфиденциальности','Договор оферты','Принять документы','Сменить язык'],
    status:'Статус заявки',aml:'AML-проверка',
    description:'Крипта на карту, наличные или другую крипту. Оператор вручную проверяет кошелёк по AML до отправки реквизитов.',
    short:'Обмен криптовалют · Заявки оператору'}
};
export const commandNames=['start','help','exchange','orders','manager','support','about','privacy','offer','consent','language'];
export const commandsFor=lang=>[
  ...commandNames.map((command,i)=>({command,description:botCopy[language(lang)].command[i]})),
  {command:'setmanager',description:({en:'Admin: change manager chat ID',de:'Admin: Manager-Chat-ID ändern',fr:'Admin : modifier le chat du responsable',ru:'Админ: сменить ID менеджера'})[language(lang)]},
  {command:'broadcast',description:({en:'Admin: send a replied creative to users',de:'Admin: beantwortetes Motiv an Nutzer senden',fr:'Admin : envoyer le visuel en réponse aux utilisateurs',ru:'Админ: разослать креатив пользователям'})[language(lang)]}
];
