import React, { useState } from "react";
import { analysisPeriod, summarizeExpenses, summarizeMerchants, summarizeSpecialEvents, topTransactions, type AnalysisTransaction } from "./annual-analysis";

const money = (value: number) => new Intl.NumberFormat("he-IL", {
  style: "currency", currency: "ILS",
}).format(value);
const monthNames = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

function Ranking({ summary, label, column = "קטגוריה" }: {
  summary: ReturnType<typeof summarizeExpenses> & {top: Array<{category:string;total:number;count:number;expenseCategory?:string}>}; label: string; column?: string;
}) {
  if (!summary.count) return <p className="annualEmpty">אין הוצאות להצגה בתקופה זו.</p>;
  return <div className="tablewrap annualTable"><table aria-label={label}>
    <thead><tr><th>דירוג</th><th>{column}</th>{column==="בית עסק / מקבל"&&<th>קטגוריה</th>}<th>תנועות</th><th>סה״כ הוצאות</th><th>אחוז מההוצאות</th></tr></thead>
    <tbody>{summary.top.map((row, index) => <tr key={row.category}>
      <td>{index + 1}</td><th scope="row">{row.category}</th>{column==="בית עסק / מקבל"&&<td>{("expenseCategory" in row ? row.expenseCategory : "") || "—"}</td>}<td>{row.count}</td>
      <td dir="ltr">{money(row.total)}</td>
      <td>{new Intl.NumberFormat("he-IL", { style: "percent", maximumFractionDigits: 1 }).format(row.total / summary.total)}</td>
    </tr>)}</tbody>
  </table></div>;
}

export default function AnnualAnalysis({ rows }: { rows: AnalysisTransaction[] }) {
  const currentYear = new Intl.DateTimeFormat("en", { timeZone: "Asia/Jerusalem", year: "numeric" }).format(new Date());
  const years = [...new Set([currentYear, ...rows.map(row => analysisPeriod(row).slice(0, 4)).filter(Boolean)])].sort().reverse();
  const [year, setYear] = useState(currentYear);
  const dated = rows.map(row => ({ row, period: analysisPeriod(row) }));
  const annual = summarizeExpenses(dated.filter(item => item.period.slice(0, 4) === year).map(item => item.row));
  const merchants = summarizeMerchants(dated.filter(item => item.period.slice(0, 4) === year).map(item => item.row));
  const events = summarizeSpecialEvents(dated.filter(item => item.period.slice(0, 4) === year).map(item => item.row));
  const largest = topTransactions(dated.filter(item => item.period.slice(0,4)===year).map(item=>item.row));
  const monthly = monthNames.map((name, index) => {
    const period = year + String(index + 1).padStart(2, "0");
    const monthRows = dated.filter(item => item.period === period).map(item => item.row);
    return { name, period, hasData: monthRows.length > 0, summary: summarizeExpenses(monthRows) };
  });
  return <div className="annualAnalysis">
    <div className="title annualTitle"><div><h2>ניתוח שנתי</h2>
      <p>טופ 10 בתי עסק בשנה, ואחריהם קטגוריות ההוצאה בשנה ובכל חודש</p></div>
      <label>שנה <select value={year} onChange={event => setYear(event.target.value)}>
        {years.map(value => <option key={value}>{value}</option>)}
      </select></label>
    </div>
    <p className="sub">לפי החודש המשויך לתנועה בסיכומים. כולל רק תנועות הוצאה שנכללות בחישוב; הכנסות, זיכויים וכפילויות מסומנות אינם נכללים.</p>
    <section className="cards" aria-label="סיכום השנה">
      <article><b>{money(annual.total)}</b><span>סה״כ הוצאות ב־{year}</span></article>
      <article><b>{annual.count}</b><span>תנועות הוצאה</span></article>
      <article><b>{monthly.filter(month => month.hasData).length}</b><span>חודשים עם תנועות במאגר</span></article>
    </section>
    <section className="annualSection" aria-labelledby="specialEventsTitle">
      <h3 id="specialEventsTitle">הוצאות גדולות ואירועים מיוחדים — {year}</h3>
      <p className="sub">תצוגה נוספת של הוצאות משויכות לאירועים והוצאות חד־פעמיות, בניכוי זיכויים משויכים. אין להוסיף סכומים אלה לסיכום השנתי. אירועים שטרם שויכו במלואם עשויים להציג סכום חלקי.</p>
      {events.length ? <div className="tablewrap annualTable"><table aria-label="הוצאות גדולות ואירועים מיוחדים">
        <thead><tr><th>אירוע / הוצאה</th><th>תנועות</th><th>סה״כ נטו</th></tr></thead>
        <tbody>{events.map(event => <tr key={event.category}><th scope="row">{event.category}</th><td>{event.count}</td><td dir="ltr">{money(event.total)}</td></tr>)}</tbody>
      </table></div> : <p className="annualEmpty">אין אירועים משויכים בתקופה זו.</p>}
    </section>
    <section className="annualSection" aria-labelledby="annualMerchantsTitle">
      <h3 id="annualMerchantsTitle">טופ 10 בתי עסק — סיכום הוצאות בשנת {year}</h3>
      <p className="sub">סיכום כל ההוצאות לכל בית עסק בשנה שנבחרה, מהגבוה לנמוך. האיחוד לפי שם העסק כפי שמופיע בתנועות; העברות כלליות מוצגות עם פירוט המקבל כשקיים.</p>
      <Ranking summary={merchants} column="בית עסק / מקבל" label={`טופ 10 בתי עסק בשנת ${year}`} />
    </section>
    <section className="annualSection"><h3>טופ 10 תנועות בודדות — {year}</h3>{largest.length ? <div className="tablewrap annualTable"><table><thead><tr><th>תאריך</th><th>בית עסק</th><th>קטגוריה</th><th>תת קטגוריה</th><th>סכום</th></tr></thead><tbody>{largest.map((r,i)=><tr key={i}><td>{r.transaction_date}</td><td>{r.description}</td><td>{r.category||"לא מסווג"}</td><td>{r.subcategory||"—"}</td><td dir="ltr">{money(-r.amount)}</td></tr>)}</tbody></table></div>:<p>אין תנועות להצגה.</p>}</section>
    <section className="annualSection" aria-labelledby="annualTopTitle">
      <h3 id="annualTopTitle">טופ 10 קטגוריות — שנת {year}</h3>
      <Ranking summary={annual} label={`טופ 10 קטגוריות בשנת ${year}`} />
    </section>
    <h3>טופ 10 קטגוריות לפי חודש</h3>
    <div className="annualMonths">{monthly.map(month => <section className="annualSection" key={month.period}>
      <div className="title"><h3>{month.name} {year}</h3>
        {month.summary.count > 0 && <span>{money(month.summary.total)} · {month.summary.count} תנועות</span>}
      </div>
      {month.hasData ? <Ranking summary={month.summary} label={`טופ 10 קטגוריות — ${month.name} ${year}`} />
        : <p className="annualEmpty">אין תנועות במאגר לחודש זה.</p>}
    </section>)}</div>
  </div>;
}
