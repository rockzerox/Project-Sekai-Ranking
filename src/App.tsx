
import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { EventSummary } from './types';
import Sidebar from './components/layout/Sidebar';
import MobileHeader from './components/layout/MobileHeader';
import MobileTabBar from './components/layout/MobileTabBar';
import PageLoading from './components/ui/PageLoading';
import ErrorBoundary from './components/ui/ErrorBoundary';
import ScrollToTop from './components/layout/ScrollToTop';
import { API_BASE_URL } from './config/constants';
import { fetchJsonWithBigInt } from './hooks/useRankings';
import { ConfigProvider, useConfig } from './contexts/ConfigContext';
import { useRoute } from './hooks/useRoute';
import { canShowRoute, HOME } from './utils/route';
import { lazyPage } from './utils/lazyPage';
import LoadingSpinner from './components/ui/LoadingSpinner';
import { readTheme, saveTheme } from './utils/theme';

// 各頁用到才下載
const MobileHomeView = lazyPage(() => import('./components/pages/MobileHomeView'));
const PastEventsView = lazyPage(() => import('./components/pages/PastEventsView'));
const EventComparisonView = lazyPage(() => import('./components/pages/EventComparisonView'));
const RankAnalysisView = lazyPage(() => import('./components/pages/RankAnalysisView'));
const RankTrendView = lazyPage(() => import('./components/pages/RankTrendView'));
const PlayerAnalysisView = lazyPage(() => import('./components/pages/PlayerAnalysisView'));
const WorldLinkView = lazyPage(() => import('./components/pages/WorldLinkView'));
const FinaleStatisticsView = lazyPage(() => import('./components/pages/FinaleStatisticsView'));
const ResourceEstimatorView = lazyPage(() => import('./components/pages/ResourceEstimatorView'));
const PlayerProfileView = lazyPage(() => import('./components/pages/PlayerProfileView'));
const EventDistributionView = lazyPage(() => import('./components/pages/EventDistributionView'));
const MySekaiMiningView = lazyPage(() => import('./components/pages/MySekaiMiningView'));
const EventSongsView = lazyPage(() => import('./components/pages/EventSongsView'));
const HomeView = lazyPage(() => import('./components/pages/HomeView'));
const LiveEventView = lazyPage(() => import('./components/pages/LiveEventView'));
const PastEventDetailView = lazyPage(() => import('./components/pages/PastEventDetailView'));
const MaintenanceView = lazyPage(() => import('./components/pages/MaintenanceView'));

const MainContent: React.FC = () => {
  const { route, pageKey, navigate, openEvent, closeEvent, redirect, annotate } = useRoute();
  const currentView = route.view;
  const { isWorldLink, retryEventList } = useConfig();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [allEvents, setAllEvents] = useState<EventSummary[]>([]);
  // 清單請求是否已回應（成功或失敗）
  const [isEventListAnswered, setIsEventListAnswered] = useState(false);
  const [eventListAttempt, setEventListAttempt] = useState(0);
  const [theme, setTheme] = useState(readTheme);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 換頁時取活動清單（10 分鐘內沿用回應）。清單到手後才判斷網址裡的期數能否顯示；取不到就不判斷
  useEffect(() => {
    let active = true;
    const fetchAllEvents = async () => {
        try {
            const data: EventSummary[] | null = await fetchJsonWithBigInt(`${API_BASE_URL}/event/list`);
            if (!active || !data) return;
            setAllEvents(data);
            if (!canShowRoute(route, data, isWorldLink)) redirect(HOME);
        } catch (e) { console.error("App: Failed to fetch event list", e); }
        finally { if (active) setIsEventListAnswered(true); }
    };
    fetchAllEvents();
    return () => { active = false; };
  }, [route, isWorldLink, redirect, eventListAttempt]);

  const [navClicks, setNavClicks] = useState(0);
  const navigateFromNav = (view: Parameters<typeof navigate>[0]) => {
      setNavClicks(n => n + 1);
      navigate(view);
  };

  // 清單重取；詳情頁等清單時重新掛載，排名也會重送
  const retryEvents = () => {
      setIsEventListAnswered(false);
      retryEventList();
      setEventListAttempt(n => n + 1);
  };

  const selectedEvent = useMemo(() => route.eventId === undefined ? null : {
      id: route.eventId,
      // 清單尚未到手或載入失敗時沒有名稱
      name: allEvents.find(e => e.id === route.eventId)?.name ?? '',
  }, [route.eventId, allEvents]);

  useEffect(() => {
      if (theme === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      saveTheme(theme);
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

  const viewContent = () => {
      switch (currentView) {
          // On mobile, 'home' view renders MobileHomeView (handled in JSX)
      case 'home': return <HomeView setCurrentView={navigate} />;
          case 'live': return <LiveEventView />;
          case 'past':
              if (selectedEvent) {
                  if (!isEventListAnswered) return <LoadingSpinner />;
                  return (
                      <PastEventDetailView 
                          key={selectedEvent.id}
                          event={selectedEvent} 
                          onBack={closeEvent}
                          allEvents={allEvents}
                          onRetry={retryEvents}
                      />
                  );
              }
              return <PastEventsView onSelectEvent={openEvent} />;
          case 'distribution': return <EventDistributionView />;
          case 'comparison': return (
              <EventComparisonView
                  linkedIds={route.compare}
                  onCompareChange={compare => annotate({ view: 'comparison', compare })}
              />
          );
          case 'analysis': return <RankAnalysisView />;
          case 'trend': return <RankTrendView />;
          case 'worldLink': return <WorldLinkView />;
          case 'finaleStats': return <FinaleStatisticsView />;
          case 'unitAnalysis': return <MaintenanceView titleKey="unitAnalysis" />;
          case 'characterAnalysis': return <MaintenanceView titleKey="characterAnalysis" />;
          case 'playerAnalysis': return <PlayerAnalysisView />;
          case 'playerStructure': return <MaintenanceView titleKey="playerStructure" />;
          case 'resourceEstimator': return <ResourceEstimatorView />;
          case 'playerProfile': return <PlayerProfileView />;
          case 'mySekaiMining': return <MySekaiMiningView />;
          case 'eventSongs': return <EventSongsView allEvents={allEvents} isListLoading={!isEventListAnswered} onRetry={retryEvents} />;
          default: return <HomeView setCurrentView={navigate} />;
      }
  };

  return (
    <div className="flex bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-200 font-sans transition-colors duration-300">
        {/* Desktop Sidebar — hidden on mobile */}
        <Sidebar
          currentView={currentView}
          setCurrentView={navigateFromNav}
          isCollapsed={isSidebarCollapsed}
          toggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          theme={theme}
          toggleTheme={toggleTheme}
        />

        <div className="flex-1 transition-all duration-300 w-full flex flex-col">
            {/* Mobile Header — desktop hidden */}
            <MobileHeader
              theme={theme}
              toggleTheme={toggleTheme}
              setCurrentView={navigateFromNav}
            />

            <main className="p-4 md:p-6 w-full custom-scrollbar pb-24 md:pb-6">
                {/* 換頁即重置錯誤畫面 */}
                <ErrorBoundary key={pageKey} retryKey={navClicks}>
                    <Suspense fallback={<PageLoading />}>
                        {/* Mobile home: show live event widget */}
                        {currentView === 'home' && isMobile ? (
                            <MobileHomeView />
                        ) : (
                            viewContent()
                        )}
                    </Suspense>
                </ErrorBoundary>
            </main>
        </div>

        {/* Mobile Tab Bar — desktop hidden */}
        <MobileTabBar
          currentView={currentView}
          setCurrentView={navigateFromNav}
        />

        <ScrollToTop />
    </div>
  );
};

const App: React.FC = () => (
    <ConfigProvider>
        <MainContent />
    </ConfigProvider>
);

export default App;
