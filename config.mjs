import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const envPath=fileURLToPath(new URL('./.env',import.meta.url));
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath,'utf8').split(/\r?\n/)) {
    const match=line.match(/^([A-Z_]+)=(.*)$/);
    if (match && process.env[match[1]]===undefined) process.env[match[1]]=match[2].trim().replace(/^(['"])(.*)\1$/,'$2');
  }
}
export const config={
  port:Number(process.env.PORT||3000),host:process.env.HOST||'127.0.0.1',
  priceMode:process.env.PRICE_MODE||'static', priceKey:process.env.COINGECKO_API_KEY||'',
  paymentWindowMinutes:Number(process.env.PAYMENT_WINDOW_MINUTES||30), token:process.env.BOT_TOKEN||'',
  url:process.env.MINI_APP_URL||'', manager:process.env.MANAGER_CHAT_ID||'',
  exchangeEnabled:process.env.EXCHANGE_ENABLED==='true',
  operator:process.env.OPERATOR_NAME||'[Operator name required]',
  email:process.env.OPERATOR_EMAIL||'[Operator email required]',
  jurisdiction:process.env.OPERATOR_JURISDICTION||'[Jurisdiction required]'
};
export function validateConfig() {
  if (!['static','coingecko'].includes(config.priceMode)) throw Error('Неизвестный PRICE_MODE');
  if (!Number.isInteger(config.paymentWindowMinutes) || config.paymentWindowMinutes<1 || config.paymentWindowMinutes>1440) throw Error('PAYMENT_WINDOW_MINUTES должен быть от 1 до 1440');
  if (config.url && !config.url.startsWith('https://')) throw Error('MINI_APP_URL должен использовать HTTPS');
  if (config.token && !config.url) throw Error('Для бота нужен MINI_APP_URL');
  if (config.exchangeEnabled && config.token && !config.manager) throw Error('Для включения обмена нужен MANAGER_CHAT_ID');
}
