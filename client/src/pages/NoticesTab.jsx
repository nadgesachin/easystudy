import { useState } from 'react';
import { api } from '../api.js';
import { timeText } from '../lang.jsx';
import { ErrorNote, Field, Loading, useAction, useLoad } from '../ui.jsx';

export function NoticesTab({ id }) {
  const { data, error, reload } = useLoad(`/classes/${id}/notices`);
  const [form, setForm] = useState({ text: '', studentId: '' });
  const [sent, setSent] = useState(false);
  const action = useAction();
  if (!data) return <Loading error={error} />;
  const send = (e) => {
    e.preventDefault();
    action.run(async () => { await api.post(`/classes/${id}/notices`, form); setForm({ text: '', studentId: '' }); setSent(true); await reload(); });
  };
  const remove = (n) => action.run(async () => { await api.del(`/classes/${id}/notices/${n.id}`); await reload(); });
  return (
    <section className="narrow stack">
      <form className="card" onSubmit={send} onChange={() => setSent(false)}>
        <Field label="To"><select value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
          <option value="">All parents of the class</option>
          {data.students.map((s) => <option key={s.id} value={s.id}>Only the parents of {s.rollNo}. {s.name}</option>)}
        </select></Field>
        <Field label="Message" hint="Parents see it in easyStudy for 14 days. Phones with the reminder turned on get a notification."><textarea rows="3" required maxLength="500" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Parents’ meeting on Saturday at 10 AM" /></Field>
        <ErrorNote>{action.error?.message}</ErrorNote>
        <div className="row"><button className="btn primary" disabled={action.busy}>Send message</button>{sent && <span role="status">Sent</span>}</div>
      </form>
      <div className="card">
      <h2>Sent messages</h2>
      {!data.notices.length && <p>No messages in the last 30 days.</p>}
      <ul className="notices">{data.notices.map((n) => (
        <li key={n.id}><p>{n.text}</p><div className="row between"><small>{n.by}, {timeText(n.at)}. {n.student ? `Only ${n.student}. ${!n.phones ? 'No phone registered yet: tell them another way' : n.seen ? 'Opened by the family' : 'Not opened yet'}` : `Whole class. Opened by ${n.seen} of ${n.phones} families with a phone`}</small>{n.canDelete && <button type="button" className="btn quiet" disabled={action.busy} onClick={() => remove(n)}>Delete</button>}</div></li>
      ))}</ul>
      </div>
    </section>
  );
}
