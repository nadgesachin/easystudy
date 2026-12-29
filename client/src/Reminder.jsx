import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { errorText, useLang } from './lang.jsx';
import { ErrorNote, useAction } from './ui.jsx';

const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const keyBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const subscription = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;

/** Before signing out, so the next person on this phone gets no messages meant for this parent. */
export async function forgetPhone() {
  if (!canPush) return;
  try {
    const sub = await subscription();
    if (!sub) return;
    await api.del('/parent/reminder', { endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch { /* signing out must always work */ }
}

const clockTime = (time) => { const [h, m] = time.split(':'); return `${h % 12 || 12}:${m}`; };

export function Reminder() {
  const { t, lang } = useLang();
  const { busy, error, run } = useAction();
  const [info, setInfo] = useState(null);

  const load = useCallback(async () => {
    const data = await api.get('/parent/reminder');
    const sub = canPush ? await subscription() : null;
    setInfo({ ...data, on: Boolean(sub && data.phones.includes(sub.endpoint)), blocked: canPush && Notification.permission === 'denied' });
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);

  if (!info?.key || (!canPush && !isApple)) return null;
  const turnOn = () => run(async () => {
    if ((await Notification.requestPermission()) !== 'granted') { await load(); return; }
    await navigator.serviceWorker.register('/sw.js'); // already there, except while developing
    const registration = await navigator.serviceWorker.ready;
    const old = await registration.pushManager.getSubscription();
    if (old) await old.unsubscribe(); // it may belong to an older key
    const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(info.key) });
    await api.post('/parent/reminder', { ...sub.toJSON(), lang });
    await load();
  });
  const turnOff = () => run(async () => { await forgetPhone(); await load(); });

  let help = t(`शाम ${clockTime(info.time)} बजे, सिर्फ़ तब जब साइन करना बाकी हो।`, `At ${clockTime(info.time)} in the evening, only if you have not signed.`);
  if (!canPush) help = t('iPhone पर: Share दबाएँ, "Add to Home Screen" चुनें, फिर वहाँ से easyStudy खोलें।', 'On iPhone: tap Share, choose "Add to Home Screen", then open easyStudy from there.');
  else if (info.blocked) help = t('इस फ़ोन पर नोटिफिकेशन बंद हैं। ब्राउज़र की सेटिंग में easyStudy के लिए चालू करें।', 'Notifications are blocked. Allow them for easyStudy in the browser settings.');
  return (
    <section className="sheet reminder">
      <h2>{info.on ? t('शाम का रिमाइंडर चालू है', 'Evening reminder is on') : t('शाम को याद दिलाएँ?', 'Remind you in the evening?')}</h2>
      <p>{help}</p>
      <ErrorNote>{error && errorText(error, t)}</ErrorNote>
      {canPush && !info.blocked && (info.on
        ? <button type="button" className="btn outline" disabled={busy} onClick={turnOff}>{t('रिमाइंडर बंद करें', 'Turn off')}</button>
        : <button type="button" className="btn primary" disabled={busy} onClick={turnOn}>{t('रिमाइंडर चालू करें', 'Turn on')}</button>)}
    </section>
  );
}
