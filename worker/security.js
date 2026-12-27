import {deviceAction, handleDevice, allowedDevice} from "./device-approval.js";
const UPSTREAM = "https://ldecymfuiyrsovorqhtj.supabase.co";
const TABLES = new Set(["transactions","transaction_mappings","family_members","family_budgets","savings_opportunities","profiles","families","expenses"]);
const ALLOWED_HEADERS = ["authorization","apikey","content-type","accept","prefer","range","range-unit","accept-profile","content-profile","x-client-info","x-supabase-api-version"];
const DATE = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"});
function dayKey(now=Date.now()) {return DATE.format(new Date(now));}
function secure(res) {
  const h=new Headers(res.headers);
  for (const key of ["access-control-allow-origin","access-control-allow-credentials","access-control-expose-headers","set-cookie"]) h.delete(key);
  h.set("X-Content-Type-Options","nosniff");
  h.set("X-Frame-Options","DENY");
  h.set("Referrer-Policy","no-referrer");
  h.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  h.set("Strict-Transport-Security","max-age=31536000");
  h.set("Cache-Control","private, no-store");
  return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
}
function reply(s,status=403) {return secure(Response.json({error:s},{status}));}
export function allowedRoute(path,method,grant) {
  if(path==="/auth/v1/token")return method==="POST" && ["password","refresh_token"].includes(grant);
  if(path==="/auth/v1/logout")return method==="POST";
  if(path==="/auth/v1/user")return method==="GET";
  const m=path.match(/^\/rest\/v1\/([a-z_]+)$/);
  return !!m && TABLES.has(m[1]) && ["GET","HEAD","POST","PATCH","DELETE"].includes(method);
}
export class LoginGuard {
  constructor(state) {this.storage=state.storage;}
  async fetch(req) {
    if(new URL(req.url).pathname==="/device-action")return deviceAction(this.storage,req);
    const {ip,action,session}=await req.json();
    const now=Date.now(),day=dayKey(now),minute=Math.floor(now/60000);
    const allowed=await this.storage.transaction(async tx=>{
      const validSession=typeof session==="string" && /^[a-f0-9-]{36}$/i.test(session);
      if(["check","refresh","logout"].includes(action)){
        if(!validSession)return false;
        const sessionKey="session:"+session;
        const expiry=await tx.get(sessionKey);
        if(action==="logout"){await tx.delete([sessionKey]);return true;}
        if(!expiry||expiry<now)return false;
        if(action==="refresh")await tx.put(sessionKey,now+30*86400000);
        return true;
      }
      const key="daily";
      let daily=await tx.get(key);
      if(!daily || daily.day!==day) {
        daily={day,success:0};
        // Remove yesterday's IP counters as part of the rollover.
        const old=await tx.list({prefix:"ip:"});
        const keys=[...old.keys()];
        for(let i=0;i<keys.length;i+=100)await tx.delete(keys.slice(i,i+100));
        await tx.put(key,daily);
      }
      if(daily.success>=30)return false;
      if(action==="success"){
        if(!validSession)return false;
        await tx.put("session:"+session,now+30*86400000);
        daily.success++;
        await tx.put(key,daily);
        return true;
      }
      if(action!=="attempt" || typeof ip!=="string" || !/^[a-f0-9]{64}$/.test(ip))return false;
      const k="ip:"+ip;
      const item=await tx.get(k)||{total:0,minute,burst:0};
      if(item.minute!==minute){item.minute=minute;item.burst=0;}
      if(item.total>=30 || item.burst>=5)return false;
      item.total++;item.burst++;
      await tx.put(k,item);
      return true;
    });
    return Response.json({allowed});
  }
}
async function guard(env,action,ip,session) {
  const stub=env.LOGIN_GUARD.get(env.LOGIN_GUARD.idFromName("family-login-global"));
  const r=await stub.fetch("https://guard.internal/check",{method:"POST",body:JSON.stringify({action,ip,session})});
  return r.ok && (await r.json()).allowed===true;
}
function sessionId(token){
  try{
    const p=String(token||"").replace(/^Bearer /i,"").split(".")[1];
    const session=JSON.parse(atob(p.replace(/-/g,"+").replace(/_/g,"/"))).session_id;
    return typeof session==="string"&&/^[a-f0-9-]{36}$/i.test(session)?session:null;
  }catch{return null;}
}
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");}
export default {
  async fetch(request,env) {
    if(request.cf?.country!=="IL") return reply("Access restricted to Israel");
    const url=new URL(request.url);
    if(url.pathname==="/device-approve"||url.pathname.startsWith("/device/")){
      try{return await handleDevice(request,env,()=>guard(env,"check",null,sessionId(request.headers.get("authorization"))));}
      catch{return reply("Device approval unavailable",503);}
    }
    if(!url.pathname.startsWith("/auth/")&&!url.pathname.startsWith("/rest/")){
      if(!["GET","HEAD"].includes(request.method))return reply("Method not allowed",405);
      return secure(await env.ASSETS.fetch(request));
    }
    if(request.headers.has("origin")&&request.headers.get("origin")!==url.origin)return reply("Cross-origin request blocked");
    const grant=url.searchParams.get("grant_type");
    if(!allowedRoute(url.pathname,request.method,grant))return reply("Endpoint not allowed",404);
    if(!env.FAMILY_GATEWAY_SECRET)return reply("Security gateway unavailable",503);
    const ip=request.headers.get("CF-Connecting-IP");
    const login=url.pathname==="/auth/v1/token" && grant==="password";
    const refresh=url.pathname==="/auth/v1/token"&&grant==="refresh_token";
    const logout=url.pathname==="/auth/v1/logout";
    try {
      const session=sessionId(request.headers.get("authorization"));
      if(!login&&!refresh&&!await guard(env,"check",null,session))return reply("Please sign in again",401);
      if(url.pathname.startsWith("/rest/")&&!await allowedDevice(request,env))return reply("Device approval required",403);
      if(login){
        if(!ip)return reply("Client address unavailable");
        if(Number(request.headers.get("content-length"))>16384)return reply("Request too large",413);
        if(!await guard(env,"attempt",await hash(ip)))return reply("Login limit reached. Try again later.",429);
      }
      const headers=new Headers();
      for(const key of ALLOWED_HEADERS){const v=request.headers.get(key);if(v!==null)headers.set(key,v);}
      if(url.pathname.startsWith("/rest/"))headers.set("x-family-gateway",env.FAMILY_GATEWAY_SECRET);
      let body=["GET","HEAD"].includes(request.method)?undefined:request.body;
      if(login){
        body=await request.text();
        if(new TextEncoder().encode(body).length>16384)return reply("Request too large",413);
      }
      const target=new URL(url.pathname+url.search,UPSTREAM);
      const upstream=await fetch(target,{method:request.method,headers,body,redirect:"manual"});
      if((login||refresh)&&upstream.ok){
        const token=(await upstream.clone().json()).access_token;
        const approved=await guard(env,login?"success":"refresh",null,sessionId(token));
        if(!approved){
          await upstream.body?.cancel();
          return reply(login?"Daily login limit reached. Try tomorrow.":"Please sign in again",login?429:401);
        }
      }
      if(logout&&upstream.ok)await guard(env,"logout",null,session);
      return secure(upstream);
    } catch {return reply("Security gateway unavailable",503);}
  }
};
