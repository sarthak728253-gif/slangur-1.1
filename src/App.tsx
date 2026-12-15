import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthModal } from './components/AuthModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LevelUpModal } from './components/LevelUpModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar } from './components/Navbar';
import { QuickSearchModal } from './components/QuickSearchModal';
import { SlangProvider } from './context/SlangContext';
import { ThemeProvider } from './context/ThemeContext';
import { XpProvider } from './context/XpContext';
import { AdminModerationPage } from './pages/AdminModerationPage';
import { CardStudioPage } from './pages/CardStudioPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SlangDetailPage } from './pages/SlangDetailPage';
import { SubmitSlangPage } from './pages/SubmitSlangPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <ScrollToTop />
      <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8F7EF] text-[#080808] dark:bg-[#101010] dark:text-[#F8F7EF] transition-colors duration-200">
        {/* Persistent Desktop Left Sidebar (visible exclusively at >= 1024px) */}
        <DesktopSidebar onOpenSearch={() => setSearchOpen(true)} />

        {/* Main Content Column (bottom padding on < lg clears fixed MobileBottomNav) */}
        <div className="flex-1 min-w-0 flex flex-col pb-[72px] lg:pb-0">
          {/* Compact Mobile & Tablet Top Utility Bar (hidden at >= 1024px) */}
          <Navbar onOpenSearch={() => setSearchOpen(true)} />

          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/slang/:slug" element={<SlangDetailPage />} />
              <Route path="/studio" element={<CardStudioPage />} />
              <Route path="/studio/:slug" element={<CardStudioPage />} />
              <Route path="/submit" element={<SubmitSlangPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/:username" element={<ProfilePage />} />
              <Route path="/admin" element={<AdminModerationPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </main>

          <Footer />
        </div>

        {/* Instagram-Style Fixed Mobile Bottom Navigation (hidden at >= 1024px) */}
        <MobileBottomNav />
      </div>

      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AuthModal />
      <LevelUpModal />
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SlangProvider>
          <XpProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </XpProvider>
        </SlangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
