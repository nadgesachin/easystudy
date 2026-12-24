import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { timeText } from '../lang.jsx';
import { ErrorNote, RELATIONS, useAction } from '../ui.jsx';

/** Paper slips for a parents' meeting, so a whole class can register at the same time. */
export function Slips() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  return (
    <main className="page slips-page">
      <div className="no-print">
        <h1>QR slips for a parents’ meeting</h1>
        <p>One slip for each parent of a child who has no registered parent yet. Each works once, for 7 days.</p>
        <p className="hint">Give each slip into the parent’s own hand. Do not send it home with the child: whoever scans it can sign.</p>
        <ErrorNote>{error?.message}</ErrorNote>
        {data?.noParent.length > 0 && <p>No parent is on the list yet for: {data.noParent.join(', ')}. Add them on the students page.</p>}
        {data && !data.slips.length && <p role="status">No slips are needed.</p>}
        <div className="row">
          {data?.slips.length > 0
            ? <button type="button" className="btn primary" onClick={() => window.print()}>Print {data.slips.length} slips</button>
            : <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => setData(await api.post(`/classes/${id}/invites`)))}>{busy ? 'Making slips…' : 'Make slips'}</button>}
          <Link className="btn outline" to={`/class/${id}?tab=students`}>Back to the class</Link>
        </div>
        <small>Making new slips cancels QR codes shown or printed before.</small>
      </div>
      {data && (
        <div className="slips">{data.slips.map((s) => (
          <article key={`${s.rollNo}-${s.parent}-${s.relation}`}>
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(s.svg)}`} alt={`QR code for ${s.parent}`} />
            <div>
              <b>{s.parent}</b> <small>{RELATIONS[s.relation]}</small>
              <p>{s.rollNo}. {s.student}<br />Class {data.className}, {data.school}</p>
              <p>Scan with your phone’s camera, then register your face or fingerprint. Works until {timeText(data.expiresAt)}.</p>
            </div>
          </article>
        ))}</div>
      )}
    </main>
  );
}
