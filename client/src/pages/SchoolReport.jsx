import { useState } from 'react';
import { timeText } from '../lang.jsx';
import { Loading, useLoad } from '../ui.jsx';

const monthName = (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const share = (value) => (value === null ? '–' : `${value}%`);

/** One page for the monthly meeting. Counts only, no child's name. */
export function SchoolReport({ id, today }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const { data: loaded, error } = useLoad(`/admin/schools/${id}/report?month=${month}`);
  // The last month stays loaded while the next one comes. It must never stand under the wrong heading.
  const data = loaded?.month === month ? loaded : null;
  return (
    <>
      <section className="card stack report">
        <div className="row between"><h2>{monthName(month)}</h2><div className="row no-print"><input className="month" type="month" aria-label="Month" max={today.slice(0, 7)} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /><button type="button" className="btn primary" disabled={!data} onClick={() => window.print()}>Print or save as PDF</button></div></div>
        {!data ? <Loading error={error} /> : (
          <>
            <p>{data.school}</p>
            <div className="scroll"><table>
              <thead><tr><th>Class</th><th>Teacher</th><th className="num">Homework</th><th className="num">Signed</th><th className="num">Done</th><th className="num">Checked</th><th className="num">Not understood</th><th className="num">Support plans</th><th className="num">Better now</th></tr></thead>
              <tbody>{data.classes.map((c) => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.teacher ?? 'No teacher'}</td><td className="num">{c.homework}</td><td className="num">{share(c.signed)}</td><td className="num">{share(c.done)}</td><td className="num">{share(c.checked)}</td><td className="num">{c.doubts}</td><td className="num">{c.support}</td><td className="num">{c.better}</td></tr>)}</tbody>
            </table></div>
            {!data.classes.length && <p>No classes yet.</p>}
            <small>“Signed” is the share of answers that parents gave. “Done” leaves out missing signs, because they say nothing about the child’s work.</small>
          </>
        )}
      </section>
      <Changes id={id} />
      <Access id={id} />
    </>
  );
}

export const ROLE = { admin: 'Main admin', school: 'School admin', teacher: 'Teacher' };

function Changes({ id }) {
  const { data } = useLoad(`/admin/schools/${id}/changes`);
  const [all, setAll] = useState(false);
  if (!data) return null;
  return (
    <section className="card stack no-print">
      <h2>Who changed what</h2>
      {data.length ? <ol className="steps">{(all ? data : data.slice(0, 8)).map((c) => <li key={c.id}><b>{c.what}</b><small>{c.by} ({ROLE[c.role] ?? c.role}), {timeText(c.at)}</small></li>)}</ol> : <p>New logins, passwords, teachers and classes are written down here from now on.</p>}
      {!all && data.length > 8 && <button type="button" className="btn outline" onClick={() => setAll(true)}>Show all</button>}
    </section>
  );
}

export function AccessList({ rows }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {rows.length ? <ol className="steps">{(all ? rows : rows.slice(0, 8)).map((a) => <li key={a.id}><b>{a.what}{a.times > 1 ? `, ${a.times} times that day` : ''}</b><small>{a.by} ({ROLE[a.role] ?? a.role}), {timeText(a.at)}</small></li>)}</ol> : <p>Sign-ins are written down here from now on.</p>}
      {!all && rows.length > 8 && <button type="button" className="btn outline" onClick={() => setAll(true)}>Show all</button>}
    </>
  );
}

function Access({ id }) {
  const { data } = useLoad(`/admin/schools/${id}/access`);
  if (!data) return null;
  return (
    <section className="card stack no-print">
      <h2>Who signed in and opened children’s data</h2>
      <p>If a teacher does not remember a sign-in, or there are many wrong passwords, make a new password for them under Teachers.</p>
      <AccessList rows={data} />
    </section>
  );
}
