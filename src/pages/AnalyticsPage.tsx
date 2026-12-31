import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Clock,
  BookOpen,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import {
  fetchAllAnalyticsRawData,
  computeAnalyticsMetrics,
} from '../lib/analytics/service';
import type { AnalyticsPeriod, AnalyticsSummary } from '../types/analytics';
import type { StudySession } from '../types/focus';
import type { EnrichedCourse, EnrichedLesson } from '../lib/roadmap/types';
import type { NavPage } from '../types';

interface AnalyticsPageProps {
  onNavigate?: (page: NavPage) => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [period, setPeriod] = useState<AnalyticsPeriod>('7d');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [rawData, setRawData] = useState<{
    sessions: StudySession[];
    courses: EnrichedCourse[];
    lessons: EnrichedLesson[];
  }>({ sessions: [], courses: [], lessons: [] });

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAllAnalyticsRawData(user.id);
      setRawData(data);
    } catch (err) {
      console.error('[AnalyticsPage] Gagal memuat data:', err);
      setError('Gagal memuat data analitik. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary: AnalyticsSummary = computeAnalyticsMetrics(
    rawData.sessions,
    rawData.courses,
    rawData.lessons,
    period,
    new Date()
  );

  const maxMinutesInBar = Math.max(
    ...summary.dailyBars.map((b) => b.focusMinutes),
    30
  );

  const totalTimeOfDayMinutes =
    summary.timeOfDay.morningMinutes +
    summary.timeOfDay.afternoonMinutes +
    summary.timeOfDay.eveningMinutes +
    summary.timeOfDay.nightMinutes;

  const timeSlots = [
    { label: 'Pagi (05:00 - 12:00)', minutes: summary.timeOfDay.morningMinutes, icon: Sunrise, opacity: 1 },
    { label: 'Siang (12:00 - 17:00)', minutes: summary.timeOfDay.afternoonMinutes, icon: Sun, opacity: 0.8 },
    { label: 'Malam (17:00 - 24:00)', minutes: summary.timeOfDay.eveningMinutes, icon: Sunset, opacity: 0.62 },
    { label: 'Dini Hari (00:00 - 05:00)', minutes: summary.timeOfDay.nightMinutes, icon: Moon, opacity: 0.42 },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Clean Header & Period Selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Analytics</h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div
            role="tablist"
            aria-label="Rentang waktu analitik"
            style={{
              display: 'inline-flex',
              padding: 4,
              background: 'var(--bg-surface)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              gap: 2,
            }}
          >
            {(
              [
                { id: '7d', label: '7 Hari' },
                { id: '30d', label: '30 Hari' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={period === opt.id}
                onClick={() => setPeriod(opt.id)}
                style={{
                  minHeight: 34,
                  padding: '5px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: period === opt.id ? 'var(--primary)' : 'transparent',
                  color: period === opt.id ? '#FFFFFF' : 'var(--text-secondary)',
                  fontWeight: period === opt.id ? 700 : 500,
                  fontSize: '0.8125rem',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="vlt-btn-icon"
            onClick={loadData}
            aria-label="Muat ulang analitik"
            title="Sinkronkan"
          >
            <RefreshCw size={16} className={loading ? 'vlt-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: 'var(--accent-rose-subtle)',
            color: 'var(--accent-rose-text)',
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.875rem',
          }}
        >
          {error}
        </div>
      )}

      {/* Top Row: Main Focus Chart + Key Consistency Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: 20,
          alignItems: 'stretch',
        }}
      >
        {/* Main Focus Bar Chart */}
        <Card style={{ padding: 24, gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 6 }}>Durasi Fokus Harian</h2>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span className="tabular-nums" style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {summary.formattedTotalFocus}
                </span>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-tertiary)' }}>
                  {summary.validSessionsCount} sesi tercatat
                </span>
              </div>
            </div>
          </div>

          {loading ? (
            <div style={{ height: 210, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="vlt-loading-ring" aria-label="Memuat grafik" />
            </div>
          ) : summary.totalFocusMinutes === 0 ? (
            <EmptyState
              compact
              icon={<BarChart3 size={22} />}
              title="Belum ada catatan fokus pada periode ini"
              description="Selesaikan sesi Pomodoro di Focus Room untuk mulai melihat tren harian."
              action={
                onNavigate
                  ? { label: 'Buka Focus Room', onClick: () => onNavigate('focus') }
                  : undefined
              }
            />
          ) : (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: period === '30d' ? 5 : 14,
                  height: 190,
                  paddingTop: 22,
                  paddingBottom: 6,
                  overflowX: 'auto',
                }}
              >
                {summary.dailyBars.map((bar) => {
                  const heightPercent =
                    maxMinutesInBar > 0 && bar.focusMinutes > 0
                      ? Math.max(10, Math.round((bar.focusMinutes / maxMinutesInBar) * 100))
                      : 0;
                  const hasFocus = bar.focusMinutes > 0;

                  return (
                    <div
                      key={bar.dateKey}
                      style={{
                        flex: 1,
                        minWidth: period === '30d' ? 14 : 34,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        alignItems: 'center',
                        gap: 6,
                      }}
                      title={`${bar.dayLabel}, ${bar.shortDate}: ${bar.focusMinutes} menit (${bar.sessionCount} sesi)`}
                    >
                      {period === '7d' && (
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: 'var(--text-secondary)',
                            minHeight: 15,
                          }}
                        >
                          {hasFocus ? `${bar.focusMinutes}m` : ''}
                        </span>
                      )}

                      <div
                        style={{
                          width: '100%',
                          maxWidth: period === '30d' ? 12 : 28,
                          flex: 1,
                          background: 'var(--bg-subtle)',
                          borderRadius: 8,
                          display: 'flex',
                          alignItems: 'flex-end',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            height: `${heightPercent}%`,
                            borderRadius: 8,
                            background: bar.isToday ? 'var(--primary)' : 'rgba(59, 91, 219, 0.45)',
                            transition: 'height var(--transition-normal)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: period === '30d' ? 5 : 14,
                  paddingTop: 8,
                  overflowX: 'auto',
                }}
              >
                {summary.dailyBars.map((bar, idx) => (
                  <div
                    key={`label-${bar.dateKey}`}
                    style={{
                      flex: 1,
                      minWidth: period === '30d' ? 14 : 34,
                      textAlign: 'center',
                      fontSize: period === '30d' ? '0.68rem' : '0.75rem',
                      color: bar.isToday ? 'var(--primary)' : 'var(--text-tertiary)',
                      fontWeight: bar.isToday ? 700 : 600,
                    }}
                  >
                    {period === '7d'
                      ? bar.dayLabel
                      : idx % 5 === 0 || bar.isToday
                        ? bar.shortDate.split(' ')[0]
                        : ''}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Key Metrics Stack (Unified, Calm, High Contrast) */}
        <Card style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Ringkasan Periode</h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1, justifyContent: 'center' }}>
            <div style={{ padding: '14px 16px', background: 'var(--bg-subtle)', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Hari Aktif</div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                  {summary.activeDaysCount} <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>/ {summary.periodDaysCount} hari</span>
                </div>
              </div>
              <span className="tabular-nums" style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--primary)' }}>
                {summary.consistencyRatePercent}%
              </span>
            </div>

            <div style={{ padding: '14px 16px', background: 'var(--bg-subtle)', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Lesson Selesai</div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                  {summary.totalCompletedLessons} <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>/ {summary.totalLessons}</span>
                </div>
              </div>
              <span className="tabular-nums" style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--accent-emerald)' }}>
                {summary.overallCourseProgressPercent}%
              </span>
            </div>

            <div style={{ padding: '14px 16px', background: 'var(--bg-subtle)', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rata-rata Hari Aktif</div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                  {summary.averageDailyMinutes} <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>menit/hari</span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom Row: Time of Day + Course Progress */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Time of Day */}
        <Card style={{ padding: 24 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 18 }}>Jam Fokus Efektif</h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {timeSlots.map((slot) => {
              const Icon = slot.icon;
              const pct = totalTimeOfDayMinutes > 0 ? (slot.minutes / totalTimeOfDayMinutes) * 100 : 0;
              return (
                <div key={slot.label}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: 7 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, color: 'var(--text-primary)' }}>
                      <Icon size={15} style={{ color: 'var(--primary)' }} aria-hidden="true" />
                      {slot.label}
                    </span>
                    <span className="tabular-nums" style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {slot.minutes}m
                    </span>
                  </div>
                  <div style={{ height: 7, borderRadius: 'var(--radius-full)', background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: 'var(--primary)',
                        opacity: slot.opacity,
                        borderRadius: 'var(--radius-full)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Course Progress & Focus Time (Flat rows, no nested cards) */}
        <Card style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Progres per Course</h2>
            <span className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              {summary.courses.length} course
            </span>
          </div>

          {summary.courses.length === 0 ? (
            <EmptyState
              compact
              icon={<BookOpen size={20} />}
              title="Belum ada course"
              description="Tambahkan roadmap di My Learning untuk melihat progres per course."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {summary.courses.map((c) => (
                <div
                  key={c.courseId}
                  style={{
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                      {c.courseTitle}
                    </span>
                    <span className="tabular-nums" style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)', flexShrink: 0 }}>
                      {c.progressPercent}%
                    </span>
                  </div>

                  <div style={{ height: 6, borderRadius: 'var(--radius-full)', background: 'var(--bg-subtle)', overflow: 'hidden', marginBottom: 6 }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${c.progressPercent}%`,
                        background: c.progressPercent >= 100 ? 'var(--accent-emerald)' : 'var(--primary)',
                        borderRadius: 'var(--radius-full)',
                      }}
                    />
                  </div>

                  <div className="tabular-nums" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    <span>{c.completedLessons}/{c.totalLessons} lesson</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} aria-hidden="true" />
                      {c.focusMinutes}m fokus
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
