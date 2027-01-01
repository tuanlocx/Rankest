import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { BottomTabBar } from '@/components/BottomTabBar';
import { Header } from '@/components/Header';
import { SearchOverlay } from '@/components/SearchOverlay';
import { SiteFooter } from '@/components/SiteFooter';
import { HomePage, LeaderboardPage, NotFoundPage, SubmitPage, VotePage } from '@/pages';
import { CharacterSheetProvider } from '@/state/CharacterSheetContext';
import { RefreshProvider } from '@/state/RefreshContext';
import { ToastProvider } from '@/state/ToastContext';

function AppShell() {
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);

  // Điều hướng sang trang khác thì cuộn về đầu trang (đổi query trong cùng trang thì giữ nguyên).
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <Header onOpenSearch={() => setSearchOpen(true)} />

      <div
        className="flex flex-1 flex-col"
        style={{ paddingTop: 'calc(var(--header-h) + env(safe-area-inset-top, 0px))' }}
      >
        <main
          key={location.pathname}
          className="page-enter flex-1 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] md:pb-0"
        >
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
            <Route path="/bang-xep-hang" element={<LeaderboardPage />} />
            <Route path="/binh-chon" element={<VotePage />} />
            <Route path="/de-cu" element={<SubmitPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>

        <div className="pb-[calc(var(--tabbar-h)+var(--focus-bar-h,0px)+env(safe-area-inset-bottom,0px))] md:pb-0">
          <SiteFooter />
        </div>
      </div>

      <BottomTabBar />
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <RefreshProvider>
          <CharacterSheetProvider>
            <AppShell />
          </CharacterSheetProvider>
        </RefreshProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
