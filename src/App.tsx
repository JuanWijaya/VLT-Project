import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FocusProvider } from './context/FocusContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './components/auth/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MyLearningPage } from './pages/MyLearningPage';
import { CalendarPage } from './pages/CalendarPage';
import { FocusRoomPage } from './pages/FocusRoomPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { VeldaPage } from './pages/VeldaPage';
import { Layers } from 'lucide-react';
import type { NavPage } from './types';

export const MainAppContent: React.FC = () => {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState<NavPage>('dashboard');
  const [pendingCourseId, setPendingCourseId] = useState<string | null>(null);
  const [pendingFocusCourseId, setPendingFocusCourseId] = useState<string | null>(null);

  const handleNavigate = (page: NavPage) => {
    if (page !== 'learning') setPendingCourseId(null);
    if (page !== 'focus') setPendingFocusCourseId(null);
    setCurrentPage(page);
  };

  const handleOpenCourse = (courseId: string) => {
    setPendingCourseId(courseId);
    setCurrentPage('learning');
  };

  const handleStartFocusForCourse = (courseId: string) => {
    setPendingFocusCourseId(courseId);
    setCurrentPage('focus');
  };

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-base)',
        gap: 14,
      }}>
        <div style={{
          width: 46,
          height: 46,
          borderRadius: '14px',
          background: 'var(--primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FFFFFF',
        }} aria-hidden="true">
          <Layers size={24} />
        </div>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
          Memuat sesi VLT...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onOpenCourse={handleOpenCourse}
            onStartFocusForCourse={handleStartFocusForCourse}
          />
        );
      case 'learning':
        return (
          <MyLearningPage
            initialCourseId={pendingCourseId}
            onConsumeInitialCourse={() => setPendingCourseId(null)}
          />
        );
      case 'calendar':
        return <CalendarPage />;
      case 'focus':
        return (
          <FocusRoomPage
            initialCourseId={pendingFocusCourseId}
            onConsumeInitialCourse={() => setPendingFocusCourseId(null)}
          />
        );
      case 'analytics':
        return <AnalyticsPage onNavigate={handleNavigate} />;
      case 'settings':
        return <SettingsPage />;
      case 'velda':
        return (
          <VeldaPage
            onNavigate={handleNavigate}
            onOpenCourse={handleOpenCourse}
          />
        );
      default:
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onOpenCourse={handleOpenCourse}
            onStartFocusForCourse={handleStartFocusForCourse}
          />
        );
    }
  };

  return (
    <AppLayout
      currentPage={currentPage}
      onNavigate={handleNavigate}
      onOpenCourse={handleOpenCourse}
    >
      {renderCurrentPage()}
    </AppLayout>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <FocusProvider>
          <MainAppContent />
        </FocusProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
