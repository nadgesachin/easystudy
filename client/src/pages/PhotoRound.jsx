import { useEffect, useState } from 'react';
import { Icon } from '../icons.jsx';
import { Dialog, ErrorNote, REASONS } from '../ui.jsx';

const ANSWERS = { self: 'did it alone', helped: 'did it with help' };

/** The notebook photos of one day, one after the other. Marking one brings the next that has no mark yet. */
export function PhotoRound({ pages, at, setAt, busy, error, onMark, onRemove, onClose }) {
  const [sure, setSure] = useState(false);
  const n = pages.findIndex((p) => p.photo === at);
  const page = pages[n];
  // The parent may take a photo back while the teacher is looking.
  useEffect(() => { if (!page) { if (pages.length) setAt(pages[0].photo); else onClose(); } }, [page, pages, setAt, onClose]);
  if (!page) return null;
  const go = (to) => { setSure(false); setAt(to.photo); };
  const mark = async (value) => {
    const next = [...pages.slice(n + 1), ...pages.slice(0, n)].find((p) => !p.mark);
    if (await onMark(page, page.mark === value ? null : value) && page.mark !== value && next) go(next);
  };
  const remove = async () => {
    const next = pages[n + 1] ?? pages[n - 1];
    setSure(false);
    if (await onRemove(page) && next) go(next);
  };
  return (
    <Dialog wide title={`${page.student.rollNo}. ${page.student.name}`} onClose={onClose}>
      <div className="photo-round">
        <figure key={page.photo}><img src={`/api/photos/${page.photo}`} alt={`Notebook page of ${page.student.name}, ${page.homework.subject}`} /></figure>
        <div className="stack">
          <p><b>{page.homework.subject}</b> {page.homework.title}<br /><small>{page.answer ? `Parent says: ${page.answer === 'not_done' ? REASONS[page.reason]?.[1].toLowerCase() ?? 'not done' : ANSWERS[page.answer]}` : 'The parent has not signed yet'}{page.stuck && ` (${page.stuck})`}</small></p>
          <div className="marks">
            <button type="button" className="verified" aria-pressed={page.mark === 'verified'} disabled={busy} onClick={() => mark('verified')}><Icon name="check" />Checked</button>
            <button type="button" className="not_done" aria-pressed={page.mark === 'not_done'} disabled={busy} onClick={() => mark('not_done')}><Icon name="cross" />Not done</button>
          </div>
          <ErrorNote>{error?.message}</ErrorNote>
          <div className="row between"><button type="button" className="btn outline" disabled={!n} onClick={() => go(pages[n - 1])}>← Before</button><span>{n + 1} of {pages.length}</span><button type="button" className="btn outline" disabled={n === pages.length - 1} onClick={() => go(pages[n + 1])}>Next →</button></div>
          <a href={`/api/photos/${page.photo}`} target="_blank" rel="noreferrer">Open the photo large</a>
          {sure
            ? <div className="stack"><p>Remove this photo for good? The parent’s sign stays.</p><div className="row"><button type="button" className="btn danger" disabled={busy} onClick={remove}>Yes, remove</button><button type="button" className="btn outline" onClick={() => setSure(false)}>No</button></div></div>
            : <button type="button" className="btn quiet" onClick={() => setSure(true)}>This photo should not be here</button>}
        </div>
      </div>
    </Dialog>
  );
}
