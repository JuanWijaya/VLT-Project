import React, { useState, useEffect, useRef } from 'react';
import { Sun, Moon, Layers, Search, BookOpen, CalendarDays, Target, MessageSquareText } from 'lucide-react';
import type { NavPage } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useFocus } from '../../context/FocusContext';
import { fetchUserCourses } from '../../lib/roadmap/service';
import { fetchSchedules, fetchDeadlines } from '../../lib/calendar/service';
import { navigationItems } from './Sidebar';

interface HeaderProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  onOpenCourse: (courseId: string) => void;
}

interface SearchEntry {
  id: string;
  type: 'course' | 'schedule' | 'deadline';
  title: string;
  subtitle: string;
}

export const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate, onOpenCourse }) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const { activeSession, liveActualSeconds, isRunning } = useFocus();

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchItems, setSearchItems] = useState<SearchEntry[]>([]);
  const [loadedSearch, setLoadedSearch] = useState(false);
  const searchRef = useRef<HTMLDivElement | null>(null);

  const currentItem = navigationItems.find((item) => item.id === currentPage);
  const mobileTitle = currentPage === 'velda' ? 'Velda AI' : currentItem?.label || 'VLT';
  const displayName = user?.email ? user.email.split('@')[0] : 'Velgryn';
  const userInitial = displayName.charAt(0).toUpperCase();

  const remainingSeconds = activeSession
    ? Math.max(0, activeSession.targetDurationSeconds - liveActualSeconds)
    : 0;
  const remMinutes = Math.floor(remainingSeconds / 60);
  const remSecs = remainingSeconds % 60;
  const timerFormatted = `${String(remMinutes).padStart(2, '0')}:${String(remSecs).padStart(2, '0')}`;

  // Load searchable data lazily on first focus
  const loadSearchIndex = async () => {
    if (!user || loadedSearch) return;
    setLoadedSearch(true);
    try {
      const [courses, schedules, deadlines] = await Promise.all([
        fetchUserCourses(user.id),
        fetchSchedules(user.id),
        fetchDeadlines(user.id),
      ]);

      const entries: SearchEntry[] = [
        ...courses.map((c) => ({
          id: c.id,
          type: 'course' as const,
          title: c.title,
          subtitle: `${c.completedLessons}/${c.totalLessons} lesson (${c.progressPercentage}%)`,
        })),
        ...schedules
          .filter((s) => s.status !== 'cancelled')
          .slice(0, 20)
          .map((s) => ({
            id: s.id,
            type: 'schedule' as const,
            title: s.title,
            subtitle: 'Jadwal Calendar',
          })),
        ...deadlines
          .filter((d) => d.status === 'pending')
          .slice(0, 20)
          .map((d) => ({
            id: d.id,
            type: 'deadline' as const,
            title: d.title,
            subtitle: 'Deadline',
          })),
      ];
      setSearchItems(entries);
    } catch {
      setLoadedSearch(false);
    }
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const trimmedQuery = query.trim().toLowerCase();
  const filteredResults = trimmedQuery
    ? searchItems.filter((item) => item.title.toLowerCase().includes(trimmedQuery)).slice(0, 6)
    : [];

  const handleSelectResult = (item: SearchEntry) => {
    setQuery('');
    setSearchOpen(false);
    if (item.type === 'course') {
      onOpenCourse(item.id);
    } else {
      onNavigate('calendar');
    }
  };

  return (
    <header className="vlt-header">
      <div className="header-left">
        {/* Mobile Brand */}
        <div className="header-mobile-brand">
          <div className="header-mobile-mark" aria-hidden="true">
            <Layers size={17} />
          </div>
          <span className="header-mobile-title">{mobileTitle}</span>
        </div>

        {/* Clean Global Search Bar */}
        <div className="header-search-wrap" ref={searchRef}>
          <label htmlFor="vlt-global-search" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>
            Cari course atau agenda
          </label>
          <input
            id="vlt-global-search"
            type="search"
            className="header-search-input"
            placeholder="Cari course, jadwal, atau deadline..."
            value={query}
            onFocus={() => {
              setSearchOpen(true);
              loadSearchIndex();
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
          />
          <span className="header-search-icon" aria-hidden="true">
            <Search size={16} />
          </span>

          {searchOpen && trimmedQuery.length > 0 && (
            <div className="header-search-dropdown" role="listbox" aria-label="Hasil pencarian">
              {filteredResults.length === 0 ? (
                <div style={{ padding: '14px 16px', fontSize: '0.8125rem', color: 'var(--text-tertiary)' }}>
                  Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
                </div>
              ) : (
                filteredResults.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="header-search-result"
                    onClick={() => handleSelectResult(item)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span style={{ color: item.type === 'deadline' ? 'var(--accent-rose)' : 'var(--primary)', flexShrink: 0, display: 'inline-flex' }}>
                        {item.type === 'course' && <BookOpen size={15} aria-hidden="true" />}
                        {item.type === 'schedule' && <CalendarDays size={15} aria-hidden="true" />}
                        {item.type === 'deadline' && <Target size={15} aria-hidden="true" />}
                      </span>
                      <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.title}
                      </span>
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', flexShrink: 0 }}>
                      {item.subtitle}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="header-right">
        {/* Live Focus Session Chip (only shown when a real session is active) */}
        {activeSession && (
          <button
            type="button"
            onClick={() => onNavigate('focus')}
            className={`header-focus-chip ${!isRunning ? 'is-paused' : ''}`}
            title="Buka Focus Room"
            aria-label={`Sesi fokus aktif ${timerFormatted}`}
          >
            <span className="header-focus-dot" aria-hidden="true" />
            <span>{timerFormatted}</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>
              {activeSession.status === 'paused' ? 'Dijeda' : activeSession.mode === 'work' ? 'Fokus' : 'Break'}
            </span>
          </button>
        )}

        {/* Mobile shortcut to Velda AI (hidden on >= 768px where sidebar is visible) */}
        <button
          type="button"
          onClick={() => onNavigate('velda')}
          className={`header-velda-mobile-btn ${currentPage === 'velda' ? 'active' : ''}`}
          aria-label="Buka Velda AI"
          aria-current={currentPage === 'velda' ? 'page' : undefined}
          title="Velda AI"
        >
          <MessageSquareText size={17} aria-hidden="true" />
          <span>Velda</span>
        </button>

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="theme-toggle-btn"
          aria-label={`Ganti ke tema ${resolvedTheme === 'dark' ? 'terang' : 'gelap'}`}
          title={resolvedTheme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}
        >
          {resolvedTheme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>

        {/* Clean User Profile Chip */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="header-profile-btn"
          title={user?.email || displayName}
          aria-label="Buka pengaturan akun"
        >
          <span className="user-avatar" aria-hidden="true">
            {userInitial}
          </span>
          <span className="header-profile-name">{displayName}</span>
        </button>
      </div>
    </header>
  );
};
