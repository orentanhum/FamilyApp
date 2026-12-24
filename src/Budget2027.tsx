import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { budgetItems, budgetPeriod, budgetCategory, eligibleBudgetTransaction, historyAverage, fixedEstimates, monthlyForecast, majorGroups, majorTotal, majorMonth, summarizeBudget } from "./budget-model";
import "./budget.css";
type BudgetRow = Parameters<typeof summarizeBudget>[0][number];
const money = (amount: number) => new Intl.NumberFormat("he-IL", {style:"currency",currency:"ILS",maximumFractionDigits:0}).format(amount);
const monthNames = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
const year=2027;
export default function Budget2027({rows,getFamilyId,userId,refresh}:{rows:BudgetRow[],getFamilyId:()=>Promise<string>,userId:string,refresh:()=>Promise<void>}){
 const [alloc,setAlloc]=useState<Record<string,number>>({});
 const [target,setTarget]=useState(0),[period,setPeriod]=useState(1),[fid,setFid]=useState("");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[status,setStatus]=useState(""),[ready,setReady]=useState(false);
 useEffect(()=>{let cancelled=false;setLoading(true);setReady(false);setStatus("");(async()=>{
  try{const id=await getFamilyId();const {data,error}=await supabase.from("family_budgets").select("monthly_target,allocations").eq("family_id",id).eq("year",year).maybeSingle();if(error)throw error;
  if(!cancelled){setFid(id);setAlloc(data?.allocations||{});setTarget(Number(data?.monthly_target||0));setReady(true);}}
  catch(e:any){if(!cancelled)setStatus("לא ניתן לטעון את התקציב: "+e.message);}
  finally{if(!cancelled)setLoading(false);}
 })();return()=>{cancelled=true;};},[userId]);
 const [newEvent,setNewEvent]=useState("");
 const majors=useMemo(()=>{const list=majorGroups(rows);for(const k of Object.keys(alloc).filter(k=>k.startsWith("majorCustom:"))){const label=k.slice("majorCustom:".length);if(alloc[k]&&!list.some(g=>g.key==="custom:"+label))list.push({key:"custom:"+label,label,rows:[]});}if(!list.some(g=>g.key==="travel"))list.push({key:"travel",label:"טיולים ונופש (כלל ההוצאות)",rows:[]});return list;},[rows,alloc]);
 const regularRows=useMemo(()=>{const excluded=new Set(majors.flatMap(g=>g.rows));return rows.filter(r=>!excluded.has(r));},[rows,majors]);
 const history=useMemo(()=>historyAverage(regularRows),[regularRows]);
 const fixed=useMemo(()=>fixedEstimates(regularRows,alloc),[regularRows,alloc]);
 const months=useMemo(()=>monthNames.map((_,i)=>{
  const normal=monthlyForecast(regularRows,alloc,i+1,year,fixed,history);
  const major=majors.map(g=>majorMonth(g,alloc,i+1));
  const majorBooked=major.reduce((s,x)=>s+x.booked,0),majorExtra=major.reduce((s,x)=>s+x.extra,0);
  return {...normal,majorBooked,majorExtra,total:normal.forecast+majorBooked+majorExtra,committedTotal:normal.committed+majorBooked};
 }),[regularRows,alloc,fixed,history,majors]);
 const current=months[period-1], annual=months.reduce((s,x)=>s+x.total,0);
 const known=useMemo(()=>regularRows.filter(r=>eligibleBudgetTransaction(r)&&budgetPeriod(r)===year*100+period).sort((a,b)=>Math.abs(Number(b.amount))-Math.abs(Number(a.amount))),[regularRows,period]);
 const lastDate=rows.reduce((m,r)=>r.transaction_date>m?r.transaction_date:m,"");
 function update(key:string,value:string){setAlloc(prev=>{
  const next={...prev};if(!Object.prototype.hasOwnProperty.call(next,"electricity"))for(const k of ["electricity","water","utilities"])next[k]=Math.round(history[k]||0);
  next[key]=Math.max(0,Math.round(Number(value)||0));return next;
 });}
 async function save(){if(!ready||saving||target<=0)return;setSaving(true);setStatus("");try{
  const next={...alloc};for(const k of ["electricity","water","utilities"])if(!Object.prototype.hasOwnProperty.call(alloc,"electricity"))next[k]=Math.round(history[k]||0);
  const {error}=await supabase.from("family_budgets").upsert({family_id:fid,year,monthly_target:target,allocations:next,updated_at:new Date().toISOString()},{onConflict:"family_id,year"});
  if(error)throw error;setAlloc(next);setStatus("התקציב נשמר בהצלחה.");
 }catch(e:any){setStatus("השמירה נכשלה: "+e.message);}finally{setSaving(false);}}
 const amountInput=(key:string,value:number,label:string)=><input aria-label={label} type="number" min="0" step="50" value={value} onChange={e=>update(key,e.target.value)}/>;
 return <section className="budgetPage">
 <div className="budgetHeading"><div><h2>תקציב משפחתי 2027</h2><p>התחייבויות, אירועים גדולים ותכנון חודשי</p></div><button type="button" onClick={()=>void refresh()}>רענון תנועות</button></div>
 {loading?<p role="status">טוען תקציב...</p>:!ready?<p role="alert">{status}</p>:<>
 <div className="budgetControls"><label>יעד חודשי (₪)<input type="number" min="0" step="100" value={target} onChange={e=>setTarget(Math.max(0,Math.round(Number(e.target.value)||0)))}/></label><label>חודש<select value={period} onChange={e=>setPeriod(Number(e.target.value))}>{monthNames.map((m,i)=><option key={i} value={i+1}>{m} 2027</option>)}</select></label><button onClick={save} disabled={saving||target<=0}>{saving?"שומר...":"שמור תקציב"}</button></div>
 {status&&<p role="status">{status}</p>}
 <div className="budgetKpis"><div><span>יעד חודשי</span><strong>{money(target)}</strong></div><div><span>קבועות ותשלומים ידועים</span><strong>{money(current.committedTotal)}</strong></div><div><span>תחזית כולל אירועים גדולים</span><strong>{money(current.total)}</strong></div><div><span>יתרה מול היעד</span><strong className={target-current.total<0?"budgetNegative":"budgetPositive"}>{money(target-current.total)}</strong></div></div>
 <p className="budgetSmall">נתונים עד {lastDate||"—"} · תחזית שנתית {money(annual)} מול יעד {money(target*12)}. אין קיצוץ אוטומטי של התחייבויות.</p>
 <section className="annualSection budgetMajor"><div className="budgetHeading"><h3>1. אירועים ורכישות גדולות</h3><strong>{money(current.majorBooked+current.majorExtra)} / {monthNames[period-1]}</strong></div>
 <p className="budgetSmall">כל הוצאות הקבוצות הללו מופרדות מהתקציב השוטף. תוספת צפויה היא רזרבה מעבר לתנועות שכבר נקלטו, לא חיוב מאושר. סכומים ניתן לשנות לפי חודש.</p>
 <div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>אירוע / קבוצה</th><th>2026 בפועל (מרץ–דצ׳)</th><th>אומדן אירוע שנמסר</th><th>2027 ידוע (שנתי)</th><th>ידוע בחודש</th><th>תוספת צפויה בחודש</th><th>תחזית 2027</th></tr></thead><tbody>
 {majors.map(g=>{const x=majorMonth(g,alloc,period),yearForecast=monthNames.reduce((s,_,i)=>s+majorMonth(g,alloc,i+1).forecast,0);return <tr key={g.key}><th scope="row">{g.label}</th><td dir="ltr">{money(majorTotal(g,2026))}</td><td>{amountInput("majorReference:"+g.key,alloc["majorReference:"+g.key]||0,"אומדן אירוע "+g.label)}</td><td dir="ltr">{money(majorTotal(g,2027))}</td><td dir="ltr">{money(x.booked)}</td><td>{Object.prototype.hasOwnProperty.call(alloc,"majorTarget:"+g.key+":"+period)?<input aria-label={"תוספת צפויה "+g.label} type="number" min="0" step="50" value={x.extra} onChange={e=>update("majorTarget:"+g.key+":"+period,String(x.booked+Math.max(0,Number(e.target.value)||0)))}/>:amountInput("major:"+g.key+":"+period,x.extra,"תוספת צפויה "+g.label)}</td><td dir="ltr">{money(yearForecast)}</td></tr>})}
 {!majors.length&&<tr><td colSpan={7}>אין אירועים גדולים מזוהים בנתונים שנקלטו.</td></tr>}
 </tbody></table></div>
 <div className="budgetControls"><label>אירוע גדול חדש<input type="text" value={newEvent} placeholder="למשל שיפוץ או רכב" maxLength={80} onChange={e=>setNewEvent(e.target.value)}/></label><button type="button" disabled={!newEvent.trim()} onClick={()=>{update("majorCustom:"+newEvent.trim(),"1");setNewEvent("");}}>הוסף אירוע לתכנון</button></div>
 <p className="budgetSmall">נופש כולל את כלל הנסיעות ולא רק טיול אחד. רכישת רכב לפי התנועות שסווגו כהוצאה, לא מחיר הרכב המלא. אומדן אירוע אינו נוסף אוטומטית לתחזית, למעט השלמת יתרת יישור שיניים כרזרבה. שכר לימוד נפרס כרזרבה לפי 2026 עד לקביעת מועד.</p>
 </section>
 <section className="annualSection"><div className="budgetHeading"><h3>2. הוצאות קבועות ותשלומים שכבר ידועים</h3><strong>{money(current.committedTotal)}</strong></div>
 <p className="budgetSmall">משכנתה ומימון רכב לפי התשלום האחרון; בית ספר, תמיכה, שכר דירה והלוואה לפי ההתחייבויות המעודכנות; ארנונה לפי רזרבה חודשית שקבעתם, וחיובים תקופתיים לפי הפרשה חודשית, לא תאריך חיוב מאומת. הארנונה שכבר נקלטה מופחתת מסך הרזרבה השנתית. תשלומים שכבר נקלטו מקטינים את היתרה הצפויה.</p>
 <div className="budgetControls"><label>חודש אחרון לשכר דירה<select value={alloc.rentEndMonth||12} onChange={e=>update("rentEndMonth",e.target.value)}>{monthNames.map((m,i)=><option key={i} value={i+1}>{m}</option>)}</select></label><label>חודש אחרון לתמיכה במשפחה<select value={alloc.supportEndMonth||12} onChange={e=>update("supportEndMonth",e.target.value)}>{monthNames.map((m,i)=><option key={i} value={i+1}>{m}</option>)}</select></label></div>
 <div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>סעיף קבוע</th><th>ממוצע 2026</th><th>אומדן 2027</th><th>כבר נקלט</th><th>יתרת התחייבות צפויה</th></tr></thead><tbody>
 {current.items.filter(x=>x.group==="fixed").map(x=><tr key={x.key}><th scope="row">{x.label}</th><td dir="ltr">{money(x.historical)}</td><td dir="ltr">{["propertyTax","school","rent","support","loan"].includes(x.key)?amountInput(x.key,x.target,"אומדן חודשי "+x.label):money(x.target)}</td><td dir="ltr">{money(x.known)}</td><td dir="ltr">{money(x.remaining)}</td></tr>)}</tbody></table></div>
 <details open className="budgetKnown"><summary>תנועות שכבר נקלטו לחודש (כולל פריסות) · {money(current.known+current.majorBooked)}</summary><div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>בית עסק</th><th>תאריך עסקה</th><th>סעיף</th><th>סכום</th></tr></thead><tbody>
 {[...known,...majors.flatMap(g=>g.rows.filter(t=>budgetPeriod(t)===year*100+period))].map((r,i)=><tr key={i}><th scope="row">{r.description}</th><td dir="ltr">{r.transaction_date}</td><td>{majors.find(g=>g.rows.includes(r))?.label||budgetItems.find(x=>x.key===budgetCategory(r))?.label}</td><td dir="ltr">{money(-Number(r.amount))}</td></tr>)}
 </tbody></table></div><p className="budgetSmall">הרשימה היא פירוט בלבד; לא נספרת שוב. תאריך עסקה קודם לחודש החיוב מציין חיוב עתידי שנקלט.</p></details>
 </section>
 <section className="annualSection"><div className="budgetHeading"><h3>3. הוצאות צפויות – שוטף</h3><strong>{money(current.variableRemaining)} נוספים צפויים</strong></div>
 <p className="budgetSmall">ממוצע מרץ–נובמבר 2026 (9 חודשים מלאים), ללא קבוצות הרכישות הגדולות. יעד 2027 הוא לכל החודש, לא בנוסף לחיובים שכבר נקלטו.</p>
 <div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>סעיף משתנה</th><th>ממוצע 2026</th><th>יעד חודשי 2027</th><th>פער מול 2026</th><th>כבר נקלט</th><th>נוסף צפוי</th></tr></thead><tbody>
 {current.items.filter(x=>x.group==="variable").sort((a,b)=>b.historical-a.historical).map(x=><tr key={x.key}><th scope="row">{x.label}</th><td dir="ltr">{money(x.historical)}</td><td>{amountInput(x.key,x.target,"יעד "+x.label)}</td><td dir="ltr" className={x.target>x.historical?"budgetNegative":"budgetPositive"}>{money(x.target-x.historical)}</td><td dir="ltr">{money(x.known)}</td><td dir="ltr">{money(x.remaining)}</td></tr>)}</tbody></table></div>
 </section>
 <section className="budgetMonths"><h3>תחזית לכל חודשי 2027</h3><div className="tablewrap annualTable"><table className="budgetTable"><thead><tr><th>חודש</th><th>התחייבויות</th><th>רזרבה לאירועים</th><th>שוטף נוסף</th><th>תחזית כוללת</th><th>יתרה</th></tr></thead><tbody>{months.map((x,i)=><tr key={i} className={period===i+1?"budgetSelected":""}><th><button onClick={()=>{setPeriod(i+1);window.scrollTo({top:0,behavior:"smooth"});}}>{monthNames[i]}</button></th><td dir="ltr">{money(x.committedTotal)}</td><td dir="ltr">{money(x.majorExtra)}</td><td dir="ltr">{money(x.variableRemaining)}</td><td dir="ltr">{money(x.total)}</td><td dir="ltr" className={target-x.total<0?"budgetNegative":"budgetPositive"}>{money(target-x.total)}</td></tr>)}</tbody><tfoot><tr><th>סה״כ שנתי</th><td/><td/><td/><td dir="ltr">{money(annual)}</td><td dir="ltr">{money(target*12-annual)}</td></tr></tfoot></table></div></section>
 <p className="budgetSmall">חיובי חברות אשראי בעו״ש וכפילויות מסומנות מוחרגים. רק פריסות שנקלטו נחשבות ידועות; תשלומים חסרים אינם מומצאים.</p>
 </>}
 </section>;
}
