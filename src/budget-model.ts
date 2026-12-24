export const budgetItems = [
 ["mortgage","משכנתה","fixed"],["rent","שכר דירה למשפחה","fixed"],["support","תמיכה במשפחה","fixed"],["school","בית ספר","fixed"],["insurance","ביטוחים","fixed"],["healthFund","קופת חולים","fixed"],["communications","תקשורת ומנויים","fixed"],["carFinance","מימון רכב","fixed"],["loan","החזר הלוואות","fixed"],
 ["food","מזון","variable"],["travel","חופשות ונסיעות","variable"],["utilities","דיור ושירותים","variable"],["transport","רכב ותחבורה","variable"],["dining","מסעדות וקפה","variable"],["education","לימודים נוספים","variable"],["health","בריאות","variable"],["sport","ספורט ופנאי","variable"],["clothing","ביגוד והנעלה","variable"],["other","כללי ורזרבה","variable"],["gifts","מתנות","variable"],["home","בית וציוד","variable"],["care","פארם וטיפוח","variable"],["pets","בעלי חיים","variable"]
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
 if(["דיור","דיור ושירותים"].includes(c))return "utilities";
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
export function summarizeBudget(rows:BudgetTransaction[],year:number,month=0,from=1,to=12){
 const result:Record<string,number>={};
 for(const t of rows){
 const p=budgetPeriod(t),m=p%100;
 if(Math.floor(p/100)!==year||m<from||m>to||(month&&m!==month))continue;
 if(t.status&&t.status!=="done"||["confirmed_duplicate","possible"].includes(t.duplicate_status||""))continue;
 if(t.category==="כרטיסי אשראי"&&t.source_type==="bank")continue;
 const special=t.source_type==="bank"&&["שכר דירה רום – ירושלים","תמיכה חודשית לרום","החזר הלוואה ללא ריבית"].includes(t.subcategory||"");
 if(!t.included_in_expenses&&!special)continue;
 if(!["expense","refund","transfer"].includes(t.transaction_type))continue;
 const k=budgetCategory(t);result[k]=(result[k]||0)-Number(t.amount);
 }
 return result;
}
export function totalAllocation(alloc:Record<string,number>){return budgetItems.reduce((sum,x)=>sum+Number(alloc[x.key]||0),0);}
