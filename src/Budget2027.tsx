import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { budgetItems, budgetPeriod, summarizeBudget, totalAllocation } from "./budget-model";
import "./budget.css";

type BudgetRow = Parameters<typeof summarizeBudget>[0][number];
const money = (amount: number) => new Intl.NumberFormat("he-IL", { style:"currency", currency:"ILS", maximumFractionDigits:0 }).format(amount);
const monthNames = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
const year = 2027;
export default function Budget2027({rows, getFamilyId, userId, refresh}: {rows: BudgetRow[], getFamilyId:()=>Promise<string>, userId:string, refresh:()=>Promise<void>}) {
 const [alloc,setAlloc] = useState<Record<string,number>>({});
 const [target,setTarget] = useState(0);
 const [period,setPeriod] = useState(0);
 const [fid,setFid] = useState("");
 const [loading,setLoading] = useState(true);
 const [saving,setSaving] = useState(false);
 const [status,setStatus] = useState("");
 const [ready,setReady] = useState(false);
 const [dirty,setDirty] = useState(false);
 useEffect(()=>{ let cancelled=false; setLoading(true); setReady(false); setStatus(""); (async()=>{
  try {const id=await getFamilyId();const {data,error}=await supabase.from("family_budgets").select("monthly_target,allocations").eq("family_id",id).eq("year",year).maybeSingle();
   if(error) throw error;
   if(!cancelled){setFid(id);setAlloc(data?.allocations || {});setTarget(Number(data?.monthly_target || 0));setReady(true);setDirty(false);}
  } catch(e:any){if(!cancelled)setStatus("לא ניתן לטעון את התקציב: "+e.message);}
  finally {if(!cancelled)setLoading(false);}
 })();return()=>{cancelled=true;};},[userId]);
 const factor=period===0?12:1;
 const actual=useMemo(()=>summarizeBudget(rows,year,period),[rows,period]);
 const history=useMemo(()=>summarizeBudget(rows,2026,0,3,11),[rows]);
 const planned=totalAllocation(alloc);
 const spent=Object.values(actual).reduce((a,b)=>a+b,0);
 const plannedPeriod=planned*factor;
 const gap=target-planned;
 const lastDate=rows.reduce((m,r)=>r.transaction_date>m?r.transaction_date:m,"");
 async function save(){if(!ready || saving || gap!==0 || target<=0)return;setSaving(true);setStatus("");try{
  const {error}=await supabase.from("family_budgets").upsert({family_id:fid,year,monthly_target:target,allocations:alloc,updated_at:new Date().toISOString()},{onConflict:"family_id,year"});
  if(error)throw error;setStatus("התקציב נשמר בהצלחה.");setDirty(false);
 }catch(e:any){setStatus("השמירה נכשלה: "+e.message);}finally{setSaving(false);}}
 function update(key:string,value:string){setAlloc(p=>({...p,[key]:Math.max(0,Math.round(Number(value)||0))}));setDirty(true);}
 const costRow=(item:typeof budgetItems[number])=>{
  const monthly=Number(alloc[item.key]||0), plan=monthly*factor, used=actual[item.key]||0, prior=(history[item.key]||0)/9, balance=plan-used;
  return <tr key={item.key}><th scope="row">{item.label}</th><td dir="ltr">{money(prior)}</td><td><input aria-label={"תקציב חודשי "+item.label} type="number" min="0" step="50" value={monthly} onChange={e=>update(item.key,e.target.value)}/></td><td dir="ltr">{money(plan)}</td><td dir="ltr">{money(used)}</td><td className={balance<0?"budgetNegative":"budgetPositive"} dir="ltr">{money(balance)}</td></tr>;
 };
 return <section className="budgetPage">
  <div className="budgetHeading"><div><h2>תקציב משפחתי 2027</h2><p>תכנון, ביצוע ויתרה לפי חודש החיוב</p></div><button type="button" onClick={()=>void refresh()}>רענון תנועות</button></div>
  {loading?<p role="status">טוען תקציב...</p>:!ready?<p role="alert">{status}</p>:<>
  <div className="budgetControls"><label>יעד חודשי (₪)<input type="number" min="0" step="100" value={target} onChange={e=>{setTarget(Math.max(0,Math.round(Number(e.target.value)||0)));setDirty(true);}}/></label><label>תקופה<select value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={0}>שנת 2027</option>{monthNames.map((m,i)=><option key={i} value={i+1}>{m} 2027</option>)}</select></label><button onClick={save} disabled={saving||gap!==0||target<=0||!dirty}>{saving?"שומר...":"שמור תקציב"}</button></div>
  <div className="budgetKpis"><div><span>יעד שנתי</span><strong>{money(target*12)}</strong></div><div><span>תקציב לתקופה</span><strong>{money(plannedPeriod)}</strong></div><div><span>ביצוע בפועל</span><strong>{money(spent)}</strong></div><div><span>יתרה לתקופה</span><strong className={plannedPeriod-spent<0?"budgetNegative":"budgetPositive"}>{money(plannedPeriod-spent)}</strong></div></div>
  <div className="budgetProgress"><div style={{width:(plannedPeriod>0?Math.max(0,Math.min(100,spent/plannedPeriod*100)):0)+"%",background:spent>plannedPeriod?"#b91c1c":"#16856d"}}/></div>
  <p className="budgetSmall">נתונים עד {lastDate||"—"} · {Object.keys(actual).length?"ביצוע לפי תנועות שנקלטו":"אין עדיין תנועות לתקופה הנבחרת"}.</p>
  {gap!==0&&<p role="alert" className="budgetWarn">סה״כ ההקצאות החודשיות {money(planned)}. {gap>0?"נותרו להקצאה ":"חריגה מהיעד "}{money(Math.abs(gap))}. יש לאזן לפני שמירה.</p>}
  {status&&<p role="status">{status}</p>}
  <p className="budgetSmall">ממוצע 2026 מחושב לפי מרץ–נובמבר (9 חודשים); דצמבר החלקי אינו כלול. חיובי חברות אשראי בעו״ש וכפילויות מסומנות אינם נספרים.</p>
  {["fixed","variable"].map(group=><section className="annualSection" key={group}><div className="budgetHeading"><h3>{group==="fixed"?"הוצאות קבועות והתחייבויות":"הוצאות משתנות ותקופתיות"}</h3><strong>{money(budgetItems.filter(x=>x.group===group).reduce((s,x)=>s+Number(alloc[x.key]||0),0))} / חודש</strong></div><div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>סעיף</th><th>ממוצע 2026</th><th>יעד חודשי</th><th>תקציב לתקופה</th><th>ביצוע</th><th>יתרה</th></tr></thead><tbody>{budgetItems.filter(x=>x.group===group).map(costRow)}</tbody></table></div></section>)}
  <div className="budgetMonths"><h3>מעקב חודשי 2027</h3>{monthNames.map((name,i)=>{const v=Object.values(summarizeBudget(rows,year,i+1)).reduce((a,b)=>a+b,0);return <div className="budgetMonth" key={name}><span>{name}</span><div className="budgetProgress"><div style={{width:(planned>0?Math.max(0,Math.min(100,v/planned*100)):0)+"%",background:v>planned?"#b91c1c":"#16856d"}}/></div><b>{money(v)}</b><small>{money(planned)}</small></div>})}</div>
  </>}
 </section>;
}
