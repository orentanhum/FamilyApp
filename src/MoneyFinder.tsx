import React,{useEffect,useMemo,useState} from "react";
import {supabase} from "./supabase";
import {totals,scanRecurring,safeSource,type Saving,type SavingStatus,type ScanRow} from "./money-finder";
import "./money-finder.css";
const money=(n:number|string)=>new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:2}).format(Number(n)||0);
const labels:Record<SavingStatus,string>={open:"לטיפול",waiting:"ממתין",resolved:"טופל",dismissed:"לא רלוונטי"};
const confidence:Record<string,string>={documented:"מתועד",suspected:"חשד לבדיקה",estimate:"הערכה"};
const kinds:Record<string,string>={price:"התייקרות",subscription:"מנוי",refund:"החזר / זיכוי",insurance:"ביטוח",duplicate:"כפילויות ייבוא",fee:"עמלות",other:"אחר"};
const isOpen=(x:Saving)=>x.status==="open"||x.status==="waiting";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export default function MoneyFinder({rows,getFamilyId,userId,refresh}:{rows:ScanRow[];getFamilyId:()=>Promise<string>;userId:string;refresh:()=>Promise<void>}) {
 const [items,setItems]=useState<Saving[]>([]),[fid,setFid]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[filter,setFilter]=useState("active"),[search,setSearch]=useState(""),[editing,setEditing]=useState<Saving|null>(null),[saving,setSaving]=useState(false),[showScan,setShowScan]=useState(false);
 async function load(){setLoading(true);setError("");try{const id=await getFamilyId();const {data,error}=await supabase.from("savings_opportunities").select("opportunity_key,merchant,title,kind,confidence,status,annual_potential,oneoff_potential,annual_realized,cash_realized,due_date,evidence,action,source_url,notes,updated_at").eq("family_id",id).order("due_date",{ascending:true,nullsFirst:false});if(error)throw error;setFid(id);setItems((data||[]) as Saving[]);}catch(e:any){setError("טעינת הזדמנויות נכשלה: "+e.message);}finally{setLoading(false);}}
 useEffect(()=>{void load();},[userId]);
 const summary=useMemo(()=>totals(items),[items]);
 const scan=useMemo(()=>scanRecurring(rows),[rows]);
 const visible=items.filter(x=>(filter==="all"||(filter==="active"?isOpen(x):x.status===filter))&&[x.merchant,x.title,x.evidence].join(" ").toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>Number(isOpen(b))-Number(isOpen(a))||(a.due_date||"9999").localeCompare(b.due_date||"9999")||Number(b.annual_potential)-Number(a.annual_potential));
 async function save(){if(!editing||!fid||saving)return;setSaving(true);setNotice("");try{
 const annual=editing.status==="resolved"?Number(editing.annual_realized):0,cash=editing.status==="resolved"?Number(editing.cash_realized):0;
 if(!Number.isFinite(annual)||!Number.isFinite(cash)||annual<0||cash<0)throw new Error("יש להזין סכום תקין");
 if((annual>0||cash>0)&&!editing.notes.trim())throw new Error("יש לתעד אסמכתה לחיסכון שמומש");
 const patch={status:editing.status,annual_realized:annual,cash_realized:cash,notes:editing.notes,updated_at:new Date().toISOString()};
 const {data,error}=await supabase.from("savings_opportunities").update(patch).eq("family_id",fid).eq("opportunity_key",editing.opportunity_key).eq("updated_at",editing.updated_at).select("opportunity_key,status,annual_realized,cash_realized,notes,updated_at").maybeSingle();
 if(error)throw error;if(!data)throw new Error("הרשומה השתנתה. יש לרענן ולנסות שוב.");
 setItems(prev=>prev.map(x=>x.opportunity_key===editing.opportunity_key?{...x,...data}:x));setEditing(null);setNotice("המעקב נשמר. לא שונו תנועות או שירותים.");
 }catch(e:any){setNotice("השמירה נכשלה: "+e.message);}finally{setSaving(false);}}
 return <section className="mf">
 <div className="mf-head"><div><h2>Money Finder</h2><p>הזדמנויות לחיסכון, מניעת התייקרויות ומעקב אחר כסף שמגיע לכם</p></div><button className="secondary" disabled={loading} onClick={()=>{void refresh();void load();}}>רענון נתונים</button></div>
 {loading?<p role="status">טוען ממצאים...</p>:error?<div className="mf-alert" role="alert">{error}<button onClick={()=>void load()}>נסה שוב</button></div>:<>
 <div className="mf-kpis">
 <article><span>פוטנציאל שנתי פתוח</span><strong>{money(summary.annual)}</strong><small>חיסכון מותנה, בקצב שנתי</small></article>
 <article><span>החזרים לבדיקה</span><strong>{money(summary.oneoff)}</strong><small>חד־פעמי, טרם מומש</small></article>
 <article><span>חיסכון שנתי מאומת</span><strong>{money(summary.annualRealized)}</strong><small>לאחר אישור ותיעוד</small></article>
 <article><span>החזרים שהתקבלו</span><strong>{money(summary.cashRealized)}</strong><small>חד־פעמי, ממומש</small></article>
 </div>
 <div className="mf-info">כפילויות בייבוא, תשלומים שכבר הסתיימו והחזרים שכבר התקבלו לפני החקירה אינם חיסכון חדש. סכומים שנתיים וחד־פעמיים אינם מחוברים.</div>
 <div className="mf-toolbar"><label>סטטוס<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="active">פתוחות ({summary.open})</option><option value="all">כל הממצאים ({items.length})</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>חיפוש<input placeholder="ספק, ממצא..." value={search} onChange={e=>setSearch(e.target.value)}/></label><span>{visible.length} ממצאים</span></div>
 <div className="mf-list">{visible.map(x=>{const link=safeSource(x.source_url);return <article className="mf-item" key={x.opportunity_key}>
 <div className="mf-item-top"><div><span className="mf-category">{kinds[x.kind]||x.kind} · {x.merchant}</span><h3>{x.title}</h3></div><div className="mf-badges"><span className={"mf-tag mf-"+x.confidence}>{confidence[x.confidence]||x.confidence}</span><span className={"mf-tag mf-status-"+x.status}>{labels[x.status]}</span></div></div>
 <div className="mf-amounts">{Number(x.annual_potential)>0&&<div><small>פוטנציאל שנתי</small><b>{money(x.annual_potential)}</b></div>}{Number(x.oneoff_potential)>0&&<div><small>החזר אפשרי</small><b>{money(x.oneoff_potential)}</b></div>}{Number(x.annual_realized)>0&&<div><small>שנתי מומש</small><b>{money(x.annual_realized)}</b></div>}{Number(x.cash_realized)>0&&<div><small>התקבל בפועל</small><b>{money(x.cash_realized)}</b></div>}{x.due_date&&<div><small>{isOpen(x)&&x.due_date<today()?"מועד עבר":"מועד לטיפול"}</small><b dir="ltr">{x.due_date}</b></div>}</div>
 <p>{x.evidence}</p><div className="mf-next"><strong>פעולה:</strong> {x.action}</div>{x.notes&&<p className="mf-notes">הערה: {x.notes}</p>}
 <div className="mf-actions">{link&&<a href={link} target="_blank" rel="noopener noreferrer">אסמכתה ↗</a>}<button className="secondary" onClick={()=>{setEditing({...x});setNotice("");}}>עדכון מעקב</button></div>
 </article>})}{!visible.length&&<p className="mf-info">אין ממצאים מתאימים לסינון.</p>}</div>
 {notice&&<p role="status" className="mf-info">{notice}</p>}
 </>}
 <section className="mf-scan"><div className="mf-head"><div><h3>סריקת תנועות חוזרות</h3><p>זיהוי ספקים חוזרים וחשד לשינוי מחיר מתוך התנועות הפעילות, ללא שינוי או ספירה כחיסכון.</p></div><button className="secondary" onClick={()=>setShowScan(v=>!v)} aria-expanded={showScan}>{showScan?"הסתר":"הצג"} ({scan.length})</button></div>{showScan&&<div className="tablewrap"><table><thead><tr><th>ספק</th><th>חודשים</th><th>חיוב אחרון</th><th>תאריך</th><th>בדיקה</th></tr></thead><tbody>{scan.map(x=><tr key={x.key}><td>{x.merchant}</td><td>{x.months}</td><td>{money(x.latestAmount)}</td><td>{x.latestDate}</td><td>{x.priceFlag?"שינוי מול חיוב קודם "+money(x.prior):"חיוב חוזר"}</td></tr>)}</tbody></table>{!scan.length&&<p>אין מספיק נתונים חוזרים.</p>}</div>}</section>
 {editing&&<div className="modal"><div className="dialog mf-dialog" role="dialog" aria-modal="true" aria-label="עדכון מעקב חיסכון"><h3>{editing.title}</h3><label>סטטוס<select value={editing.status} onChange={e=>setEditing({...editing,status:e.target.value as SavingStatus})}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{editing.status==="resolved"&&<><label>חיסכון שנתי מאומת (₪)<input type="number" min="0" step="0.01" value={editing.annual_realized} onChange={e=>setEditing({...editing,annual_realized:e.target.value})}/></label><label>החזר שהתקבל בפועל (₪)<input type="number" min="0" step="0.01" value={editing.cash_realized} onChange={e=>setEditing({...editing,cash_realized:e.target.value})}/></label></>}<label>הערה / אסמכתה<textarea rows={4} value={editing.notes} onChange={e=>setEditing({...editing,notes:e.target.value})}/></label><p>עדכון זה שומר סטטוס מעקב בלבד. הוא אינו מבטל שירותים או משנה נתוני בנק.</p>{notice&&<p role="alert">{notice}</p>}<div className="mf-actions"><button disabled={saving} onClick={()=>void save()}>{saving?"שומר...":"שמור"}</button><button className="secondary" disabled={saving} onClick={()=>{setEditing(null);setNotice("");}}>ביטול</button></div></div></div>}
 </section>;
}
