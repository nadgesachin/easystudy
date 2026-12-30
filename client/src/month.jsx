const monthName = (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The top of a monthly report: which month, and a button that prints it. */
export function MonthHead({ month, setMonth, max, ready }) {
  return (
    <div className="row between"><h2>{monthName(month)}</h2><div className="row no-print"><input className="month" type="month" aria-label="Month" max={max} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /><button type="button" className="btn primary" disabled={!ready} onClick={() => window.print()}>Print or save as PDF</button></div></div>
  );
}
