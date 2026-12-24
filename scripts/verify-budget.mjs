import assert from "node:assert/strict";
import { summarizeBudget, budgetPeriod, totalAllocation } from "../src/budget-model.ts";
const base={transaction_date:"2026-12-20",description:"test",amount:-100,transaction_type:"expense",category:"מזון",subcategory:null,included_in_expenses:true,source_type:"credit_card",yyyymm:202701,status:"done",duplicate_status:"clear"};
const rows=[base,{...base,amount:20,transaction_type:"refund"},{...base,amount:-999,duplicate_status:"possible"},{...base,amount:-5000,source_type:"bank",category:"כרטיסי אשראי"},{...base,amount:-150,yyyymm:202702},{...base,amount:-1000,source_type:"bank",transaction_type:"transfer",included_in_expenses:false,subcategory:"החזר הלוואה ללא ריבית"},{...base,amount:-100,transaction_type:"income"}];
assert.equal(budgetPeriod(base),202701);
assert.deepEqual(summarizeBudget(rows,2027,1),{food:80,loan:1000});
assert.deepEqual(summarizeBudget(rows,2027),{food:230,loan:1000});
assert.equal(totalAllocation({food:500,loan:100}),600);
console.log("Budget model checks passed");
