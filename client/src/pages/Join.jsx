import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
import { api } from '../api.js';
import { errorText, LangButton, useLang } from '../lang.jsx';
import { Sky } from '../sky.jsx';
import { ErrorNote, useAction, useLoad } from '../ui.jsx';

export function Join() {
  const { token } = useParams();
  const { t } = useLang();
  const { data, error } = useLoad(`/invite/${encodeURIComponent(token)}`);
  const [consent, setConsent] = useState(false);
  const action = useAction();
  const navigate = useNavigate();

  const register = () => action.run(async () => {
    const { challengeId, options } = await api.post(`/invite/${token}/options`, { consent });
    await api.post(`/invite/${token}/verify`, { challengeId, response: await startRegistration({ optionsJSON: options }) });
    navigate('/parent', { replace: true });
  });
  const addChild = () => action.run(async () => { await api.post(`/invite/${token}/claim`, { consent }); navigate('/parent', { replace: true }); });

  const agree = <><label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('मैं इस बच्चे का पेरेंट या अभिभावक हूँ, और स्कूल को होमवर्क का रिकॉर्ड रखने की अनुमति देता/देती हूँ।', 'I am this child’s parent or guardian, and I allow the school to keep a homework record.')}</span></label>
    <Link to="/privacy">{t('क्या-क्या रखा जाता है और कौन देखता है?', 'What is kept, and who sees it?')}</Link></>;

  let body;
  if (error) body = <><h1>{t('QR कोड काम नहीं कर रहा', 'This QR code does not work')}</h1><ErrorNote>{errorText(error, t)}</ErrorNote><p>{t('आपने इस फ़ोन पर पहले रजिस्टर किया है? तो नया QR कोड नहीं चाहिए।', 'Did you register on this phone before? Then you do not need a new QR code.')}</p><Link className="btn primary big" to="/parent">{t('easyStudy खोलें', 'Open easyStudy')}</Link></>;
  else if (!data) body = <p role="status">{t('खुल रहा है…', 'Loading…')}</p>;
  else {
    const names = data.children.map((c) => c.name).join(', ');
    body = (
      <>
        <h1>{t('नमस्ते', 'Hello')}, {data.name}</h1>
        {data.children.map((c) => <p key={c.name}><b>{c.name}</b><br />{t('कक्षा', 'Class')} {c.className}, {c.school}</p>)}
        <ErrorNote>{action.error && errorText(action.error, t)}</ErrorNote>
        {data.signedInAs ? (
          <>
            <p>{t(`इस फ़ोन पर ${data.signedInAs} पहले से हैं।`, `${data.signedInAs} already uses this phone.`)}</p>
            {agree}
            <button type="button" className="btn primary big" disabled={!consent || action.busy} onClick={addChild}>{t(`${names} को भी जोड़ें`, `Add ${names} too`)}</button>
          </>
        ) : !browserSupportsWebAuthn() ? (
          <ErrorNote>{t('ये ब्राउज़र फेस/फिंगरप्रिंट नहीं चला सकता। Chrome या Safari में खोलें।', 'This browser cannot use face or fingerprint. Open the link in Chrome or Safari.')}</ErrorNote>
        ) : (
          <>
            <ul className="notes">
              <li>{t('आपका फेस या फिंगरप्रिंट फ़ोन में ही रहता है, स्कूल को नहीं मिलता।', 'Your face or fingerprint stays on your phone. The school never gets it.')}</li>
              <li>{t('फ़ोन का PIN बच्चे को न बताएँ, नहीं तो वो भी साइन कर सकता है।', 'Do not share your phone PIN with your child, or they could sign too.')}</li>
            </ul>
            {agree}
            <button type="button" className="btn primary big" disabled={!consent || action.busy} onClick={register}>{t('फेस / फिंगरप्रिंट रजिस्टर करें', 'Register face or fingerprint')}</button>
          </>
        )}
      </>
    );
  }
  return <div className="cover"><Sky /><header className="cover-top"><b>easyStudy</b><LangButton /></header><main className="cover-main"><div className="label">{body}</div></main></div>;
}
