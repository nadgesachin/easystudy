import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/fredoka';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/mukta/400.css';
import '@fontsource/mukta/600.css';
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
import { SchoolList, SchoolPage } from './pages/Admin.jsx';
import { ClassPage } from './pages/ClassPage.jsx';
import { ChildPage } from './pages/ChildPage.jsx';
import { HomeworkPage } from './pages/HomeworkPage.jsx';
import { PanelDevice } from './pages/PanelDevice.jsx';
import { Slips } from './pages/Slips.jsx';
import { Panel } from './pages/Panel.jsx';
import { ParentHome } from './pages/ParentHome.jsx';
import { Join } from './pages/Join.jsx';
import { Help } from './pages/Help.jsx';
import { Privacy } from './pages/Privacy.jsx';
import { System } from './pages/System.jsx';
import './install.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LangProvider>
      <BrowserRouter>
        <Routes>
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
          <Route path="/homework/:id" element={<HomeworkPage />} />
          <Route path="/panel" element={<PanelDevice />} />
          <Route path="/panel/:id" element={<Panel />} />
          <Route path="/slips/:id" element={<Slips />} />
          <Route path="*" element={<main className="center"><p>This page does not exist.</p><Link className="btn primary" to="/">Go to the start</Link></main>} />
        </Routes>
      </BrowserRouter>
    </LangProvider>
  </StrictMode>,
);
