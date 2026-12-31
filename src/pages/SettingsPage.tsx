import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  Check,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { generateUserBackup, triggerBackupDownload } from '../lib/backup/service';
import { RestoreModal } from '../components/backup/RestoreModal';
import type { ThemeMode } from '../types';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { user, signOut } = useAuth();

  const [workMinutes, setWorkMinutes] = useState<number>(() => {
    try {
      const stored = localStorage.getItem('vlt-work-duration');
      return stored ? parseInt(stored, 10) : 25;
    } catch {
      return 25;
    }
  });

  const [breakMinutes, setBreakMinutes] = useState<number>(() => {
    try {
      const stored = localStorage.getItem('vlt-break-duration');
      return stored ? parseInt(stored, 10) : 5;
    } catch {
      return 5;
    }
  });

  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [backupNotice, setBackupNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState<boolean>(false);

  const handleSaveTimerPreferences = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem('vlt-work-duration', String(workMinutes));
      localStorage.setItem('vlt-break-duration', String(breakMinutes));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportBackup = async () => {
    if (!user) return;
    setIsExporting(true);
    setBackupNotice(null);
    try {
      const backup = await generateUserBackup(user.id);
      triggerBackupDownload(backup);
      setBackupNotice({ type: 'success', text: 'File backup JSON berhasil diunduh.' });
    } catch (err) {
      console.error('[SettingsPage] Gagal membuat backup:', err);
      setBackupNotice({ type: 'error', text: 'Gagal mengekspor data backup.' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleLogout = async () => {
    if (window.confirm('Keluar dari sesi VLT?')) {
      await signOut();
    }
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: React.ElementType }> = [
    { id: 'light', label: 'Terang', icon: Sun },
    { id: 'dark', label: 'Gelap', icon: Moon },
    { id: 'system', label: 'Sistem', icon: Monitor },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Settings</h1>

      {/* Balanced 2-Column Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left Column: Theme + Account */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card style={{ padding: 24 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>Tema Tampilan</h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setTheme(opt.id)}
                    style={{
                      padding: '16px 12px',
                      borderRadius: '14px',
                      border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--primary-subtle)' : 'var(--bg-subtle)',
                      color: isSelected ? 'var(--primary-text)' : 'var(--text-primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          {user && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>Akun</h2>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  >
                    {user.email ? user.email.charAt(0).toUpperCase() : 'V'}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                      {user.email ? user.email.split('@')[0] : 'Velgryn'}
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user.email}
                    </div>
                  </div>
                </div>

                <button type="button" onClick={handleLogout} className="vlt-btn vlt-btn-secondary vlt-btn-sm">
                  <LogOut size={15} aria-hidden="true" />
                  <span>Log Out</span>
                </button>
              </div>
            </Card>
          )}
        </div>

        {/* Right Column: Pomodoro Defaults + Backup/Restore */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card style={{ padding: 24 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>Default Pomodoro</h2>

            <form onSubmit={handleSaveTimerPreferences} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="vlt-pref-work" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                    Fokus (Menit)
                  </label>
                  <input
                    id="vlt-pref-work"
                    type="number"
                    min="5"
                    max="120"
                    className="vlt-input"
                    value={workMinutes}
                    onChange={(e) => setWorkMinutes(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  />
                </div>

                <div>
                  <label htmlFor="vlt-pref-break" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                    Istirahat (Menit)
                  </label>
                  <input
                    id="vlt-pref-break"
                    type="number"
                    min="1"
                    max="60"
                    className="vlt-input"
                    value={breakMinutes}
                    onChange={(e) => setBreakMinutes(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button type="submit" className="vlt-btn vlt-btn-primary vlt-btn-sm">
                  Simpan Durasi
                </button>
                {saveSuccess && (
                  <span style={{ fontSize: '0.8125rem', color: 'var(--accent-emerald-text)', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                    <Check size={14} aria-hidden="true" />
                    Tersimpan
                  </span>
                )}
              </div>
            </form>
          </Card>

          <Card style={{ padding: 24 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 8 }}>Backup & Pemulihan</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
              Unduh seluruh course, jadwal, deadline, dan riwayat fokus dalam format JSON, atau pulihkan dari file cadangan.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="vlt-btn vlt-btn-primary vlt-btn-sm"
                onClick={handleExportBackup}
                disabled={isExporting}
              >
                {isExporting ? <RefreshCw size={14} className="vlt-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                <span>{isExporting ? 'Mengekspor...' : 'Ekspor JSON'}</span>
              </button>

              <button
                type="button"
                className="vlt-btn vlt-btn-secondary vlt-btn-sm"
                onClick={() => {
                  setBackupNotice(null);
                  setIsRestoreModalOpen(true);
                }}
              >
                <Upload size={14} aria-hidden="true" />
                <span>Pulihkan Backup</span>
              </button>
            </div>

            {backupNotice && (
              <div
                role={backupNotice.type === 'error' ? 'alert' : 'status'}
                style={{
                  marginTop: 14,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  background: backupNotice.type === 'success' ? 'var(--accent-emerald-subtle)' : 'var(--accent-rose-subtle)',
                  color: backupNotice.type === 'success' ? 'var(--accent-emerald-text)' : 'var(--accent-rose-text)',
                }}
              >
                {backupNotice.text}
              </div>
            )}
          </Card>
        </div>
      </div>

      {user && (
        <RestoreModal
          isOpen={isRestoreModalOpen}
          onClose={() => setIsRestoreModalOpen(false)}
          userId={user.id}
          onRestored={() => {
            setBackupNotice({ type: 'success', text: 'Data backup berhasil dipulihkan.' });
          }}
        />
      )}
    </div>
  );
};
