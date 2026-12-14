import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LevelUpModal } from './components/LevelUpModal';
import { Navbar } from './components/Navbar';
import { SlangProvider } from './context/SlangContext';
import { ThemeProvider } from './context/ThemeContext';
import { XpProvider } from './context/XpContext';
import { AdminModerationPage } from './pages/AdminModerationPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SlangDetailPage } from './pages/SlangDetailPage';
import { SubmitSlangPage } from './pages/SubmitSlangPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SlangProvider>
          <XpProvider>
            <BrowserRouter>
              <ScrollToTop />
              <div className="min-h-screen flex flex-col bg-[#F8F7EF] text-[#080808] dark:bg-[#101010] dark:text-[#F8F7EF]">
                <Navbar />
                <main className="flex-1">
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/explore" element={<ExplorePage />} />
                    <Route path="/leaderboard" element={<LeaderboardPage />} />
                    <Route path="/slang/:slug" element={<SlangDetailPage />} />
                    <Route path="/submit" element={<SubmitSlangPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/profile/:username" element={<ProfilePage />} />
                    <Route path="/admin" element={<AdminModerationPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </main>
                <Footer />
                <AuthModal />
                <LevelUpModal />
              </div>
            </BrowserRouter>
          </XpProvider>
        </SlangProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
