import assert from "node:assert/strict";
import {totals,scanRecurring,safeSource} from "../src/money-finder.ts";
const item={opportunity_key:"one",status:"open",annual_potential:120,oneoff_potential:20,annual_realized:0,cash_realized:0};
assert.deepEqual(totals([item,item,{...item,opportunity_key:"two",status:"resolved",annual_potential:999,oneoff_potential:999,annual_realized:40,cash_realized:10}]),{annual:120,oneoff:20,annualRealized:40,cashRealized:10,open:1});
const row={id:"1",description:"TEST",amount:-10,transaction_type:"expense",included_in_expenses:true,category:"תקשורת",source_type:"credit_card",duplicate_status:"clear"};
const rows=[{...row,transaction_date:"2026-01-01"},{...row,id:"2",transaction_date:"2026-02-01"},{...row,id:"3",transaction_date:"2026-03-01",amount:-20},{...row,id:"4",transaction_date:"2026-03-01",amount:-20},{...row,id:"5",transaction_date:"2026-04-01",amount:-100,duplicate_status:"confirmed_duplicate"}];
assert.equal(scanRecurring(rows).length,1);assert.equal(scanRecurring(rows)[0].months,3);assert.equal(scanRecurring(rows)[0].priceFlag,true);assert.equal(scanRecurring(rows)[0].latestAmount,20);
assert.equal(safeSource("javascript:alert(1)"),null);assert.equal(safeSource("https://evil.example"),null);assert.equal(safeSource("https://mail.google.com/mail/u/0/"),"https://mail.google.com/mail/u/0/");
console.log("Money Finder model checks passed");