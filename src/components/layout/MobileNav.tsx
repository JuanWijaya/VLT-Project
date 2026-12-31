import React from 'react';
import type { NavPage } from '../../types';
import { navigationItems } from './Sidebar';

interface MobileNavProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ currentPage, onNavigate }) => {
  return (
    <nav className="vlt-bottom-nav" aria-label="Navigasi Mobile">
      {navigationItems.map((item) => {
        const Icon = item.icon;
        const isActive = currentPage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`bottom-nav-item ${isActive ? 'active' : ''}`}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{item.mobileLabel}</span>
          </button>
        );
      })}
    </nav>
  );
};
