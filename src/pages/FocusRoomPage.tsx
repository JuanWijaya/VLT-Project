import React, { useState, useEffect } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Coffee,
  Flame,
  ShieldAlert,
  Clock,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Bell,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useFocus } from '../context/FocusContext';
import {
  fetchCoursesWithLessons,
  type CourseOption,
  formatTimeLocal,
} from '../lib/calendar/service';
import type { FocusMode } from '../types/focus';

interface FocusRoomPageProps {
  initialCourseId?: string | null;
  onConsumeInitialCourse?: () => void;
}

function getStoredDuration(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 180) return parsed;
  } catch {
    // Ignore
  }
  return fallback;
}

export const FocusRoomPage: React.FC<FocusRoomPageProps> = ({
  initialCourseId = null,
  onConsumeInitialCourse,
}) => {
  const { user } = useAuth();
  const {
    activeSession,
    liveActualSeconds,
    loadingActive,
    recentSessions,
    notificationPermission,
    requestNotificationPermission,
    startSession,
    pauseSession,
    resumeSession,
    stopEarlySession,
    cancelSession,
    refreshActiveSession,
    refreshRecentSessions,
  } = useFocus();

  const defaultWorkMins = getStoredDuration('vlt-work-duration', 25);
  const defaultBreakMins = getStoredDuration('vlt-break-duration', 5);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  const [selectedMode, setSelectedMode] = useState<FocusMode>('work');
  const [targetMinutes, setTargetMinutes] = useState<number>(defaultWorkMins);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(String(defaultWorkMins));
  const [isCustomDuration, setIsCustomDuration] = useState<boolean>(false);
  const [sessionTitle, setSessionTitle] = useState<string>('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(initialCourseId || '');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [courseOptions, setCourseOptions] = useState<CourseOption[]>([]);

  const [confirmStopOpen, setConfirmStopOpen] = useState<boolean>(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState<boolean>(false);
  const [showAllHistory, setShowAllHistory] = useState<boolean>(false);

  const INITIAL_VISIBLE_SESSIONS = 5;

  useEffect(() => {
    if (!user) return;
    fetchCoursesWithLessons(user.id)
      .then(setCourseOptions)
      .catch((err) => console.warn('[FocusRoom] Gagal memuat course:', err));
  }, [user]);

  useEffect(() => {
    if (!initialCourseId) return;
    setSelectedCourseId(initialCourseId);
    setSelectedLessonId('');
    onConsumeInitialCourse?.();
  }, [initialCourseId, onConsumeInitialCourse]);

  useEffect(() => {
    if (!confirmStopOpen && !confirmCancelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionLoading) {
        setConfirmStopOpen(false);
        setConfirmCancelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmStopOpen, confirmCancelOpen, actionLoading]);

  const handleStartSession = async () => {
    if (!user) return;
    setActionLoading(true);
    setErrorMessage(null);

    const targetSec = isCustomDuration
      ? Math.max(60, (parseInt(customMinutesInput, 10) || defaultWorkMins) * 60)
      : targetMinutes * 60;

    try {
      await startSession({
        mode: selectedMode,
        targetDurationSeconds: targetSec,
        courseId: selectedCourseId || null,
        lessonId: selectedLessonId || null,
        title: sessionTitle.trim() || undefined,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memulai sesi fokus.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePause = async () => {
    setActionLoading(true);
    try {
      await pauseSession();
    } catch {
      setErrorMessage('Gagal menjeda sesi fokus.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResume = async () => {
    setActionLoading(true);
    try {
      await resumeSession();
    } catch {
      setErrorMessage('Gagal melanjutkan sesi fokus.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStopEarlyConfirm = async () => {
    setActionLoading(true);
    setConfirmStopOpen(false);
    try {
      await stopEarlySession();
    } catch {
      setErrorMessage('Gagal menyelesaikan sesi fokus.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelSessionConfirm = async () => {
    setActionLoading(true);
    setConfirmCancelOpen(false);
    try {
      await cancelSession();
    } catch {
      setErrorMessage('Gagal membatalkan sesi fokus.');
    } finally {
      setActionLoading(false);
    }
  };

  const remainingSeconds = activeSession
    ? Math.max(0, activeSession.targetDurationSeconds - liveActualSeconds)
    : (isCustomDuration ? (parseInt(customMinutesInput, 10) || defaultWorkMins) : targetMinutes) * 60;

  const displayMinutes = Math.floor(remainingSeconds / 60);
  const displaySeconds = remainingSeconds % 60;
  const formatTime = (m: number, s: number) =>
    `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

  const currentTargetSeconds = activeSession ? activeSession.targetDurationSeconds : targetMinutes * 60;
  const progressPercent = Math.min(100, (liveActualSeconds / Math.max(1, currentTargetSeconds)) * 100);

  const isSessionLocked = Boolean(activeSession);
  const displayedTitle = activeSession ? (activeSession.title || '') : sessionTitle;
  const displayedCourseId = activeSession ? (activeSession.courseId || '') : selectedCourseId;
  const displayedLessonId = activeSession ? (activeSession.lessonId || '') : selectedLessonId;
  const displayedCourse = courseOptions.find((c) => c.id === displayedCourseId);

  const visibleSessions = showAllHistory
    ? recentSessions
    : recentSessions.slice(0, INITIAL_VISIBLE_SESSIONS);
  const hiddenSessionsCount = Math.max(0, recentSessions.length - INITIAL_VISIBLE_SESSIONS);

  const presets: Array<{ label: string; mode: FocusMode; mins: number; isCustom?: boolean }> = [
    { label: `Fokus ${defaultWorkMins}m`, mode: 'work', mins: defaultWorkMins },
    { label: 'Deep 50m', mode: 'work', mins: 50 },
    { label: `Break ${defaultBreakMins}m`, mode: 'break', mins: defaultBreakMins },
    { label: 'Break 15m', mode: 'long_break', mins: 15 },
    { label: 'Kustom', mode: 'work', mins: defaultWorkMins, isCustom: true },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Clean Page Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Focus Room</h1>
          {activeSession && (
            <Badge variant={activeSession.status === 'paused' ? 'amber' : activeSession.mode === 'work' ? 'primary' : 'emerald'}>
              {activeSession.status === 'paused'
                ? 'Dijeda'
                : activeSession.mode === 'work'
                  ? 'Berjalan'
                  : 'Istirahat'}
            </Badge>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={() => requestNotificationPermission()}
              className="vlt-btn vlt-btn-secondary vlt-btn-sm"
            >
              <Bell size={14} aria-hidden="true" />
              <span>Aktifkan Notifikasi</span>
            </button>
          )}
          <button
            type="button"
            className="vlt-btn-icon"
            onClick={() => {
              refreshActiveSession();
              refreshRecentSessions();
            }}
            aria-label="Sinkronkan sesi fokus"
            title="Sinkronkan"
          >
            <RefreshCw size={16} className={loadingActive ? 'vlt-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          style={{
            background: 'var(--accent-rose-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            color: 'var(--accent-rose-text)',
            fontSize: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{errorMessage}</span>
          </span>
          <button type="button" onClick={() => setErrorMessage(null)} aria-label="Tutup pesan kesalahan">
            ✕
          </button>
        </div>
      )}

      {activeSession && activeSession.status === 'paused' && (
        <div
          style={{
            background: 'var(--accent-amber-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '14px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} style={{ color: 'var(--accent-amber-text)' }} aria-hidden="true" />
            <span style={{ fontSize: '0.84rem', color: 'var(--accent-amber-text)' }}>
              Sesi dijeda ({Math.floor(liveActualSeconds / 60)}m {liveActualSeconds % 60}d tercatat dari {Math.floor(activeSession.targetDurationSeconds / 60)}m).
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="vlt-btn vlt-btn-primary vlt-btn-sm" onClick={handleResume} disabled={actionLoading}>
              Lanjutkan
            </button>
            <button type="button" className="vlt-btn vlt-btn-secondary vlt-btn-sm" onClick={() => setConfirmStopOpen(true)} disabled={actionLoading}>
              Selesaikan
            </button>
          </div>
        </div>
      )}

      {/* Balanced 2-Column Layout: Timer + Course Linking (Left) | Recent History (Right) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left Column: Timer + Linking */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card style={{ padding: 28, position: 'relative', overflow: 'hidden' }}>
            {/* Top Progress Strip */}
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'var(--bg-subtle)' }}>
              <div
                style={{
                  height: '100%',
                  width: `${progressPercent}%`,
                  background: (activeSession?.mode || selectedMode) === 'work' ? 'var(--primary)' : 'var(--accent-emerald)',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>

            {!activeSession ? (
              <div
                role="tablist"
                aria-label="Preset durasi Pomodoro"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 6,
                  background: 'var(--bg-subtle)',
                  padding: 4,
                  borderRadius: 'var(--radius-md)',
                  marginBottom: 24,
                }}
              >
                {presets.map((p) => {
                  const isActive = p.isCustom
                    ? isCustomDuration
                    : !isCustomDuration && selectedMode === p.mode && targetMinutes === p.mins;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        if (p.isCustom) {
                          setIsCustomDuration(true);
                          setSelectedMode('work');
                        } else {
                          setIsCustomDuration(false);
                          setSelectedMode(p.mode);
                          setTargetMinutes(p.mins);
                        }
                      }}
                      style={{
                        flex: '1 1 auto',
                        minHeight: 36,
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: isActive ? 'var(--bg-surface)' : 'transparent',
                        color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                        fontSize: '0.8125rem',
                        fontWeight: isActive ? 700 : 500,
                        boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                  {activeSession.title || activeSession.lessonTitle || 'Sesi Fokus'}
                </h2>
                {activeSession.courseTitle && (
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                    {activeSession.courseTitle}
                    {activeSession.lessonTitle ? ` · ${activeSession.lessonTitle}` : ''}
                  </p>
                )}
              </div>
            )}

            {/* Timer Clock */}
            <div
              className="tabular-nums"
              style={{
                textAlign: 'center',
                fontSize: 'clamp(3.75rem, 11vw, 5.75rem)',
                fontWeight: 800,
                color: activeSession?.status === 'paused' ? 'var(--text-tertiary)' : 'var(--text-primary)',
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                marginBottom: 24,
                userSelect: 'none',
              }}
            >
              {formatTime(displayMinutes, displaySeconds)}
            </div>

            {/* Timer Controls */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {!activeSession ? (
                <button
                  type="button"
                  onClick={handleStartSession}
                  disabled={actionLoading}
                  className="vlt-btn vlt-btn-primary"
                  style={{ minWidth: 180, minHeight: 44 }}
                >
                  <Play size={17} aria-hidden="true" />
                  <span>{actionLoading ? 'Menyiapkan...' : 'Mulai Sesi'}</span>
                </button>
              ) : (
                <>
                  {activeSession.status === 'running' ? (
                    <button
                      type="button"
                      onClick={handlePause}
                      disabled={actionLoading}
                      className="vlt-btn vlt-btn-secondary"
                      style={{ minHeight: 44, paddingInline: 24 }}
                    >
                      <Pause size={17} aria-hidden="true" />
                      <span>Jeda</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResume}
                      disabled={actionLoading}
                      className="vlt-btn vlt-btn-primary"
                      style={{ minHeight: 44, paddingInline: 24 }}
                    >
                      <Play size={17} aria-hidden="true" />
                      <span>Lanjutkan</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmStopOpen(true)}
                    disabled={actionLoading}
                    className="vlt-btn vlt-btn-secondary"
                    style={{ minHeight: 44 }}
                  >
                    <Square size={15} aria-hidden="true" />
                    <span>Selesai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    disabled={actionLoading}
                    className="vlt-btn-icon"
                    style={{ minWidth: 44, minHeight: 44, color: 'var(--accent-rose)' }}
                    aria-label="Batalkan sesi"
                    title="Batalkan sesi"
                  >
                    <RotateCcw size={17} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {activeSession && (
              <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                Tercatat: <strong className="tabular-nums">{Math.floor(liveActualSeconds / 60)}m {liveActualSeconds % 60}d</strong>
              </div>
            )}
          </Card>

          {/* Compact Course / Lesson Linking (tetap tampil dan terkunci saat sesi berjalan) */}
          <Card
            style={{
              padding: 20,
              opacity: isSessionLocked ? 0.86 : 1,
              transition: 'opacity var(--transition-fast)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '0.95rem', fontWeight: 700 }}>
                Detail Sesi (Opsional)
              </h2>
              {isSessionLocked && (
                <Badge variant="subtle" icon={<Lock size={12} aria-hidden="true" />}>
                  Terkunci saat sesi aktif
                </Badge>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              {!isSessionLocked && isCustomDuration && (
                <div>
                  <label htmlFor="vlt-focus-custom-mins" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                    Durasi (Menit)
                  </label>
                  <input
                    id="vlt-focus-custom-mins"
                    type="number"
                    min="1"
                    max="180"
                    className="vlt-input"
                    value={customMinutesInput}
                    onChange={(e) => setCustomMinutesInput(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label htmlFor="vlt-focus-topic" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                  Topik
                </label>
                <input
                  id="vlt-focus-topic"
                  type="text"
                  className="vlt-input"
                  placeholder={isSessionLocked ? 'Tanpa topik khusus' : 'Contoh: Latihan SQL Join'}
                  value={displayedTitle}
                  disabled={isSessionLocked}
                  style={isSessionLocked ? { cursor: 'not-allowed', background: 'var(--bg-subtle)' } : undefined}
                  onChange={(e) => setSessionTitle(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="vlt-focus-course" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                  Course
                </label>
                <select
                  id="vlt-focus-course"
                  className="vlt-select"
                  value={displayedCourseId}
                  disabled={isSessionLocked}
                  style={isSessionLocked ? { cursor: 'not-allowed', background: 'var(--bg-subtle)' } : undefined}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setSelectedLessonId('');
                  }}
                >
                  <option value="">Sesi mandiri</option>
                  {displayedCourseId && !displayedCourse && activeSession?.courseTitle && (
                    <option value={displayedCourseId}>{activeSession.courseTitle}</option>
                  )}
                  {courseOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="vlt-focus-lesson" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                  Lesson
                </label>
                <select
                  id="vlt-focus-lesson"
                  className="vlt-select"
                  value={displayedLessonId}
                  disabled={
                    isSessionLocked ||
                    !displayedCourseId ||
                    !displayedCourse ||
                    displayedCourse.lessons.length === 0
                  }
                  style={isSessionLocked ? { cursor: 'not-allowed', background: 'var(--bg-subtle)' } : undefined}
                  onChange={(e) => setSelectedLessonId(e.target.value)}
                >
                  <option value="">Seluruh course</option>
                  {displayedLessonId &&
                    !displayedCourse?.lessons.some((l) => l.id === displayedLessonId) &&
                    activeSession?.lessonTitle && (
                      <option value={displayedLessonId}>{activeSession.lessonTitle}</option>
                    )}
                  {displayedCourse?.lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.orderIndex}. {l.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Recent Sessions */}
        <Card style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Riwayat Terbaru</h2>
            <span className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              {recentSessions.length} sesi
            </span>
          </div>

          {recentSessions.length === 0 ? (
            <EmptyState
              compact
              icon={<Clock size={20} />}
              title="Belum ada riwayat sesi"
              description="Sesi fokus yang selesai akan tercatat otomatis di sini."
            />
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {visibleSessions.map((session, idx) => {
                  const actualMins = Math.floor(session.actualDurationSeconds / 60);
                  const targetMins = Math.floor(session.targetDurationSeconds / 60);
                  const isWork = session.mode === 'work';
                  const isCancelled = session.status === 'cancelled';
                  const isLastVisible = idx === visibleSessions.length - 1;

                  return (
                    <div
                      key={session.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '11px 0',
                        borderBottom: isLastVisible ? 'none' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: '10px',
                            background: isCancelled
                              ? 'var(--accent-rose-subtle)'
                              : isWork
                                ? 'var(--primary-subtle)'
                                : 'var(--accent-emerald-subtle)',
                            color: isCancelled
                              ? 'var(--accent-rose)'
                              : isWork
                                ? 'var(--primary)'
                                : 'var(--accent-emerald)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                          aria-hidden="true"
                        >
                          {isCancelled ? <XCircle size={15} /> : isWork ? <Flame size={15} /> : <Coffee size={15} />}
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.875rem',
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {session.title || session.lessonTitle || (isWork ? 'Sesi Fokus' : 'Istirahat')}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                            {session.courseTitle
                              ? session.courseTitle
                              : isCancelled
                                ? 'Dibatalkan'
                                : isWork
                                  ? 'Mandiri'
                                  : 'Istirahat'}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div className="tabular-nums" style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {actualMins}m <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }}>/ {targetMins}m</span>
                        </div>
                        <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {new Date(session.startTime).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}, {formatTimeLocal(session.startTime)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {hiddenSessionsCount > 0 && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((prev) => !prev)}
                    aria-expanded={showAllHistory}
                    className="vlt-btn vlt-btn-subtle"
                    style={{ width: '100%', minHeight: 42, fontSize: '0.8125rem' }}
                  >
                    {showAllHistory ? (
                      <>
                        <ChevronUp size={15} aria-hidden="true" />
                        <span>Tampilkan lebih ringkas</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown size={15} aria-hidden="true" />
                        <span>Lihat selengkapnya (+{hiddenSessionsCount} sesi)</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Stop Early Modal */}
      {confirmStopOpen && (
        <div
          className="vlt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi selesaikan sesi"
          onClick={(e) => {
            if (e.target === e.currentTarget && !actionLoading) setConfirmStopOpen(false);
          }}
        >
          <div className="vlt-modal-panel" style={{ maxWidth: 420, padding: 22 }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 8 }}>
              Selesaikan sesi sekarang?
            </h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
              Durasi tercatat <strong>{Math.floor(liveActualSeconds / 60)} menit {liveActualSeconds % 60} detik</strong> akan disimpan ke riwayat.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="vlt-btn vlt-btn-secondary vlt-btn-sm" onClick={() => setConfirmStopOpen(false)}>
                Kembali
              </button>
              <button type="button" className="vlt-btn vlt-btn-primary vlt-btn-sm" onClick={handleStopEarlyConfirm} disabled={actionLoading}>
                {actionLoading ? 'Menyimpan...' : 'Simpan Sesi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Session Modal */}
      {confirmCancelOpen && (
        <div
          className="vlt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi batalkan sesi"
          onClick={(e) => {
            if (e.target === e.currentTarget && !actionLoading) setConfirmCancelOpen(false);
          }}
        >
          <div className="vlt-modal-panel" style={{ maxWidth: 420, padding: 22 }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 8, color: 'var(--accent-rose)' }}>
              Batalkan sesi fokus?
            </h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
              Waktu yang berjalan tidak akan dimasukkan ke total fokus.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="vlt-btn vlt-btn-secondary vlt-btn-sm" onClick={() => setConfirmCancelOpen(false)}>
                Lanjutkan Sesi
              </button>
              <button type="button" className="vlt-btn vlt-btn-danger vlt-btn-sm" onClick={handleCancelSessionConfirm} disabled={actionLoading}>
                {actionLoading ? 'Membatalkan...' : 'Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
