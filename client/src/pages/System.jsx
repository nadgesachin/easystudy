import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { timeText } from '../lang.jsx';
import { Kite } from '../sky.jsx';
import { Dialog, ErrorNote, Field, Loading, StaffPage, useAction, useLoad } from '../ui.jsx';
import { mainNav } from './Admin.jsx';
import { AccessList } from './SchoolReport.jsx';

const DAY = 86400000;
const BACKUP_DAYS = 7;
const mb = (bytes) => { const n = bytes / 1048576; return `${n < 10 ? n.toFixed(1) : Math.round(n)} MB`; };
const daysAgo = (at) => { const n = Math.floor((Date.now() - new Date(at)) / DAY); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };

/** A coloured kite flies while a part works, a pale one needs a look. */
function Part({ n, ok, title, tag, children }) {
  return (
    <li className={ok ? '' : 'look'} style={{ '--i': n }}>
      <Kite n={n} pale={!ok} tail={false} />
      <div><div className="row between"><h2>{title}</h2><span className={`tag ${ok ? 'done' : 'unsigned'}`}>{tag}</span></div>{children}</div>
    </li>
  );
}

/** For the main admin: is everything running, and is there a copy? */
export function System() {
  const navigate = useNavigate();
  const { data, error, reload } = useLoad('/system');
  const [dialog, setDialog] = useState(null);
  const clear = useAction();
  if (!data) return <Loading error={error} signIn="/admin" />;
  const { database, reminder, backup, oldFiles, oldRecords, awake } = data;
  const full = database.bytes / database.limit;
  const fresh = Boolean(backup) && Date.now() - new Date(backup.at) < BACKUP_DAYS * DAY;
  return (
    <StaffPage title="System" subtitle="Is everything running, and is there a copy?" nav={mainNav('system', navigate)}
      actions={<button type="button" className="btn accent" onClick={() => setDialog('backup')}>Download a backup</button>}>
      <ul className="parts">
        <Part n={1} ok={fresh} title="Backup" tag={backup ? `Last one ${daysAgo(backup.at)}` : 'None yet'}>
          <p>The free database makes no copies by itself. Download one every week and after adding a class, and keep it on your computer, not in a chat.</p>
        </Part>
        <Part n={0} ok={full < 0.7} title="Database" tag={full < 0.7 ? 'Enough space' : 'Getting full'}>
          <div className="load" role="img" aria-label={`${Math.round(full * 100)}% used`}><i style={{ '--to': Math.min(1, full) }} /></div>
          <p>{mb(database.bytes)} of {mb(database.limit)} used. It answers in {database.answerMs} ms.</p>
          {oldFiles.count > 0 && <div className="row"><span>{oldFiles.count} {oldFiles.count === 1 ? 'photo or PDF' : 'photos and PDFs'} of homework older than {oldFiles.days} days ({mb(oldFiles.bytes)})</span><button type="button" className="btn outline small" onClick={() => setDialog('files')}>Clear them</button></div>}
          {oldRecords.count > 0 && <div className="row"><span>{oldRecords.count} homework older than {oldRecords.days} days. Nobody needs these records of children any more.</span><button type="button" className="btn outline small" onClick={() => setDialog('records')}>Remove them</button></div>}
        </Part>
        <Part n={2} ok={reminder.on} title="Evening reminder" tag={reminder.on ? 'On' : 'Off'}>
          <p>{reminder.phones} {reminder.phones === 1 ? 'parent has' : 'parents have'} it on. {reminder.last ? `Last sent ${timeText(reminder.last.at)}, to ${reminder.last.sent} ${reminder.last.sent === 1 ? 'parent' : 'parents'}.` : 'None sent yet.'}</p>
        </Part>
        <Part n={3} ok={Boolean(awake)} title="Awake in school hours" tag={awake ? `${awake.from} to ${awake.to}` : 'Not managed'}>
          <p>{awake ? 'A free server sleeps when nobody visits. The first visitor of the morning may wait up to a minute, then it stays on until night.' : 'The portal does not keep itself awake here. On a server that never sleeps, that is fine.'}</p>
        </Part>
        <Part n={4} ok={data.bot} title="Copy Bhai’s free chat" tag={data.bot ? 'Connected' : 'Commands only'}>
          <p>{data.bot ? 'The OpenRouter key is set. Try one question on a class panel.' : 'The commands and voice work. For free chat, put OPENROUTER_API_KEY into the server’s settings.'}</p>
        </Part>
        <Part n={5} ok={data.portal} title="School list" tag={data.portal ? 'From the DNH ICT portal' : 'Built-in list'}>
          <p>{data.portal ? 'Update school list on the Schools page reads it again.' : 'The 48 built-in names are used. You can add a school by hand.'}</p>
        </Part>
        <Part n={2} ok={Boolean(data.contact)} title="Questions about data" tag={data.contact ? 'Parents see whom to ask' : 'Nobody named yet'}>
          <Contact text={data.contact} onDone={reload} />
        </Part>
        <Part n={1} ok title="Main admin sign-ins" tag="Last 20">
          <AccessList rows={data.access} />
        </Part>
      </ul>
      {dialog === 'records' && (
        <Dialog title="Remove old records?" onClose={() => setDialog(null)}>
          <p>{oldRecords.count} homework older than {oldRecords.days} days are deleted for ever, with their signs and files, and so are messages and closed support plans of that time. Classes, children and parents stay. Download a backup first if the school still needs them.</p>
          <ErrorNote>{clear.error?.message}</ErrorNote>
          <button type="button" className="btn danger" disabled={clear.busy} onClick={() => clear.run(async () => { await api.del('/system/old-records'); setDialog(null); await reload(); })}>Remove {oldRecords.count} homework</button>
        </Dialog>
      )}
      {dialog === 'backup' && <Backup onClose={() => { setDialog(null); reload(); }} />}
      {dialog === 'files' && (
        <Dialog title="Clear old photos and PDFs?" onClose={() => setDialog(null)}>
          <p>{oldFiles.count} files are deleted for ever. The homework, its text and all signs stay.</p>
          <ErrorNote>{clear.error?.message}</ErrorNote>
          <button type="button" className="btn danger" disabled={clear.busy} onClick={() => clear.run(async () => { await api.del('/system/old-files'); setDialog(null); await reload(); })}>Clear {oldFiles.count} files</button>
        </Dialog>
      )}
    </StaffPage>
  );
}

function Contact({ text, onDone }) {
  const { busy, error, run } = useAction();
  const save = (e) => { e.preventDefault(); const form = Object.fromEntries(new FormData(e.currentTarget)); run(async () => { await api.put('/system/contact', form); await onDone(); }); };
  return (
    <form onSubmit={save}>
      <Field label="Name and phone or email, shown on the privacy page" hint="Everybody on the internet can read this. Leave it empty to show nobody."><input name="text" defaultValue={text} maxLength="200" placeholder="Head of the school, office phone" /></Field>
      <ErrorNote>{error?.message}</ErrorNote>
      <button className="btn outline small" disabled={busy}>Save</button>
    </form>
  );
}

function Backup({ onClose }) {
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const { again, ...values } = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      if (values.password !== again) throw new Error('The two passwords for the file are not the same');
      const url = URL.createObjectURL(await api.file('/system/backup', values));
      Object.assign(document.createElement('a'), { href: url, download: `easystudy-${new Date().toLocaleDateString('en-CA')}.backup` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setDone(true);
    });
  };
  return (
    <Dialog title="Download a backup" onClose={onClose}>
      {done ? (
        <><p className="success" role="status">The backup is saved in your downloads.</p>
          <p>Write its password on paper and keep it safe. Without it nobody can open the file, not even you.</p></>
      ) : (
        <form onSubmit={submit}>
          <p>One locked file with all schools, classes, children and homework. Whoever has the file and its password can read everything in it.</p>
          <Field label="Your sign-in password"><input name="current" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password for this file" hint="At least 10 characters, and not your sign-in password"><input name="password" type="password" autoComplete="off" minLength="10" required /></Field>
          <Field label="The same password again"><input name="again" type="password" autoComplete="off" required /></Field>
          <ErrorNote>{error?.message}</ErrorNote>
          <button className="btn primary" disabled={busy}>{busy ? 'Making the file… keep this page open' : 'Download'}</button>
        </form>
      )}
    </Dialog>
  );
}
