import { useEffect, useState } from 'react';
import { useLang } from './lang.jsx';

// Chrome offers this once, soon after the page opens, so it is caught before any page is drawn.
let offer = null;
const waiting = new Set();
const tell = (value) => { offer = value; waiting.forEach((set) => set(value)); };
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); tell(e); });
window.addEventListener('appinstalled', () => tell(null));

// The app then opens at once, also while the server wakes up. See public/sw.js.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

/** "Put it on the home screen", only on phones that can do it with one tap. iPhone steps are in the reminder card and the help. */
export function InstallCard() {
  const { t } = useLang();
  const [event, setEvent] = useState(offer);
  useEffect(() => { waiting.add(setEvent); return () => waiting.delete(setEvent); }, []);
  if (!event) return null;
  const install = async () => { await event.prompt(); tell(null); };
  return (
    <section className="sheet reminder">
      <h2>{t('फ़ोन की स्क्रीन पर रखें?', 'Keep it on your home screen?')}</h2>
      <p>{t('फिर easyStudy एक टैप में खुलेगा, जैसे कोई ऐप।', 'Then easyStudy opens with one tap, like an app.')}</p>
      <button type="button" className="btn primary" onClick={install}>{t('स्क्रीन पर जोड़ें', 'Add to home screen')}</button>
    </section>
  );
}
