import { useState } from 'react';
import { api } from './api.js';
import { SubjectIcon, subjectLook } from './fx.jsx';
import { Icon } from './icons.jsx';
import { errorText, useLang } from './lang.jsx';
import { pagePhoto } from './photo.js';
import { ErrorNote, useAction } from './ui.jsx';

/** The parent may add the notebook page of each subject. Nothing waits for it: the sign counts without a photo. */
export function PagePhotos({ child, items, reload }) {
  const { t } = useLang();
  const { busy, error, run } = useAction();
  const [working, setWorking] = useState(null);
  if (!items.length) return null;
  const path = (item) => `/parent/children/${child.id}/photos/${item.id}`;
  const act = (item, action) => { setWorking(item.id); return run(async () => { await action(); await reload(); }).finally(() => setWorking(null)); };
  const add = (item, input) => {
    const [file] = input.files;
    input.value = ''; // so that the same photo can be chosen again after an error
    if (!file) return;
    act(item, async () => {
      const form = new FormData();
      form.append('photo', await pagePhoto(file), 'page.jpg');
      await api.put(path(item), form);
    });
  };
  return (
    <section className="pages" aria-label={t('कॉपी की फ़ोटो', 'Photos of the notebook')}>
      <h3>{t('कॉपी की फ़ोटो (चाहें तो)', 'Photo of the notebook (if you like)')}</h3>
      <ul>{items.map((i) => (
        <li key={i.id} className={`${subjectLook(i.subject).tone}${working === i.id ? ' busy' : ''}`}>
          <label className={i.photo ? 'has' : ''}>
            {i.photo ? <img src={`/api/photos/${i.photo}`} alt={t(`${i.subject} की कॉपी`, `Notebook page, ${i.subject}`)} /> : <span className="book"><SubjectIcon name={i.subject} /></span>}
            <b>{i.subject}</b>
            <small>{working === i.id ? t('रुकिए…', 'Please wait…') : <><Icon name="camera" />{i.photo ? t('बदलें', 'Change') : t('फ़ोटो', 'Add')}</>}</small>
            <input type="file" accept="image/*" disabled={busy} aria-label={t(`${i.subject}: फ़ोटो चुनें`, `${i.subject}: choose a photo`)} onChange={(e) => add(i, e.target)} />
          </label>
          {i.photo && <button type="button" disabled={busy} onClick={() => act(i, () => api.del(path(i)))} aria-label={t(`${i.subject}: फ़ोटो हटाएँ`, `${i.subject}: remove the photo`)}>✕</button>}
        </li>
      ))}</ul>
      <ErrorNote>{error && errorText(error, t)}</ErrorNote>
      <small>{t('सिर्फ़ कॉपी की फ़ोटो लें, बच्चे की नहीं। इसे सिर्फ़ इस कक्षा के टीचर देखते हैं, और 7 दिन बाद यह अपने आप मिट जाती है।', 'Take only the page, not your child. Only the teachers of this class see it, and it is deleted by itself after 7 days.')}</small>
    </section>
  );
}
