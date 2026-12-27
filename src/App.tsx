import { AndroidPermissionGuideModal } from './components/AndroidPermissionGuideModal';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { InAppBrowserGuard } from './components/InAppBrowserGuard';
import { Navbar } from './components/Navbar';
import { AppProvider } from './contexts/AppContext';
import { CertificatePage } from './pages/CertificatePage';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MapEditorPage } from './pages/MapEditorPage';
import { MyCertificatesPage } from './pages/MyCertificatesPage';
import { PlayPage } from './pages/PlayPage';
import { StudioListPage } from './pages/StudioListPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <AndroidPermissionGuideModal />
          <InAppBrowserGuard />
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/studio" element={<StudioListPage />} />
            <Route path="/studio/new" element={<MapEditorPage />} />
            <Route path="/studio/edit/:mapId" element={<MapEditorPage />} />
            <Route path="/play/:mapId" element={<PlayPage />} />
            <Route path="/leaderboard/:mapId" element={<LeaderboardPage />} />
            <Route path="/certificates" element={<MyCertificatesPage />} />
            <Route path="/certificate/:runId" element={<CertificatePage />} />
          </Routes>
        </div>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
