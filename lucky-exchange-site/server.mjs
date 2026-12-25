import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const root=path.dirname(fileURLToPath(import.meta.url));
const publicRoot=path.join(root,"public");
const dataDir=path.join(root,"data");
const dbPath=path.join(dataDir,"store.json");
const envFile=path.join(root,".env");
if(existsSync(envFile))for(const line of readFileSync(envFile,"utf8").split(/\r?\n/)){
  const match=line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if(!match||Object.hasOwn(process.env,match[1]))continue;
  let value=match[2];
  if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
  process.env[match[1]]=value;
}
const port=Number(process.env.PORT)||4173;
const adminPassword=process.env.ADMIN_PASSWORD||"";
const sessionHours=8;
if(adminPassword&&adminPassword.length<16)throw new Error("ADMIN_PASSWORD must be at least 16 characters.");
mkdirSync(dataDir,{recursive:true,mode:0o700});

const defaults={settings:{amlPrice:Number(process.env.AML_PRICE_EUR)||9.9,paymentInstructions:""},amlOrders:[],exchanges:[]};
let db=defaults;
if(existsSync(dbPath)){
  try{db={...defaults,...JSON.parse(readFileSync(dbPath,"utf8"))};db.settings={...defaults.settings,...(db.settings||{})};}
  catch{throw new Error("data/store.json is not valid JSON. Move it aside to create a clean store.");}
}
const sessions=new Map();
const limits=new Map();
function save(){
  const tmp=dbPath+".tmp";
  writeFileSync(tmp,JSON.stringify(db,null,2),{mode:0o600});
  renameSync(tmp,dbPath);
}
const now=()=>new Date().toISOString();
const makeId=()=>randomBytes(5).toString("hex").toUpperCase();
const sendJson=(res,status,data)=>{
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(data));
};
const fail=(res,status,errorKey)=>sendJson(res,status,{errorKey});
function requestLimit(req,key,max=35,windowMs=60000){
  const ip=req.socket.remoteAddress||"unknown";
  const id=ip+":"+key;
  const time=Date.now();
  const state=limits.get(id)||{started:time,count:0};
  if(time-state.started>windowMs){state.started=time;state.count=0;}
  state.count++;
  limits.set(id,state);
  if(limits.size>2000)for(const [item,value] of limits)if(time-value.started>windowMs)limits.delete(item);
  return state.count<=max;
}
async function readBody(req){
  let raw="";
  for await(const chunk of req){
    raw+=chunk;
    if(raw.length>18000)throw Object.assign(new Error("body"),{status:413});
  }
  try{return JSON.parse(raw||"{}");}catch{throw Object.assign(new Error("json"),{status:400});}
}
function sameOrigin(req){
  const origin=req.headers.origin;
  if(!origin)return true;
  try{return new URL(origin).host===req.headers.host;}catch{return false;}
}
function cookieValue(req,name){
  const pair=(req.headers.cookie||"").split(";").map(value=>value.trim()).find(value=>value.startsWith(name+"="));
  return pair?pair.slice(name.length+1):"";
}
function adminSession(req){
  const token=cookieValue(req,"lucky_admin");
  const expiry=sessions.get(token);
  if(!token||!expiry||expiry<Date.now()){sessions.delete(token);return false;}
  return true;
}
function hash(value){return createHash("sha256").update(String(value)).digest();}
function passwordMatches(value){
  const expected=hash(adminPassword),provided=hash(value);
  return timingSafeEqual(expected,provided)&&Boolean(adminPassword);
}
function validEmail(value){return typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);}
function cleanText(value,max=1500){return typeof value==="string"?value.trim().slice(0,max):"";}
function view(){
  return {
    settings:{amlPrice:Number(db.settings.amlPrice)||9.9,paymentInstructions:db.settings.paymentInstructions||""},
    amlOrders:[...db.amlOrders].reverse(),
    exchanges:[...db.exchanges].reverse()
  };
}
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".json":"application/json; charset=utf-8",".png":"image/png",".webp":"image/webp"};
function serveStatic(url,res){
  let pathname;
  try{pathname=decodeURIComponent(url.pathname);}catch{return false;}
  if(pathname==="/")pathname="/index.html";
  const file=path.resolve(publicRoot,"."+pathname);
  if(file!==publicRoot&&!file.startsWith(publicRoot+path.sep))return false;
  if(!existsSync(file))return false;
  try{
    const body=readFileSync(file);
    const type=mime[path.extname(file)]||"application/octet-stream";
    res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-cache","Content-Security-Policy":"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"SAMEORIGIN"});
    res.end(body);return true;
  }catch{return false;}
}

const server=http.createServer(async(req,res)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options","SAMEORIGIN");
  try{
    const url=new URL(req.url,"http://localhost");
    const route=url.pathname;
    if(!route.startsWith("/api/")){
      if(req.method==="GET"&&serveStatic(url,res))return;
      res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});res.end("Not found");return;
    }
    if(req.method==="GET"&&route==="/api/config")return sendJson(res,200,{amlPrice:Number(db.settings.amlPrice)||9.9});
    if(req.method==="GET"&&route==="/api/aml/lookup"){
      if(!requestLimit(req,"lookup",20))return fail(res,429,"genericError");
      const id=String(url.searchParams.get("id")||"").trim().toUpperCase();
      const email=String(url.searchParams.get("email")||"").trim().toLowerCase();
      const order=db.amlOrders.find(item=>item.id===id&&item.email.toLowerCase()===email);
      if(!order)return fail(res,404,"reportNotFound");
      return sendJson(res,200,{id:order.id,amount:order.amount,paid:order.paid,status:order.status,report:order.status==="ready"?order.report:""});
    }
    if(req.method==="POST"&&!sameOrigin(req))return fail(res,403,"genericError");
    if(req.method==="PATCH"&&!sameOrigin(req))return fail(res,403,"genericError");
    if(req.method==="POST"&&route==="/api/aml/orders"){
      if(!requestLimit(req,"aml-create",8,60000))return fail(res,429,"genericError");
      const body=await readBody(req);
      const address=cleanText(body.address,150);
      const network=cleanText(body.network,60);
      const email=cleanText(body.email,254);
      if(address.length<12||!/^[A-Za-z0-9:_-]+$/.test(address))return fail(res,400,"requestTooShort");
      if(!network||!validEmail(email)||body.consent!==true)return fail(res,400,"genericError");
      const order={id:makeId(),address,network,email,consentAt:now(),amount:Number(db.settings.amlPrice)||9.9,paid:false,status:"pending",report:"",created:now(),updated:now()};
      db.amlOrders.push(order);save();
      return sendJson(res,201,{id:order.id,amount:order.amount,paymentInstructions:db.settings.paymentInstructions||""});
    }
    if(req.method==="POST"&&route==="/api/exchanges"){
      if(!requestLimit(req,"exchange-create",10,60000))return fail(res,429,"genericError");
      const body=await readBody(req);
      const type=String(body.type||"");
      const typeValues=["crypto-card","crypto-crypto","crypto-cash"];
      const from=cleanText(body.from,20),to=cleanText(body.to,20),network=cleanText(body.network,60);
      const email=cleanText(body.email,254);
      const amount=String(body.amount||"").trim().replace(",",".");
      const crypto=["USDT","BTC","ETH","USDC","SOL"],fiat=["EUR","USD","RSD"];
      const routeValid=type==="crypto-crypto"?crypto.includes(from)&&crypto.includes(to):crypto.includes(from)&&fiat.includes(to);
      if(!typeValues.includes(type)||!routeValid||!network||!validEmail(email)||body.consent!==true||!Number.isFinite(Number(amount))||Number(amount)<=0||Number(amount)>10000000)return fail(res,400,"genericError");
      const item={id:makeId(),type,amount,from,to,network,email,note:cleanText(body.note,300),operatorNote:"",consentAt:now(),status:"new",created:now(),updated:now()};
      db.exchanges.push(item);save();
      return sendJson(res,201,{id:item.id});
    }
    if(req.method==="POST"&&route==="/api/admin/login"){
      if(!requestLimit(req,"admin-login",8,60000))return fail(res,429,"genericError");
      if(!adminPassword)return fail(res,503,"adminUnavailable");
      const body=await readBody(req);
      if(!passwordMatches(body.password))return fail(res,401,"invalidLogin");
      const token=randomBytes(24).toString("hex");
      sessions.set(token,Date.now()+sessionHours*60*60*1000);
      const secure=String(req.headers["x-forwarded-proto"]||"").split(",")[0].trim()==="https"?"; Secure":"";
      res.setHeader("Set-Cookie","lucky_admin="+token+"; HttpOnly; SameSite=Strict; Path=/; Max-Age="+(sessionHours*60*60)+secure);
      return sendJson(res,200,{ok:true});
    }
    if(route.startsWith("/api/admin/")){
      if(!adminSession(req))return fail(res,401,"invalidLogin");
      if(req.method==="POST"&&route==="/api/admin/logout"){
        const token=cookieValue(req,"lucky_admin");sessions.delete(token);
        res.setHeader("Set-Cookie","lucky_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
        return sendJson(res,200,{ok:true});
      }
      if(req.method==="GET"&&route==="/api/admin/overview")return sendJson(res,200,view());
      if(req.method==="POST"&&route==="/api/admin/settings"){
        const body=await readBody(req);
        const price=Number(body.amlPrice);
        if(!Number.isFinite(price)||price<0.01||price>9999)return fail(res,400,"genericError");
        db.settings.amlPrice=Math.round(price*100)/100;
        db.settings.paymentInstructions=cleanText(body.paymentInstructions,1500);
        save();return sendJson(res,200,view());
      }
      const amlMatch=route.match(/^\/api\/admin\/aml\/([A-F0-9]{10})$/i);
      if(req.method==="PATCH"&&amlMatch){
        const body=await readBody(req);
        const order=db.amlOrders.find(item=>item.id===amlMatch[1].toUpperCase());
        if(!order)return fail(res,404,"genericError");
        const status=String(body.status||"");
        if(!["pending","reviewing","ready","rejected","cancelled"].includes(status))return fail(res,400,"genericError");
        const paid=body.paid===true;
        const report=cleanText(body.report,4000);
        if(["reviewing","ready"].includes(status)&&!paid)return fail(res,400,"paymentNotConfirmed");
        if(status==="ready"&&!report)return fail(res,400,"genericError");
        order.paid=paid;order.status=status;order.report=report;order.updated=now();save();
        return sendJson(res,200,view());
      }
      const exchangeMatch=route.match(/^\/api\/admin\/exchanges\/([A-F0-9]{10})$/i);
      if(req.method==="PATCH"&&exchangeMatch){
        const body=await readBody(req);
        const item=db.exchanges.find(row=>row.id===exchangeMatch[1].toUpperCase());
        if(!item)return fail(res,404,"genericError");
        const status=String(body.status||"");
        if(!["new","reviewing","quoted","completed","cancelled"].includes(status))return fail(res,400,"genericError");
        item.status=status;item.operatorNote=cleanText(body.operatorNote,1000);item.updated=now();save();
        return sendJson(res,200,view());
      }
    }
    return fail(res,404,"genericError");
  }catch(error){
    if(error?.status)return fail(res,error.status,"genericError");
    console.error(error);
    return fail(res,500,"genericError");
  }
});

server.listen(port,"0.0.0.0",()=>console.log("Lucky Exchange preview listening on "+port));
