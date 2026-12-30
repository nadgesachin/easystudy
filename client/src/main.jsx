import { Component, lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import './css/fonts.css';
import './styles.css';
import './css/fx.css';
import './css/base.css';
import './css/parent.css';
import './css/staff.css';
import './css/panel.css';
import './css/admin.css';
import './css/info.css';
import { LangProvider } from './lang.jsx';
import { Home, StaffHome } from './pages/Home.jsx';
import { Loading } from './ui.jsx';
import { ApiError, getEarly } from './api.js';
import './install.jsx';

// Every page is a file of its own (listed in vite.config.js), so a parent never downloads the teacher's pages.
const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const ParentHome = page(() => import('./pages/ParentHome.jsx'), 'ParentHome');
const Join = page(() => import('./pages/Join.jsx'), 'Join');
const SchoolList = page(() => import('./pages/Admin.jsx'), 'SchoolList');
const SchoolPage = page(() => import('./pages/Admin.jsx'), 'SchoolPage');
const System = page(() => import('./pages/System.jsx'), 'System');
const ClassPage = page(() => import('./pages/ClassPage.jsx'), 'ClassPage');
const ChildPage = page(() => import('./pages/ChildPage.jsx'), 'ChildPage');
const ClassReport = page(() => import('./pages/ClassReport.jsx'), 'ClassReport');
const HomeworkPage = page(() => import('./pages/HomeworkPage.jsx'), 'HomeworkPage');
const PanelDevice = page(() => import('./pages/PanelDevice.jsx'), 'PanelDevice');
const Panel = page(() => import('./pages/Panel.jsx'), 'Panel');
const Slips = page(() => import('./pages/Slips.jsx'), 'Slips');
const Help = page(() => import('./pages/Help.jsx'), 'Help');
const Privacy = page(() => import('./pages/Privacy.jsx'), 'Privacy');

// See .light-phone in css/fx.css.
if (navigator.deviceMemory <= 2 || navigator.connection?.saveData) document.documentElement.classList.add('light-phone');

// Ask for the first page's data while its code is still coming. Later pages ask by themselves.
const { pathname } = window.location;
const [, classId] = pathname.match(/^\/class\/([0-9a-f]{24})$/) ?? [];
if (pathname === '/parent') getEarly('/parent/home');
if (classId) ['', '/homework', '/check'].forEach((part) => getEarly(`/classes/${classId}${part}`));

// A page file of an older version may be gone after an update. Opening the page again brings the new version, once.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('reopened')) < 60000) return;
    sessionStorage.setItem('reopened', Date.now());
  } catch { return; }
  event.preventDefault();
  window.location.reload();
});

/** The page file did not come, usually because the connection broke. Without this the screen would stay empty. */
class Lost extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  render() {
    return this.state.error ? <Loading error={new ApiError(0, { code: 'page_lost', message: 'This page could not open. Please try again.' })} /> : this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LangProvider>
      <BrowserRouter>
        <Lost><Suspense fallback={<Loading />}><Routes>
          <Route path="/" element={<Home />} />
          <Route path="/parent" element={<ParentHome />} />
          <Route path="/join/:token" element={<Join />} />
          <Route path="/staff" element={<StaffHome />} />
          <Route path="/admin" element={<StaffHome admin />} />
          <Route path="/schools" element={<SchoolList />} />
          <Route path="/schools/:id" element={<SchoolPage />} />
          <Route path="/system" element={<System />} />
          <Route path="/help" element={<Help />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/class/:id" element={<ClassPage />} />
          <Route path="/class/:id/child/:studentId" element={<ChildPage />} />
          <Route path="/class/:id/report" element={<ClassReport />} />
          <Route path="/homework/:id" element={<HomeworkPage />} />
          <Route path="/panel" element={<PanelDevice />} />
          <Route path="/panel/:id" element={<Panel />} />
          <Route path="/slips/:id" element={<Slips />} />
          <Route path="*" element={<main className="center"><p>This page does not exist.</p><Link className="btn primary" to="/">Go to the start</Link></main>} />
        </Routes></Suspense></Lost>
      </BrowserRouter>
    </LangProvider>
  </StrictMode>,
);
