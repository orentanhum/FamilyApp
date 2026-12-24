import assert from "node:assert/strict";
import { fixed2028, bridgePayment, bridgeNeed, summarizeBudget, budgetPeriod, totalAllocation, monthlyForecast, majorGroups, majorTotal, majorMonth, fixedEstimates, budgetCategory } from "../src/budget-model.ts";
const base={transaction_date:"2026-12-20",description:"test",amount:-100,transaction_type:"expense",category:"מזון",subcategory:null,included_in_expenses:true,source_type:"credit_card",yyyymm:202701,status:"done",duplicate_status:"clear"};
const rows=[base,{...base,amount:20,transaction_type:"refund"},{...base,amount:-999,duplicate_status:"possible"},{...base,amount:-5000,source_type:"bank",category:"כרטיסי אשראי"},{...base,amount:-150,yyyymm:202702},{...base,amount:-1000,source_type:"bank",transaction_type:"transfer",included_in_expenses:false,subcategory:"החזר הלוואה ללא ריבית"},{...base,amount:-100,transaction_type:"income"}];
assert.equal(budgetPeriod(base),202701);
assert.deepEqual(summarizeBudget(rows,2027,1),{food:80,loan:1000});
assert.deepEqual(summarizeBudget(rows,2027),{food:230,loan:1000});
assert.equal(totalAllocation({food:500,loan:100}),600);
console.log("Budget model checks passed");

const ortho={...base,description:"Dentist",category:"בריאות",subcategory:"אורתודונטיה",amount:-2000,yyyymm:202604};
const largeRows=[ortho,{...ortho,subcategory:null,yyyymm:202701},{...base,category:"נופש ונסיעות",amount:-42000,yyyymm:202609}];
const majors=majorGroups(largeRows);
const teeth=majors.find(g=>g.key==="orthodontics");
assert.equal(majorTotal(teeth,2026),2000);
assert.equal(majorTotal(teeth,2027),2000);
assert.deepEqual(majorMonth(teeth,{"majorReference:orthodontics":16000},1),{booked:2000,extra:1000,forecast:3000});
assert.equal(majorMonth(teeth,{"major:orthodontics:1":500},1).forecast,2500);
assert.equal(budgetCategory({...base,category:"דיור ושירותים",subcategory:"ארנונה"}),"propertyTax");
const forecast=monthlyForecast(rows,{food:500,loan:1000,rent:2700,rentEndMonth:8},1,2027,{loan:1000,rent:2700},{});
assert.equal(forecast.items.find(x=>x.key==="food").remaining,420);
assert.equal(forecast.items.find(x=>x.key==="loan").remaining,0);
assert.equal(forecast.forecast,forecast.committed+forecast.variableRemaining);
assert.equal(monthlyForecast([], {rentEndMonth:8},9,2027,{rent:2700},{}).items.find(x=>x.key==="rent").target,0);
console.log("Monthly commitments and major expense checks passed");
const installment={...base,description:"Appliance vendor",category:"בית וציוד",subcategory:null,amount:-1500,transaction_date:"2026-07-01"};
assert.equal(majorTotal(majorGroups([202607,202608,202609,202610].map(yyyymm=>({...installment,yyyymm})))[0],2026),6000);
const tax={...base,category:"דיור ושירותים",subcategory:"ארנונה",amount:-3400,yyyymm:202701};
const taxYear=Array.from({length:12},(_,i)=>monthlyForecast([tax],{propertyTax:1700},i+1,2027).items.find(x=>x.key==="propertyTax").forecast).reduce((s,x)=>s+x,0);
assert.ok(Math.abs(taxYear-20400)<0.01);
assert.equal(fixedEstimates([tax],{propertyTax:1700}).propertyTax,1700);

const schoolBefore={...base,description:"School",category:"חינוך",subcategory:"בית ספר",amount:-2600,yyyymm:202606};
const schoolAfter={...schoolBefore,amount:-818,yyyymm:202611};
assert.equal(fixedEstimates([schoolBefore,schoolAfter],{school:850}).school,850);
assert.equal(monthlyForecast([schoolBefore,schoolAfter],{school:850},1).items.find(x=>x.key==="school").target,850);

const base2028={rent:2700,support:2000,mortgage:7200,loan:1000};
const scenario={scenarioMortgageReduction:2600,scenarioMortgageStart:1,scenarioLoanBalance:15000,scenarioLoanPayment:1000};
assert.deepEqual(fixed2028(base2028,scenario,1),{rent:0,support:0,mortgage:4600,loan:1000});
assert.equal(fixed2028(base2028,scenario,3).loan,1000);
assert.equal(fixed2028(base2028,scenario,4).loan,0);
assert.equal(fixed2028(base2028,{...scenario,scenarioMortgageReduction:10000},1).mortgage,0);
assert.equal(monthlyForecast([],{supportEndMonth:8},9,2027,{support:2000},{}).items.find(x=>x.key==="support").target,0);
assert.equal(bridgePayment(36000,0,36),1000);
assert.ok(bridgePayment(36000,5,36)>1000);
assert.equal(bridgeNeed([5000,6000,2000],4000,1000),2000);
assert.equal(bridgeNeed([5000],0,1000),null);
assert.equal(majorMonth(teeth,{"majorReference:orthodontics":16000},1,2028).forecast,0);
console.log("2028 transition and bridge scenario checks passed");

assert.deepEqual(Object.fromEntries(Object.entries(fixedEstimates([],{rent:2700,support:2000,loan:1000})).filter(([k])=>["rent","support","loan"].includes(k))),{rent:2700,support:2000,loan:1000});

assert.equal(majorMonth(teeth,{"majorTarget:orthodontics:1":2000},1).extra,0);
assert.equal(majorMonth(teeth,{"majorTarget:orthodontics:2":2000},2).extra,2000);
