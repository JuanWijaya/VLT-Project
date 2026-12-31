import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  Timer,
  BarChart3,
  Settings,
  Layers,
  LogOut,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { NavPage } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
}

export const navigationItems: Array<{
  id: NavPage;
  label: string;
  mobileLabel: string;
  icon: React.ElementType;
}> = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { id: 'learning', label: 'My Learning', mobileLabel: 'Learning', icon: BookOpen },
  { id: 'calendar', label: 'Calendar', mobileLabel: 'Calendar', icon: CalendarDays },
  { id: 'focus', label: 'Focus Room', mobileLabel: 'Focus', icon: Timer },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentPage, onNavigate }) => {
  const { user, signOut } = useAuth();
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [collapsedOnDesktop, setCollapsedOnDesktop] = useState<boolean>(false);
  const [expandedOnTablet, setExpandedOnTablet] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const isExpanded = isDesktop ? !collapsedOnDesktop : expandedOnTablet;

  const toggleSidebar = () => {
    if (isDesktop) {
      setCollapsedOnDesktop((prev) => !prev);
    } else {
      setExpandedOnTablet((prev) => !prev);
    }
  };

  const handleLogout = async () => {
    if (window.confirm('Keluar dari sesi VLT?')) {
      await signOut();
    }
  };

  const sidebarClasses = [
    'vlt-sidebar',
    isDesktop && collapsedOnDesktop ? 'is-collapsed' : '',
    !isDesktop && expandedOnTablet ? 'is-expanded' : '',
    !isExpanded ? 'is-icon-only' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside className={sidebarClasses} aria-label="Navigasi Utama">
      <div className="sidebar-header">
        <div className="brand-wrapper">
          <div className="brand-icon-slot">
            <div className="brand-mark" aria-hidden="true">
              <Layers size={19} />
            </div>
          </div>
          <span className="brand-title">VLT</span>
        </div>

        <button
          type="button"
          onClick={toggleSidebar}
          className="sidebar-collapse-btn"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Perkecil sidebar' : 'Perluas sidebar'}
          title={isExpanded ? 'Perkecil sidebar' : 'Perluas sidebar'}
        >
          {isExpanded ? <PanelLeftClose size={17} aria-hidden="true" /> : <PanelLeftOpen size={17} aria-hidden="true" />}
        </button>
      </div>

      <nav className="sidebar-nav-container">
        {navigationItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              aria-label={!isExpanded ? item.label : undefined}
              title={!isExpanded ? item.label : undefined}
            >
              <span className="sidebar-nav-icon-slot">
                <span className={isActive ? 'sidebar-nav-icon-pill' : undefined}>
                  <Icon size={18} aria-hidden="true" />
                </span>
              </span>
              <span className="sidebar-nav-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {user && (
        <div className="sidebar-footer">
          <div className="sidebar-velda-wrap">
            <button
              type="button"
              onClick={() => onNavigate('velda')}
              className={`sidebar-velda-btn ${currentPage === 'velda' ? 'active' : ''}`}
              aria-current={currentPage === 'velda' ? 'page' : undefined}
              aria-label="Velda AI"
              title="Velda AI"
            >
              <MessageSquareText size={18} aria-hidden="true" />
              <span className="sidebar-velda-label">Velda AI</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="sidebar-logout-btn"
            aria-label="Keluar dari akun"
            title="Log Out"
          >
            <span className="sidebar-nav-icon-slot">
              <LogOut size={18} aria-hidden="true" />
            </span>
            <span className="sidebar-logout-label">Log Out</span>
          </button>
        </div>
      )}
    </aside>
  );
};
