export type SavingStatus = "open" | "waiting" | "resolved" | "dismissed";
export type Saving = {
 opportunity_key:string; merchant:string; title:string; kind:string; confidence:string; status:SavingStatus;
 annual_potential:number|string; oneoff_potential:number|string; annual_realized:number|string; cash_realized:number|string;
 due_date:string|null; evidence:string; action:string; source_url:string|null; notes:string; updated_at:string;
};
export type ScanRow = {id:string; transaction_date:string; description:string; amount:number|string; transaction_type:string; category:string|null; included_in_expenses:boolean; source_type:string; duplicate_status?:string|null; expense_nature?:string|null};
const moneyValue=(value:unknown)=>Math.max(0,Number(value)||0);
export function totals(items:Saving[]) {
 const unique=[...new Map(items.map(x=>[x.opportunity_key,x])).values()];
 const open=unique.filter(x=>x.status==="open"||x.status==="waiting");
 return {annual:open.reduce((sum,x)=>sum+moneyValue(x.annual_potential),0),oneoff:open.reduce((sum,x)=>sum+moneyValue(x.oneoff_potential),0),annualRealized:unique.filter(x=>x.status==="resolved").reduce((sum,x)=>sum+moneyValue(x.annual_realized),0),cashRealized:unique.filter(x=>x.status==="resolved").reduce((sum,x)=>sum+moneyValue(x.cash_realized),0),open:open.length};
}
export function scanRecurring(rows:ScanRow[]) {
 const categories=/דיגיטל|תקשורת|ביטוח|עמלות/;
 const eligible=rows.filter(r=>r.transaction_type==="expense"&&r.included_in_expenses&&r.duplicate_status!=="confirmed_duplicate"&&r.duplicate_status!=="possible"&&categories.test(r.category||"")&&Number(r.amount)<0&&r.expense_nature!=="one_time");
 const groups=new Map<string,Map<string,ScanRow>>();
 for(const row of eligible){
  const key=row.description.normalize("NFKC").toLowerCase().replace(/[\s.*\-]+/g," ").trim();
  if(!key)continue;
  const unique=groups.get(key)||new Map<string,ScanRow>();
  const identity=[row.transaction_date,Math.abs(Number(row.amount)).toFixed(2),row.source_type].join("|");
  if(!unique.has(identity)) unique.set(identity,row);
  groups.set(key,unique);
 }
 return [...groups.entries()].flatMap(([key,items])=>{
  const ordered=[...items.values()].sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date));
  const byMonth=new Map<string,ScanRow[]>();
  ordered.forEach(r=>{const m=r.transaction_date.slice(0,7);byMonth.set(m,[...(byMonth.get(m)||[]),r]);});
  if(byMonth.size<3)return [];
  const latest=ordered[ordered.length-1], monthly=[...byMonth.entries()].sort(([a],[b])=>a.localeCompare(b));
  const previous=monthly[monthly.length-2][1], current=monthly[monthly.length-1][1];
  const prior=previous.length===1?Math.abs(Number(previous[0].amount)):0;
  const amount=current.length===1?Math.abs(Number(current[0].amount)):0;
  const priceFlag=Boolean(prior>0&&amount>prior*1.15&&amount-prior>=5);
  return [{key,merchant:latest.description,category:latest.category||"",months:byMonth.size,latestDate:latest.transaction_date,latestAmount:Math.abs(Number(latest.amount)),priceFlag,prior:priceFlag?prior:0}];
 }).sort((a,b)=>Number(b.priceFlag)-Number(a.priceFlag)||b.months-a.months||b.latestAmount-a.latestAmount);
}
export function safeSource(value:string|null) { if(!value)return null;try {const u=new URL(value);return u.protocol==="https:"&&["mail.google.com","www.gov.il","gov.il"].includes(u.hostname)?u.href:null;}catch{return null;} }
