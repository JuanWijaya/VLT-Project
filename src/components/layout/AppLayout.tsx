import React from 'react';
import type { NavPage } from '../../types';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import './layout.css';

interface AppLayoutProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  onOpenCourse: (courseId: string) => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  currentPage,
  onNavigate,
  onOpenCourse,
  children,
}) => {
  return (
    <div className="app-container">
      <Sidebar currentPage={currentPage} onNavigate={onNavigate} />

      <div className="main-content-area">
        <Header
          currentPage={currentPage}
          onNavigate={onNavigate}
          onOpenCourse={onOpenCourse}
        />

        <main className="page-wrapper" key={currentPage}>
          {children}
        </main>

        <MobileNav currentPage={currentPage} onNavigate={onNavigate} />
      </div>
    </div>
  );
};
