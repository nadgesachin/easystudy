import { createContext, useContext, useEffect, useState } from 'react';

const LangContext = createContext(null);
// English unless this person chose Hindi. (An older version saved Hindi as "lang" without asking.)
const KEY = 'chosen-lang';
const saved = () => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};

export function LangProvider({ children }) {
  const [lang, setLang] = useState(saved() === 'hi' ? 'hi' : 'en');
  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(KEY, lang); } catch { /* private window: keep it for this visit only */ }
  }, [lang]);
  const t = (hi, en) => (lang === 'hi' ? hi : en);
  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

export function LangButton() {
  const { lang, setLang } = useLang();
  return (
    <button type="button" className="btn ghost-light" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>
      {lang === 'hi' ? 'English' : 'Hindi'}
    </button>
  );
}

export const dayName = (day, lang = 'en') =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const timeText = (iso, lang = 'en') =>
  new Date(iso).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** Server messages are in English; these are the ones a parent can meet. */
const HINDI = {
  offline: 'इंटरनेट नहीं चल रहा है। दोबारा कोशिश करें।',
  invite_invalid: 'ये QR कोड पुराना हो गया है या इस्तेमाल हो चुका है। टीचर से नया QR कोड लें।',
  waking: 'पोर्टल अभी शुरू हो रहा है। एक मिनट बाद दोबारा कोशिश करें।',
  scan_failed: 'फेस या फिंगरप्रिंट मैच नहीं हुआ। दोबारा कोशिश करें।',
  challenge_expired: 'समय ज़्यादा लग गया। दोबारा कोशिश करें।',
  unknown_passkey: 'ये फ़ोन रजिस्टर नहीं है। टीचर से QR कोड लें।',
  closed: 'इस दिन का साइन-ऑफ बंद हो चुका है। टीचर से बात करें।',
  changed: 'टीचर ने अभी होमवर्क बदला है। दोबारा देखकर साइन करें।',
  photo_unreadable: 'ये फ़ोटो नहीं खुल रही है। दोबारा खींचें।',
  photos_full: 'अभी फ़ोटो के लिए जगह नहीं है। आपका साइन ही काफ़ी है।',
  photos_off: 'टीचर ने फ़ोटो बंद कर दी है। आपका साइन ही काफ़ी है।',
  incomplete: 'साइन करने से पहले हर विषय का जवाब चुनें।',
};
export function errorText(error, t) {
  if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
    return t('फेस या फिंगरप्रिंट पूरा नहीं हुआ। दोबारा कोशिश करें।', 'The face or fingerprint check was not finished. Please try again.');
  }
  if (error.name === 'InvalidStateError') return t('ये फ़ोन पहले से रजिस्टर है।', 'This phone is already registered.');
  return t(HINDI[error.code] ?? 'कुछ गड़बड़ हुई। दोबारा कोशिश करें।', error.message);
}
