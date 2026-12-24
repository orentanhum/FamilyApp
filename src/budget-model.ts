export const budgetItems = [
 ["mortgage","משכנתה","fixed"],["propertyTax","ארנונה","fixed"],["buildingFee","ועד בית","fixed"],["rent","שכר דירה למשפחה","fixed"],["support","תמיכה במשפחה","fixed"],["school","בית ספר","fixed"],["insurance","ביטוחים","fixed"],["healthFund","קופת חולים","fixed"],["communications","תקשורת ומנויים","fixed"],["carFinance","מימון רכב","fixed"],["loan","החזר הלוואות","fixed"],
 ["food","מזון","variable"],["travel","חופשות ונסיעות","variable"],["electricity","חשמל","variable"],["water","מים","variable"],["utilities","תחזוקת הבית ושירותים נוספים","variable"],["transport","רכב ותחבורה","variable"],["dining","מסעדות וקפה","variable"],["education","לימודים נוספים","variable"],["health","בריאות","variable"],["sport","ספורט ופנאי","variable"],["clothing","ביגוד והנעלה","variable"],["other","כללי ורזרבה","variable"],["gifts","מתנות","variable"],["home","בית וציוד","variable"],["care","פארם וטיפוח","variable"],["pets","בעלי חיים","variable"]
].map(([key,label,group])=>({key,label,group}));
export type BudgetTransaction = {transaction_date:string;description:string;amount:number;transaction_type:string;category:string|null;subcategory:string|null;included_in_expenses:boolean;source_type:string;yyyymm:number|null;duplicate_status?:string|null;status?:string|null};
export function budgetPeriod(t:BudgetTransaction) {return Number(t.yyyymm || t.transaction_date.slice(0,7).replace("-",""));}
export function budgetCategory(t:BudgetTransaction):string {
 const c=t.category||"", s=t.subcategory||"", d=t.description||"";
 if(s.includes("משכנתא")||s.includes("משכנתה")||d.includes("משכנתא"))return "mortgage";
 if(s.includes("שכר דירה"))return "rent";
 if(c==="תמיכה במשפחה")return "support";
 if(s.includes("בית ספר"))return "school";
 if(s.includes("קופת חולים"))return "healthFund";
 if(s.includes("החזר הלוואה ללא ריבית"))return "loan";
 if(s.includes("החזר הלוואה")&&d.includes("מימון ישיר"))return "carFinance";
 if(s.includes("מימון רכב")||s.includes("הלוואת רכב"))return "carFinance";
 if(["ביטוחים","ביטוח"].includes(c))return "insurance";
 if(["תקשורת","דיגיטל ומנויים","תקשורת ודיגיטל"].includes(c))return "communications";
 if(c==="מזון")return "food";
 if(c==="נופש ונסיעות")return "travel";
 if(["דיור","דיור ושירותים"].includes(c)){if(s.includes("ארנונה")||d.includes("עירית חיפה")||d.includes("עיריית חיפה"))return "propertyTax";if(s.includes("ועד בית")||d.includes("ועד בית"))return "buildingFee";if(s==="חשמל"||d.includes("סלקום אנרג"))return "electricity";if(s==="מים")return "water";return "utilities";}
 if(c==="רכב ותחבורה")return "transport";
 if(["מסעדות","קפה"].includes(c))return "dining";
 if(c==="חינוך")return "education";
 if(c==="בריאות")return "health";
 if(["ספורט ופנאי","בילוי ופנאי","פנאי ובידור","ספורט","ספורט משפחתי"].includes(c))return "sport";
 if(c==="ביגוד והנעלה")return "clothing";
 if(c==="מתנות")return "gifts";
 if(["בית וציוד","אלקטרוניקה ומחשבים"].includes(c))return "home";
 if(["פארם","פארם וטיפוח","טיפוח אישי"].includes(c))return "care";
 if(["בעלי חיים","חיות מחמד"].includes(c))return "pets";
 return "other";
}
export function eligibleBudgetTransaction(t:BudgetTransaction){
 if((t.status&&t.status!=="done")||["confirmed_duplicate","possible"].includes(t.duplicate_status||""))return false;
 if(t.source_type==="bank"&&t.category==="כרטיסי אשראי")return false;
 const special=t.source_type==="bank"&&["שכר דירה רום – ירושלים","תמיכה חודשית לרום","החזר הלוואה ללא ריבית"].includes(t.subcategory||"");
 return (t.included_in_expenses||special)&&["expense","refund","transfer"].includes(t.transaction_type)&&Number.isFinite(Number(t.amount));
}
export function summarizeBudget(rows:BudgetTransaction[],year:number,month=0,from=1,to=12){
 const result:Record<string,number>={};
 for(const t of rows){
 const p=budgetPeriod(t),m=p%100;
 if(Math.floor(p/100)!==year||m<from||m>to||(month&&m!==month))continue;
 if(!eligibleBudgetTransaction(t))continue;
 const k=budgetCategory(t);result[k]=(result[k]||0)-Number(t.amount);
 }
 return result;
}
export function totalAllocation(alloc:Record<string,number>){return budgetItems.reduce((sum,x)=>sum+Number(alloc[x.key]||0),0);}

export function historyAverage(rows:BudgetTransaction[]) {
 const totals=summarizeBudget(rows,2026,0,3,11);
 return Object.fromEntries(budgetItems.map(x=>[x.key,(totals[x.key]||0)/9]));
}
export function fixedEstimates(rows:BudgetTransaction[],alloc:Record<string,number>){
 const prior=historyAverage(rows);
 const result:Record<string,number>={};
 for(const item of budgetItems.filter(x=>x.group==="fixed")){
  const k=item.key;
  const recent=rows.filter(r=>eligibleBudgetTransaction(r)&&Math.floor(budgetPeriod(r)/100)===2026&&budgetPeriod(r)>=202609&&budgetCategory(r)===k&&Number(r.amount)<0).sort((a,b)=>budgetPeriod(b)-budgetPeriod(a)||b.transaction_date.localeCompare(a.transaction_date));
  const latest=recent[0];
  const historical=prior[k]||0;
  // Stable contractual payments use the latest observed single payment; periodic bills use a monthly reserve.
  const stable=["mortgage","rent","support","loan","carFinance"].includes(k);
  result[k]=Math.round(["propertyTax","school","rent","support","loan"].includes(k)&&Object.prototype.hasOwnProperty.call(alloc,k)?Number(alloc[k]):stable&&latest ? -Number(latest.amount) : historical>0 ? historical : Number(alloc[k]||0));
 }
 return result;
}
export function monthlyForecast(rows:BudgetTransaction[],alloc:Record<string,number>,month:number,year=2027,fixedOverride?:Record<string,number>,historyOverride?:Record<string,number>){
 const historical=historyOverride||historyAverage(rows),fixed=fixedOverride||fixedEstimates(rows,alloc);
 const known=summarizeBudget(rows,year,month);
 const items=budgetItems.filter(item=>item.key!=="travel").map(item=>{
  const k=item.key, isFixed=item.group==="fixed";
  // A target is the whole month's category ceiling, not an amount on top of existing payments.
  const end=Number(alloc.rentEndMonth||12),supportEnd=Number(alloc.supportEndMonth||12);
  const defaultTarget=["electricity","water","utilities"].includes(k) ? Math.round(historical[k]||0) : Number(alloc[k]||0);
  const target=isFixed?(((k==="rent"&&month>end)||(k==="support"&&month>supportEnd))?0:fixed[k]||0):(Object.prototype.hasOwnProperty.call(alloc,k)&&!(k==="utilities"&&!Object.prototype.hasOwnProperty.call(alloc,"electricity"))?Number(alloc[k]||0):defaultTarget);
  const already=known[k]||0;
  let remaining=Math.max(0,target-already);
  if(k==="propertyTax"){
   const taxMonths=Array.from({length:12},(_,i)=>summarizeBudget(rows,year,i+1)[k]||0);
   const annualBooked=taxMonths.reduce((s,x)=>s+x,0), unpaid=taxMonths.filter(x=>x<=0).length;
   remaining=already>0||!unpaid?0:Math.max(0,(target*12-annualBooked)/unpaid);
  }
  return {...item,historical:historical[k]||0,target,known:already,remaining,forecast:already+remaining};
 });
 const sum=(field:"known"|"remaining"|"forecast"|"target",group?:string)=>items.filter(x=>!group||x.group===group).reduce((a,x)=>a+x[field],0);
 return {items,known:sum("known"),fixedRemaining:sum("remaining","fixed"),variableRemaining:sum("remaining","variable"),target:sum("target"),forecast:sum("forecast"),committed:sum("known")+sum("remaining","fixed")};
}

export type MajorGroup={key:string;label:string;rows:BudgetTransaction[]};
export function majorGroups(rows:BudgetTransaction[]):MajorGroup[]{
 const eligible=rows.filter(t=>eligibleBudgetTransaction(t)&&budgetPeriod(t)>=202603);
 const ortho=new Set(eligible.filter(t=>t.subcategory?.includes("אורתודונטיה")).map(t=>t.description.trim().toLowerCase()));
 const merchant=(t:BudgetTransaction)=>t.description.trim().toLowerCase();
 const candidates=new Map<string,BudgetTransaction[]>();
 const base=(t:BudgetTransaction)=>{
  if(t.subcategory?.includes("אורתודונטיה")||ortho.has(merchant(t)))return ["orthodontics","יישור שיניים"];
  if(t.category==="נופש ונסיעות")return ["travel","טיולים ונופש (כלל ההוצאות)"];
  if(t.subcategory?.includes("אוניברסיטה"))return ["university","שכר לימוד אוניברסיטאי"];
  if(t.subcategory?.includes("רכישת רכב"))return ["vehicle","רכישת רכב – תנועות מסווגות"];
  return null;
 };
 for(const t of eligible){
  if(base(t)||budgetItems.find(i=>i.key===budgetCategory(t))?.group==="fixed"||["food","dining","transport","electricity","water","utilities","care","pets"].includes(budgetCategory(t)))continue;
  const key=merchant(t);
  candidates.set(key,[...(candidates.get(key)||[]),t]);
 }
 const majorMerchants=new Set([...candidates.entries()].filter(([,ts])=>{
  const purchases=new Map<string,number>();
  for(const t of ts)purchases.set(t.transaction_date,(purchases.get(t.transaction_date)||0)-Number(t.amount));
  const hist=ts.filter(t=>budgetPeriod(t)<202701);
  return [...purchases.values()].some(v=>v>=5000)||(hist.reduce((s,t)=>s-Number(t.amount),0)>=5000&&new Set(hist.map(budgetPeriod)).size<=3);
 }).map(([key])=>key));
 const groups=new Map<string,MajorGroup>();
 for(const t of eligible){
  const pair=base(t)||(majorMerchants.has(merchant(t))?["merchant:"+merchant(t),t.description]:null);
  if(!pair)continue;
  const [key,label]=pair;
  if(!groups.has(key))groups.set(key,{key,label,rows:[]});
  groups.get(key)!.rows.push(t);
 }
 return [...groups.values()].sort((a,b)=>majorTotal(b,2026)-majorTotal(a,2026));
}
export function majorTotal(group:MajorGroup,year:number,month=0){
 return group.rows.filter(t=>Math.floor(budgetPeriod(t)/100)===year&&(!month||budgetPeriod(t)%100===month)).reduce((n,t)=>n-Number(t.amount),0);
}
export function majorMonth(group:MajorGroup,alloc:Record<string,number>,month:number,year=2027){
 const booked=majorTotal(group,year,month);
 const key="major:"+group.key+":"+month;
 const ref=Number(alloc["majorReference:"+group.key]||0);
 const defaultExtra=group.key==="travel"?Math.max(0,Number(alloc.travel||0)-booked):group.key==="university"?Math.max(0,majorTotal(group,2026)/12-booked):group.key==="orthodontics"&&year===2027&&ref>0?Math.max(0,ref-majorTotal(group,2026)-majorTotal(group,2027))/12:0;
 const targetKey="majorTarget:"+group.key+":"+month;
 const extra=Object.prototype.hasOwnProperty.call(alloc,key)?Math.max(0,Number(alloc[key]||0)):Object.prototype.hasOwnProperty.call(alloc,targetKey)?Math.max(0,Number(alloc[targetKey]||0)-booked):Math.round(defaultExtra);
 return {booked,extra,forecast:booked+extra};
}

export function bridgePayment(principal:number,annualPercent:number,months:number){
 if(principal<=0||months<1)return 0;
 const r=Math.max(0,annualPercent)/1200;
 return r===0?principal/months:principal*r/(1-Math.pow(1+r,-months));
}
export function fixed2028(base:Record<string,number>,scenario:Record<string,number>,month:number){
 const pay=Math.max(0,Number(scenario.scenarioLoanPayment||0));
 const balance=Math.max(0,Number(scenario.scenarioLoanBalance||0)-12*pay);
 const reduction=month>=Number(scenario.scenarioMortgageStart||1)?Math.max(0,Number(scenario.scenarioMortgageReduction||0)):0;
 return {...base,rent:Math.max(0,Number(scenario.scenarioRent2028||0)),support:Math.max(0,Number(scenario.scenarioSupport2028||0)),mortgage:Math.max(0,(base.mortgage||0)-reduction),loan:Math.min(pay,Math.max(0,balance-(month-1)*pay))};
}
export function bridgeNeed(expenses:number[],monthlyIncome:number,openingCash:number){
 if(monthlyIncome<=0)return null;
 let cash=openingCash,minimum=cash;
 for(const x of expenses){cash+=monthlyIncome-x;minimum=Math.min(minimum,cash);}
 return Math.max(0,-minimum);
}
