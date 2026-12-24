export type AnalysisTransaction = {
  transaction_date: string;
  yyyymm: number | null;
  amount: number;
  transaction_type: string;
  included_in_expenses: boolean;
  category: string | null;
  description?: string;
  subcategory?: string | null;
  analysis_group?: string | null;
  expense_nature?: string | null;
  source_type?: string | null;
  duplicate_status?: string | null;
  status?: string | null;
};

export function analysisPeriod(row: AnalysisTransaction): string {
  const period = String(row.yyyymm || "");
  if (/^\d{4}(0[1-9]|1[0-2])$/.test(period)) return period;
  const date = row.transaction_date?.slice(0, 7).replace("-", "") || "";
  return /^\d{4}(0[1-9]|1[0-2])$/.test(date) ? date : "";
}

export function summarizeExpenses(rows: AnalysisTransaction[]) {
  const categories = new Map<string, { category: string; total: number; count: number }>();
  for (const row of rows) {
    if (["confirmed_duplicate","possible"].includes(row.duplicate_status||"") || (row.status&&row.status!=="done") || !row.included_in_expenses || row.transaction_type !== "expense" ||
        !Number.isFinite(row.amount) || row.amount >= 0) continue;
    const category = row.category?.trim() || "לא מסווג";
    const entry = categories.get(category) || { category, total: 0, count: 0 };
    entry.total += Math.round(-row.amount * 100);
    entry.count++;
    categories.set(category, entry);
  }
  const ranked = [...categories.values()]
    .map(row => ({ ...row, total: row.total / 100 }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, "he"));
  return {
    total: ranked.reduce((sum, row) => sum + Math.round(row.total * 100), 0) / 100,
    count: ranked.reduce((sum, row) => sum + row.count, 0),
    top: ranked.slice(0, 10),
  };
}

export function summarizeMerchants(rows: AnalysisTransaction[]) {
  const names = new Map<string, string>();
  const categories = new Map<string, Set<string>>();
  const summary = summarizeExpenses(rows.map(row => {
    let name = (row.description || "בית עסק לא ידוע").normalize("NFKC")
      .replace(/[\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
    // Generic bank descriptions can represent several different payees.
    if (/^(העברה מהחשבון|העברה לחשבון|העברה מבנק אחר|ספקים|PAYBOX)$/i.test(name)) {
      name += ` — ${row.subcategory?.trim() || "מקבל לא מזוהה"}`;
    }
    const key = name.toLocaleLowerCase("he-IL");
    if (!names.has(key)) names.set(key, name);
    const display = names.get(key)!;
    if (row.included_in_expenses && row.transaction_type === "expense" && row.amount < 0 && !["confirmed_duplicate","possible"].includes(row.duplicate_status||"") && (!row.status||row.status==="done")) {
      const set = categories.get(display) || new Set<string>();
      set.add(row.category?.trim() || "לא מסווג");
      categories.set(display,set);
    }
    return { ...row, category: display };
  }));
  return { ...summary, top: summary.top.map(row=>({...row, expenseCategory:[...(categories.get(row.category)||[])].sort().join(" / ")})) };
}

export function topTransactions(rows: AnalysisTransaction[]) {
  return rows.filter(row=>row.included_in_expenses && row.transaction_type==="expense" && Number.isFinite(row.amount) && row.amount<0 && !["confirmed_duplicate","possible"].includes(row.duplicate_status||"") && (!row.status || row.status==="done")).sort((a,b)=>a.amount-b.amount).slice(0,10);
}

export function summarizeSpecialEvents(rows: AnalysisTransaction[]) {
  const groups = new Map<string, { category: string; total: number; count: number }>();
  for (const row of rows) {
    if (["confirmed_duplicate","possible"].includes(row.duplicate_status||"") || (row.status&&row.status!=="done") || !row.included_in_expenses || !Number.isFinite(row.amount) ||
        !((row.transaction_type === "expense" && row.amount < 0) ||
          (row.transaction_type === "refund" && row.amount > 0))) continue;
    const name = row.analysis_group?.trim() ||
      (row.expense_nature === "one_time" ? row.subcategory?.trim() || row.category?.trim() || "הוצאה חד־פעמית" : "");
    if (!name) continue;
    const entry = groups.get(name) || { category: name, total: 0, count: 0 };
    entry.total -= Math.round(row.amount * 100);
    entry.count++;
    groups.set(name, entry);
  }
  return [...groups.values()].map(row => ({ ...row, total: row.total / 100 }))
    .sort((a,b) => b.total - a.total || a.category.localeCompare(b.category, "he"));
}
