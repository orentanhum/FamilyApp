const OWNER="orentanhum@gmail.com";
const UPSTREAM="https://ldecymfuiyrsovorqhtj.supabase.co";
const KEY="sb_publishable_RUlAs-mvvYJCrTLmSvMsKw_6NrbsOzg";
const SITE="https://familyapp-v2.orentanhum.workers.dev";
const TEST_HASH="cb0b60dc8456c8b2e306a2e34e1f492b55b4965d62f04dae0465e6e0ca8d38fa";
const COOKIE="__Host-family_device";
const RECOVERY_HEADER="x-family-device-recovery";
const TTL=15*60*1000;
const headers={apikey:KEY,"Content-Type":"application/json"};
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
const digest=async s=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const challenge=async verifier=>b64(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
const goodHash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
// An independent browser-held recovery credential derives a stable cookie; the gateway secret never leaves the server.
export async function recoveryCookie(key,secret){
  if(!goodHash(key)||!secret)return null;
  const hmac=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",hmac,new TextEncoder().encode("family-device-recovery-v1:"+key)));
}
const clean=s=>String(s||"").slice(0,80).replace(/[<>&"'\x00-\x1f]/g,"");
function label(r){const u=r.headers.get("user-agent")||"";const os=/iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?"Android":/Windows/.test(u)?"Windows":/Macintosh/.test(u)?"Mac":/Linux/.test(u)?"Linux":"מכשיר אחר";const browser=/Edg\//.test(u)?"Edge":/Firefox\//.test(u)?"Firefox":/CriOS|Chrome\//.test(u)?"Chrome":/Safari\//.test(u)?"Safari":"דפדפן";return os+" · "+browser}
function details(r){const ip=r.headers.get("CF-Connecting-IP")||"";return {label:label(r),location:clean([r.cf?.city,r.cf?.region,r.cf?.country].filter(Boolean).join(", ")),network:clean(ip.includes(":")?ip.split(":").slice(0,3).join(":")+":…":ip.replace(/\.[0-9]+$/,".xxx"))};}
const cookie=r=>{const x=(r.headers.get("cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(COOKIE+"="));const token=x?.slice(COOKIE.length+1);return goodHash(token)?token:null;};
function json(data,status=200,newCookie){const h=new Headers({"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer"});if(newCookie)h.set("Set-Cookie",COOKIE+"="+newCookie+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000");return new Response(JSON.stringify(data),{status,headers:h});}
export async function deviceAction(storage, req){
  const x=await req.json(),now=Date.now();
  return Response.json(await storage.transaction(async tx=>{
    const state=await tx.get("device_approval_v1")||{trusted:{},pending:null,enabled:false,testPassed:false,lastMail:[]};
    if(state.pending&&state.pending.expires<=now)state.pending=null;
    const resolve=id=>goodHash(id)?(state.trusted[id]?id:Object.keys(state.trusted).find(k=>state.trusted[k].recovery===id)):null;
    const canonical=resolve(x.device);
    const trusted=!!canonical;
    const matchesPending=id=>goodHash(id)&&!!state.pending&&(state.pending.device===id||state.pending.recovery===id);
    const save=()=>tx.put("device_approval_v1",state);
    // Only called after verifying the owner and session. Existing approved cookies can register a recovery alias.
    if(x.action==="identify"){
      const existing=resolve(x.device),recovered=resolve(x.recovery);
      if(existing){
        if(goodHash(x.recovery)&&!recovered&&!matchesPending(x.recovery)&&x.recovery!==existing){state.trusted[existing].recovery=x.recovery;await save();return {use:"recovery"};}
        return {use:recovered===existing?"recovery":"cookie"};
      }
      if(recovered)return {use:"recovery"};
      if(matchesPending(x.device)){
        if(goodHash(x.recovery)&&!matchesPending(x.recovery)){state.pending.recovery=x.recovery;await save();return {use:"recovery"};}
        return {use:matchesPending(x.recovery)?"recovery":"cookie"};
      }
      if(matchesPending(x.recovery))return {use:"recovery"};
      return {use:goodHash(x.recovery)?"recovery":"cookie"};
    }
    if(x.action==="gate")return {allowed:!state.enabled||trusted};
    if(x.action==="status")return {trusted:!!trusted,enforcing:state.enabled,testPassed:state.testPassed,pending:matchesPending(x.device),otherPending:!!state.pending&&!matchesPending(x.device),devices:trusted?Object.entries(state.trusted).map(([id,v])=>({id,label:v.label,approvedAt:v.approvedAt,current:id===canonical})):[]};
    if(x.action==="test-status")return {testPassed:state.testPassed,pending:state.pending?.test===true,enforcing:state.enabled};
    if(x.action==="manual-status"){
      const p=state.pending;
      return {ok:!!(state.testPassed&&!state.enabled&&p?.stage==="manual_waiting"),pending:!!p,stage:p?.stage||null,details:p?.stage==="manual_waiting"?p.details:null,requestedAt:p?.expires-TTL||null};
    }
    if(x.action==="manual-issue"){
      const p=state.pending;
      if(!state.testPassed||state.enabled||p?.stage!=="manual_waiting"||!goodHash(x.tokenHash))return {ok:false};
      p.manualHash=x.tokenHash;p.stage="manual_sent";p.expires=now+TTL;
      await save();return {ok:true,id:p.id,details:p.details,expires:p.expires};
    }
    if(x.action==="manual-info"){
      const p=state.pending;
      if(!state.testPassed||state.enabled||p?.stage!=="manual_sent"||!goodHash(x.tokenHash)||p.manualHash!==x.tokenHash)return {ok:false};
      return {ok:true,id:p.id,details:p.details,expires:p.expires};
    }
    if(x.action==="manual-finish"){
      const p=state.pending;
      if(!state.testPassed||state.enabled||p?.stage!=="manual_sent"||p.id!==x.id||!goodHash(x.tokenHash)||p.manualHash!==x.tokenHash)return {ok:false};
      if(x.approve){state.trusted[p.device]={label:p.label,approvedAt:now,...(p.recovery?{recovery:p.recovery}:{})};state.enabled=true;}
      state.pending=null;await save();return {ok:true,approved:!!x.approve};
    }
    if(x.action==="info"){
      if(!state.pending||state.pending.stage!=="sent")return {ok:false};
      return {ok:true,id:state.pending.id,label:state.pending.label,test:state.pending.test,expires:state.pending.expires};
    }
    if(x.action==="start"){
      if(!goodHash(x.device)||!goodHash(x.verifier)||!goodHash(x.id))return {ok:false,reason:"invalid"};
      if(x.test&&state.testPassed)return {ok:false,reason:"test_already_passed"};
      if(!x.test&&!state.testPassed)return {ok:false,reason:"test_required"};
      if(trusted)return {ok:true,already:true};
      const renewPilot=!!(x.test && state.pending?.test && matchesPending(x.device) && state.pending.stage==="sent" && state.pending.expires-TTL<now-60000);
      if(state.pending&&!renewPilot)return {ok:false,reason:matchesPending(x.device)?"pending":"busy"};
      state.lastMail=state.lastMail.filter(t=>t>now-3600000);
      if(state.lastMail.length>=2){
        // Only the initial enrollment may wait for a separately authorized, human-sent Gmail message.
        // Neither the request nor issuing the link activates the device.
        if(!x.test&&!state.enabled&&state.testPassed){
          state.pending={id:x.id,device:x.device,label:clean(x.label),details:x.details,test:false,expires:now+TTL,stage:"manual_waiting"};
          await save();return {ok:true,manual:true};
        }
        return {ok:false,reason:"rate_limited"};
      }
      state.lastMail.push(now);
      state.pending={id:x.id,device:x.device,verifier:x.verifier,label:clean(x.label),details:x.details,test:!!x.test,expires:now+TTL,stage:"sending"};
      await save();return {ok:true,id:x.id};
    }
    if(x.action==="sent"||x.action==="failed"){
      if(state.pending?.id!==x.id)return {ok:false};
      if(x.action==="sent")state.pending.stage="sent";else state.pending=null;
      await save();return {ok:true};
    }
    if(x.action==="exchange"){
      if(state.pending?.id!==x.id||state.pending.stage!=="sent")return {ok:false};
      return {ok:true,verifier:state.pending.verifier};
    }
    if(x.action==="finish"){
      if(state.pending?.id!==x.id||state.pending.stage!=="sent")return {ok:false};
      const p=state.pending;
      if(x.approve){
        if(p.test)state.testPassed=true;
        else if(state.testPassed){state.trusted[p.device]={label:p.label,approvedAt:now,...(p.recovery?{recovery:p.recovery}:{})};state.enabled=true;}
      }
      state.pending=null;await save();return {ok:true,test:p.test,approved:!!x.approve};
    }
    if(x.action==="revoke"){
      if(!trusted||!goodHash(x.target)||x.target===canonical||!state.trusted[x.target])return {ok:false};
      delete state.trusted[x.target];await save();return {ok:true};
    }
    return {ok:false};
  }));
}
async function call(env,action,data={}){
  const stub=env.LOGIN_GUARD.get(env.LOGIN_GUARD.idFromName("family-login-global"));
  const r=await stub.fetch("https://guard.internal/device-action",{method:"POST",body:JSON.stringify({action,...data})});
  if(!r.ok)throw Error("Device guard unavailable");return r.json();
}
export async function allowedDevice(request,env){const token=cookie(request);return (await call(env,"gate",{device:token?await digest(token):null})).allowed===true}
async function requestMail(env,device,deviceLabel,test=false,deviceDetails=null){
  const verifier=random(),id=random();
  const result=await call(env,"start",{device,id,verifier,label:deviceLabel,test,details:deviceDetails});
  if(!result.ok||result.already||result.manual)return result;
  try{
    const redirect=SITE+"/device-approve";
    const otp=await fetch(UPSTREAM+"/auth/v1/otp?redirect_to="+encodeURIComponent(redirect),{method:"POST",headers,body:JSON.stringify({email:OWNER,create_user:false,code_challenge:await challenge(verifier),code_challenge_method:"s256"})});
    if(!otp.ok){await call(env,"failed",{id});return {ok:false,reason:"mail_unavailable",mailStatus:otp.status};}
    await call(env,"sent",{id});return {ok:true};
  }catch{await call(env,"failed",{id});return {ok:false,reason:"mail_unavailable"}}
}
function html(body,status=200){return new Response('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Family App · אישור מכשיר</title><style>body{background:#f3f6fa;color:#14273d;font:16px system-ui;margin:0;padding:20px;display:grid;min-height:90vh;place-items:center}main{background:white;padding:32px;max-width:440px;width:calc(100% - 48px);border:1px solid #dce3ea;border-radius:18px}h1{font-size:24px}p{line-height:1.7}button{border:0;border-radius:10px;padding:12px 22px;font:inherit;cursor:pointer;background:#087849;color:#fff;margin:5px}button[name="decision"][value="reject"]{background:#a12626}a{color:#1765ad}</style><main>'+body+'</main></html>',{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'","X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff"}})}
function pageResult(ok,message){return html("<h1>"+(ok?"האישור התקבל":"לא בוצע אישור")+"</h1><p>"+message+"</p><a href='/'>חזרה ל־Family App</a>",ok?200:400)}
async function verifiedOwner(request){
  const authorization=request.headers.get("authorization");if(!authorization)return false;
  const r=await fetch(UPSTREAM+"/auth/v1/user",{headers:{apikey:KEY,authorization}});
  return r.ok&&(await r.json()).email?.toLowerCase()===OWNER;
}
// A no-referrer HTML form can have an opaque (null) Origin, notably in mobile mail browsers.
 // Only the email callback may accept that value; the one-time PKCE code and pending request ID
 // remain mandatory and are verified upstream before any approval succeeds.
export function validDevicePostOrigin(request){
  const u=new URL(request.url),origin=request.headers.get("origin");
  if(!origin||origin===u.origin)return true;
  if(u.pathname!=="/device-approve"||origin!=="null")return false;
  const site=request.headers.get("sec-fetch-site");
  return !site||site==="same-origin"||site==="none";
}
export async function handleDevice(request,env,sessionAllowed){
  const url=new URL(request.url),path=url.pathname;
  if(path!=="/device-approve"&&!path.startsWith("/device/"))return null;
  if(request.method!=="GET"&&request.method!=="POST")return json({error:"method"},405);
  if(request.method==="POST"&&!validDevicePostOrigin(request))return path==="/device-approve"?pageResult(false,"הדפדפן חסם את מקור האישור. יש לחזור למסך האישור ולפתוח אותו בדפדפן הרגיל."):json({error:"origin"},403);
  if(path==="/device/test"){
    const key=request.headers.get("x-device-test-key");
    if(!key||await digest(key)!==TEST_HASH)return json({error:"not allowed"},403);
    if(request.method==="GET")return json(await call(env,"test-status"));
    const r=await requestMail(env,await digest("pilot:"+key),"בדיקת מערכת — לא מכשיר אמיתי",true);
    return json(r,r.ok?200:409);
  }
  if(path==="/device/first-mail"){
    const key=request.headers.get("x-device-test-key");
    if(!key||await digest(key)!==TEST_HASH)return json({error:"not allowed"},403);
    if(request.method==="GET")return json(await call(env,"manual-status"));
    const token=random(),r=await call(env,"manual-issue",{tokenHash:await digest(token)});
    return json(r.ok?{...r,link:SITE+"/device-approve?manual="+token}:r,r.ok?200:409);
  }
  if(path==="/device-approve"){
    const manual=request.method==="GET"?url.searchParams.get("manual"):null;
    if(request.method==="GET"&&manual!==null){
      if(!goodHash(manual))return pageResult(false,"קישור האישור אינו תקף.");
      const info=await call(env,"manual-info",{tokenHash:await digest(manual)});
      if(!info.ok)return pageResult(false,"קישור האישור אינו תקף או שכבר נוצל.");
      const d=info.details||{};
      const time=new Intl.DateTimeFormat("he-IL",{timeZone:"Asia/Jerusalem",dateStyle:"short",timeStyle:"short"}).format(new Date(info.expires-TTL));
      return html("<h1>אישור המכשיר הראשון</h1><p>מכשיר: "+clean(d.label)+"<br>אזור משוער: "+clean(d.location||"לא זמין")+"<br>רשת: "+clean(d.network||"לא זמין")+"<br>זמן: "+clean(time)+"</p><p>אישור יפעיל את הגנת המכשירים. מכשירים אחרים יזדקקו לאישור נפרד.</p><form method='post' action='/device-approve'><input type='hidden' name='manual' value='"+manual+"'><input type='hidden' name='id' value='"+info.id+"'><button name='decision' value='approve'>אשר</button><button name='decision' value='reject'>דחה</button></form>");
    }
    if(request.method==="POST"){
      const form=await request.clone().formData(),token=form.get("manual");
      if(token!==null){
        const decision=form.get("decision"),id=form.get("id");
        if(!goodHash(token)||!goodHash(id)||!["approve","reject"].includes(decision))return pageResult(false,"בקשה לא תקינה.");
        const done=await call(env,"manual-finish",{id,tokenHash:await digest(token),approve:decision==="approve"});
        return done.ok?pageResult(true,done.approved?"המכשיר אושר והגנת המכשירים פעילה.":"הבקשה נדחתה. לא ניתנה גישה."):pageResult(false,"קישור האישור פג או כבר נוצל.");
      }
    }
    const info=await call(env,"info");
    if(!info.ok)return pageResult(false,"אין בקשת אישור פעילה. יש להתחיל בקשה חדשה מהמכשיר.");
    if(request.method==="GET"){
      const code=url.searchParams.get("code");
      if(!code||!/^[A-Za-z0-9_-]{10,512}$/.test(code))return pageResult(false,"קישור האישור חסר או פג תוקף. יש לפתוח את הקישור מהמייל.");
      return html("<h1>אישור "+(info.test?"בדיקת אבטחה":"מכשיר חדש")+"</h1><p>"+clean(info.label)+"</p><p>"+(info.test?"בדיקת המייל אינה מעניקה גישה לנתונים ואינה משנה הרשאות.":"אישור יאפשר למכשיר זה לגשת למידע המשפחתי. אשר רק אם אתה מזהה אותו.")+"</p><form method='post' action='/device-approve'><input type='hidden' name='code' value='"+code+"'><input type='hidden' name='id' value='"+info.id+"'><button name='decision' value='approve'>אשר</button><button name='decision' value='reject'>דחה</button></form>");
    }
    const form=await request.formData(),id=form.get("id"),code=form.get("code"),decision=form.get("decision");
    if(id!==info.id||typeof code!=="string"||!/^[A-Za-z0-9_-]{10,512}$/.test(code)||!["approve","reject"].includes(decision))return pageResult(false,"בקשה לא תקינה.");
    const attempt=await call(env,"exchange",{id});
    if(!attempt.ok)return pageResult(false,"הבקשה אינה תקפה.");
    const r=await fetch(UPSTREAM+"/auth/v1/token?grant_type=pkce",{method:"POST",headers,body:JSON.stringify({auth_code:code,code_verifier:attempt.verifier})});
    if(!r.ok)return pageResult(false,"קישור האימות אינו תקף או כבר נוצל.");
    const auth=await r.json();
    if(auth.user?.email?.toLowerCase()!==OWNER)return pageResult(false,"כתובת האימות אינה תואמת.");
    const done=await call(env,"finish",{id,approve:decision==="approve"});
    if(!done.ok)return pageResult(false,"הבקשה פגה. נסה שוב.");
    return pageResult(true,done.approved?(done.test?"בדיקת הדוא״ל עברה בהצלחה. לא נוספה הרשאת מכשיר.":"המכשיר אושר והגנת המכשירים פעילה."):"הבקשה נדחתה. לא ניתנה גישה.");
  }
  if(!await sessionAllowed()||!await verifiedOwner(request))return json({error:"Sign in again"},401);
  let token=cookie(request);
  const backup=await recoveryCookie(request.headers.get(RECOVERY_HEADER),env.FAMILY_GATEWAY_SECRET);
  if(backup){
    const choice=await call(env,"identify",{device:token?await digest(token):null,recovery:await digest(backup)});
    if(choice.use==="recovery")token=backup;
  }
  if(!token)token=random();
  // Refresh the persistent HttpOnly cookie, including after a successful recovery.
  const newCookie=token,device=await digest(token);
  if(path==="/device/status"&&request.method==="GET")return json(await call(env,"status",{device}),200,newCookie);
  if(path==="/device/start"&&request.method==="POST"){
    const r=await requestMail(env,device,label(request),false,details(request));
    return json(r,r.ok?200:409,newCookie);
  }
  if(path==="/device/revoke"&&request.method==="POST"){
    const body=await request.json(),r=await call(env,"revoke",{device,target:body.id});
    return json(r,r.ok?200:403,newCookie);
  }
  return json({error:"not found"},404);
}
