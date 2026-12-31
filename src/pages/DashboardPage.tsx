import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Calendar,
  BookOpen,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Play,
  Clock,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchUserCourses } from '../lib/roadmap/service';
import {
  fetchSchedules,
  fetchDeadlines,
  formatTimeLocal,
  formatDateToLocalKey,
} from '../lib/calendar/service';
import {
  calculateDaysRemaining,
  getStoredCourseOrder,
  saveStoredCourseOrder,
  clearStoredCourseOrder,
  sortCoursesWithManualOrder,
} from '../lib/priorities/service';
import type { EnrichedCourse } from '../lib/roadmap/types';
import type { ScheduleItem, DeadlineItem } from '../types/calendar';
import type { NavPage } from '../types';
import './dashboard.css';

interface DashboardPageProps {
  onNavigate: (page: NavPage) => void;
  onOpenCourse: (courseId: string) => void;
  onStartFocusForCourse: (courseId: string) => void;
}

interface CoursePriorityRow {
  course: EnrichedCourse;
  hasScheduleToday: boolean;
  closestDeadlineDays: number | null;
  inProgressLessons: number;
  urgencyText: string | null;
  isUrgent: boolean;
  rankScore: number;
}

interface DailyFocusBar {
  dateKey: string;
  label: string;
  minutes: number;
  isToday: boolean;
}

function formatDurationCompact(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0m';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}j`;
  return `${hours}j ${mins}m`;
}

function formatRelativeDeadline(dueDateIso: string, now: Date): {
  day: string;
  month: string;
  detail: string;
  isOverdue: boolean;
} {
  const dateObj = new Date(dueDateIso);
  const day = String(dateObj.getDate());
  const month = dateObj.toLocaleDateString('id-ID', { month: 'short' });
  const timeStr = formatTimeLocal(dueDateIso);
  const daysLeft = calculateDaysRemaining(dueDateIso, now);

  if (daysLeft < 0) {
    return { day, month, detail: `Terlewat ${Math.abs(daysLeft)} hari`, isOverdue: true };
  }
  if (daysLeft === 0) {
    return { day, month, detail: `Hari ini, ${timeStr}`, isOverdue: false };
  }
  if (daysLeft === 1) {
    return { day, month, detail: `Besok, ${timeStr}`, isOverdue: false };
  }
  return { day, month, detail: `${daysLeft} hari lagi, ${timeStr}`, isOverdue: false };
}

const ProgressRing: React.FC<{ percent: number; size?: number }> = ({ percent, size = 68 }) => {
  const strokeWidth = 6.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped >= 100 ? 'var(--accent-emerald)' : 'var(--primary)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span
        className="tabular-nums"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.84rem',
          fontWeight: 800,
          color: 'var(--text-primary)',
        }}
      >
        {clamped}%
      </span>
    </div>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onOpenCourse,
  onStartFocusForCourse,
}) => {
  const { user } = useAuth();
  const [courses, setCourses] = useState<EnrichedCourse[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [inProgressByCourse, setInProgressByCourse] = useState<Map<string, number>>(new Map());
  const [manualCourseOrder, setManualCourseOrder] = useState<string[] | null>(null);
  const [weeklyBars, setWeeklyBars] = useState<DailyFocusBar[]>([]);
  const [todayFocusMinutes, setTodayFocusMinutes] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const todayKey = formatDateToLocalKey(new Date());

  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    const storedOrder = getStoredCourseOrder(user.id);
    if (storedOrder) setManualCourseOrder(storedOrder);

    setLoading(true);
    setError(null);

    Promise.all([
      fetchUserCourses(user.id),
      fetchSchedules(user.id),
      fetchDeadlines(user.id),
      supabase.from('lessons').select('course_id, status').eq('user_id', user.id),
      supabase
        .from('study_sessions')
        .select('mode, status, actual_duration_seconds, start_time')
        .eq('user_id', user.id),
    ])
      .then(([coursesData, schedulesData, deadlinesData, lessonsRes, sessionsRes]) => {
        if (!isMounted) return;

        setCourses(coursesData);
        setSchedules(schedulesData);
        setDeadlines(deadlinesData);

        const inProgMap = new Map<string, number>();
        (lessonsRes.data || []).forEach((l: { course_id: string; status: string }) => {
          if (l.status === 'in_progress') {
            inProgMap.set(l.course_id, (inProgMap.get(l.course_id) || 0) + 1);
          }
        });
        setInProgressByCourse(inProgMap);

        // Compute last 7 days focus bars from real sessions
        let sessions = sessionsRes.data || [];
        if (sessions.length === 0) {
          try {
            const raw = localStorage.getItem(`vlt-focus-sessions-${user.id}`);
            if (raw) sessions = JSON.parse(raw);
          } catch {
            // Ignore
          }
        }

        const minutesByDay = new Map<string, number>();
        (sessions || []).forEach((s: { mode: string; status: string; actual_duration_seconds: number; start_time: string }) => {
          if (s.mode === 'work' && s.status !== 'cancelled' && s.actual_duration_seconds > 0) {
            const key = formatDateToLocalKey(new Date(s.start_time));
            minutesByDay.set(key, (minutesByDay.get(key) || 0) + s.actual_duration_seconds / 60);
          }
        });

        const now = new Date();
        const bars: DailyFocusBar[] = [];
        const shortDayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        for (let offset = 6; offset >= 0; offset -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
          const key = formatDateToLocalKey(d);
          bars.push({
            dateKey: key,
            label: shortDayNames[d.getDay()],
            minutes: Math.round(minutesByDay.get(key) || 0),
            isToday: key === todayKey,
          });
        }

        setWeeklyBars(bars);
        setTodayFocusMinutes(Math.round(minutesByDay.get(todayKey) || 0));
      })
      .catch((err) => {
        console.error('[VLT Dashboard] Gagal memuat data:', err);
        if (isMounted) setError('Gagal memuat ringkasan dashboard. Silakan muat ulang halaman.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user, todayKey]);

  // Build Course-only Priority List (per Velgryn's direction)
  const prioritizedCourses = useMemo<CoursePriorityRow[]>(() => {
    const now = new Date();
    const activeCourses = courses.filter(
      (c) => c.totalLessons === 0 || c.completedLessons < c.totalLessons
    );

    const evaluated: CoursePriorityRow[] = activeCourses.map((course) => {
      const hasScheduleToday = schedules.some(
        (s) =>
          s.courseId === course.id &&
          s.status !== 'cancelled' &&
          formatDateToLocalKey(new Date(s.startTime)) === todayKey
      );

      const courseDeadlines = deadlines.filter(
        (d) => d.courseId === course.id && d.status === 'pending'
      );

      let closestDeadlineDays: number | null = null;
      for (const d of courseDeadlines) {
        const diff = calculateDaysRemaining(d.dueDate, now);
        if (closestDeadlineDays === null || diff < closestDeadlineDays) {
          closestDeadlineDays = diff;
        }
      }

      const inProgressLessons = inProgressByCourse.get(course.id) || 0;

      let rankScore = 0;
      if (closestDeadlineDays !== null) {
        if (closestDeadlineDays < 0) rankScore += 50;
        else if (closestDeadlineDays <= 7) rankScore += Math.round(((7 - closestDeadlineDays) / 7) * 40);
      }
      if (hasScheduleToday) rankScore += 30;
      if (inProgressLessons > 0) rankScore += 20;

      let urgencyText: string | null = null;
      let isUrgent = false;

      if (closestDeadlineDays !== null && closestDeadlineDays < 0) {
        urgencyText = `Deadline terlewat ${Math.abs(closestDeadlineDays)} hari`;
        isUrgent = true;
      } else if (closestDeadlineDays === 0) {
        urgencyText = 'Deadline hari ini';
        isUrgent = true;
      } else if (closestDeadlineDays === 1) {
        urgencyText = 'Deadline besok';
      } else if (hasScheduleToday) {
        urgencyText = 'Dijadwalkan hari ini';
      } else if (inProgressLessons > 0) {
        urgencyText = `${inProgressLessons} lesson sedang dipelajari`;
      } else if (closestDeadlineDays !== null && closestDeadlineDays <= 7) {
        urgencyText = `Deadline ${closestDeadlineDays} hari lagi`;
      }

      return {
        course,
        hasScheduleToday,
        closestDeadlineDays,
        inProgressLessons,
        urgencyText,
        isUrgent,
        rankScore,
      };
    });

    const autoSorted = [...evaluated].sort((a, b) => {
      if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
      const aTime = new Date(a.course.updatedAt).getTime() || 0;
      const bTime = new Date(b.course.updatedAt).getTime() || 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.course.title.localeCompare(b.course.title);
    });

    if (!manualCourseOrder || manualCourseOrder.length === 0) return autoSorted;

    const map = new Map<string, CoursePriorityRow>();
    autoSorted.forEach((row) => map.set(row.course.id, row));

    const ordered: CoursePriorityRow[] = [];
    const seen = new Set<string>();
    for (const id of manualCourseOrder) {
      const found = map.get(id);
      if (found) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const row of autoSorted) {
      if (!seen.has(row.course.id)) ordered.push(row);
    }
    return ordered;
  }, [courses, schedules, deadlines, inProgressByCourse, manualCourseOrder, todayKey]);

  const handleMoveCourse = (index: number, direction: 'up' | 'down') => {
    if (!user) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= prioritizedCourses.length) return;

    const ids = prioritizedCourses.map((r) => r.course.id);
    const temp = ids[index];
    ids[index] = ids[targetIdx];
    ids[targetIdx] = temp;

    setManualCourseOrder(ids);
    saveStoredCourseOrder(user.id, ids);
  };

  const handleResetCourseOrder = () => {
    if (!user) return;
    setManualCourseOrder(null);
    clearStoredCourseOrder(user.id);
  };

  const orderedCoursesForRings = useMemo(
    () => sortCoursesWithManualOrder(courses, manualCourseOrder),
    [courses, manualCourseOrder]
  );

  const todaySchedules = useMemo(() => {
    return schedules
      .filter((s) => s.status !== 'cancelled' && formatDateToLocalKey(new Date(s.startTime)) === todayKey)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [schedules, todayKey]);

  const upcomingDeadlines = useMemo(() => {
    return deadlines
      .filter((d) => d.status === 'pending')
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 4);
  }, [deadlines]);

  const weeklyTotalMinutes = weeklyBars.reduce((acc, b) => acc + b.minutes, 0);
  const maxWeeklyMinutes = Math.max(...weeklyBars.map((b) => b.minutes), 30);

  // Featured schedule index: first non-completed schedule today
  const featuredScheduleIdx = todaySchedules.findIndex((s) => s.status !== 'completed');

  const now = new Date();
  const greetingSummary = useMemo(() => {
    if (loading) return 'Menyiapkan ringkasan belajar hari ini...';
    const parts: string[] = [];
    if (prioritizedCourses.length > 0) {
      parts.push(`${prioritizedCourses.length} course aktif`);
    }
    if (todaySchedules.length > 0) {
      parts.push(`${todaySchedules.length} jadwal hari ini`);
    }
    if (upcomingDeadlines.length > 0) {
      parts.push(`${upcomingDeadlines.length} deadline terdekat`);
    }
    if (parts.length === 0) {
      return 'Belum ada course atau jadwal aktif. Mulai dengan menyusun roadmap pertamamu.';
    }
    return `Hari ini ada ${parts.join(', ')}.`;
  }, [loading, prioritizedCourses.length, todaySchedules.length, upcomingDeadlines.length]);

  return (
    <div className="dash-grid">
      {/* LEFT MAIN COLUMN */}
      <div className="dash-col-left">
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

        {/* 1. Personal Greeting Banner */}
        <section className="dash-welcome" aria-label="Ringkasan Harian">
          <div className="dash-welcome-copy">
            <h1 className="dash-welcome-title">Halo, Velgryn!</h1>
            <p className="dash-welcome-desc">{greetingSummary}</p>
            <div className="dash-welcome-actions">
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="vlt-btn vlt-btn-primary vlt-btn-sm"
              >
                <Play size={14} aria-hidden="true" />
                <span>Mulai Fokus</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('learning')}
                className="vlt-text-link"
              >
                Buka My Learning
              </button>
            </div>
          </div>

          <div className="dash-welcome-stats">
            <div className="dash-stat-tile">
              <span className="dash-stat-value">{formatDurationCompact(todayFocusMinutes)}</span>
              <span className="dash-stat-label">Fokus hari ini</span>
            </div>
            <div className="dash-stat-tile">
              <span className="dash-stat-value">{courses.length}</span>
              <span className="dash-stat-label">Total course</span>
            </div>
          </div>
        </section>

        {/* 2. Middle Row: 7-Day Focus Chart + Course Progress Rings */}
        <div className="dash-metrics-row">
          {/* Focus 7 Days */}
          <Card>
            <div className="dash-card-head">
              <div>
                <h2 className="dash-card-title">Fokus 7 Hari</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="vlt-btn vlt-btn-secondary vlt-btn-sm"
                style={{ borderRadius: 'var(--radius-full)' }}
              >
                Analitik
              </button>
            </div>

            <div className="dash-focus-hero">
              <span className="dash-focus-total">{formatDurationCompact(weeklyTotalMinutes)}</span>
              <span className="dash-focus-caption">total minggu ini</span>
            </div>

            {loading ? (
              <div style={{ height: 148, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="vlt-loading-ring" aria-label="Memuat grafik fokus" />
              </div>
            ) : (
              <div className="dash-bars-wrap" role="img" aria-label="Grafik menit fokus 7 hari terakhir">
                {weeklyBars.map((bar) => {
                  const pct = bar.minutes > 0 ? Math.max(12, Math.round((bar.minutes / maxWeeklyMinutes) * 100)) : 0;
                  return (
                    <div
                      key={bar.dateKey}
                      className="dash-bar-col"
                      title={`${bar.label}: ${bar.minutes} menit`}
                    >
                      <span className="dash-bar-num">{bar.minutes > 0 ? `${bar.minutes}m` : ''}</span>
                      <div className="dash-bar-track">
                        <div
                          className={`dash-bar-fill ${bar.isToday || bar.minutes === maxWeeklyMinutes ? 'is-active' : ''}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className={`dash-bar-label ${bar.isToday ? 'is-today' : ''}`}>
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Course Progress Rings */}
          <Card>
            <div className="dash-card-head">
              <div>
                <h2 className="dash-card-title">Progres Course</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('learning')}
                className="vlt-text-link"
              >
                Lihat semua
              </button>
            </div>

            {loading ? (
              <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="vlt-loading-ring" aria-label="Memuat progres course" />
              </div>
            ) : courses.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen size={20} />}
                title="Belum ada course"
                description="Tambahkan roadmap course pertama di My Learning."
                action={{ label: 'Buka My Learning', onClick: () => onNavigate('learning') }}
              />
            ) : (
              <div className={`dash-rings-grid ${courses.length > 4 ? 'has-many' : ''}`}>
                {orderedCoursesForRings.slice(0, 6).map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    className="dash-ring-btn"
                    onClick={() => onOpenCourse(course.id)}
                    title={`${course.title} (${course.completedLessons}/${course.totalLessons} lesson)`}
                  >
                    <ProgressRing percent={course.progressPercentage} />
                    <span className="dash-ring-label">{course.title}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* 3. Prioritas Hari Ini (Course Only) */}
        <Card>
          <div className="dash-card-head">
            <div>
              <h2 className="dash-card-title">Prioritas Hari Ini</h2>
              {manualCourseOrder && (
                <span className="dash-card-sub">Urutan disesuaikan manual</span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {manualCourseOrder && (
                <button
                  type="button"
                  onClick={handleResetCourseOrder}
                  className="vlt-btn vlt-btn-subtle vlt-btn-sm"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('learning')}
                className="vlt-text-link"
              >
                Semua course
              </button>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '28px 0', display: 'flex', justifyContent: 'center' }}>
              <div className="vlt-loading-ring" aria-label="Memuat daftar prioritas course" />
            </div>
          ) : prioritizedCourses.length === 0 ? (
            <EmptyState
              compact
              icon={<CheckCircle2 size={20} />}
              title={courses.length === 0 ? 'Belum ada course aktif' : 'Semua course sudah selesai'}
              description={
                courses.length === 0
                  ? 'Susun roadmap dengan AI atau impor JSON untuk mulai melacak belajar.'
                  : 'Semua course yang terdaftar sudah mencapai 100%.'
              }
              action={{ label: 'Kelola di My Learning', onClick: () => onNavigate('learning') }}
            />
          ) : (
            <div className="dash-priority-list">
              {prioritizedCourses.slice(0, 5).map((row, idx) => (
                <div key={row.course.id} className="dash-priority-row">
                  <div className="dash-priority-reorder">
                    <button
                      type="button"
                      className="dash-reorder-btn"
                      disabled={idx === 0}
                      onClick={() => handleMoveCourse(idx, 'up')}
                      aria-label={`Naikkan prioritas ${row.course.title}`}
                      title="Naikkan urutan"
                    >
                      <ChevronUp size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="dash-reorder-btn"
                      disabled={idx === prioritizedCourses.length - 1}
                      onClick={() => handleMoveCourse(idx, 'down')}
                      aria-label={`Turunkan prioritas ${row.course.title}`}
                      title="Turunkan urutan"
                    >
                      <ChevronDown size={15} aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="dash-priority-main"
                    onClick={() => onOpenCourse(row.course.id)}
                  >
                    <span className="dash-priority-title">{row.course.title}</span>
                    <div className="dash-priority-meta">
                      <span>
                        {row.course.completedLessons}/{row.course.totalLessons} lesson
                      </span>
                      {row.urgencyText && (
                        <span
                          className={
                            row.isUrgent
                              ? 'dash-priority-urgent'
                              : row.hasScheduleToday
                                ? 'dash-priority-today'
                                : undefined
                          }
                        >
                          · {row.urgencyText}
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="dash-priority-progress-wrap" aria-hidden="true">
                    <div className="dash-mini-track">
                      <div
                        className="dash-mini-fill"
                        style={{ width: `${row.course.progressPercentage}%` }}
                      />
                    </div>
                    <span className="dash-mini-pct">{row.course.progressPercentage}%</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartFocusForCourse(row.course.id)}
                    className="vlt-btn vlt-btn-secondary vlt-btn-sm"
                    title={`Mulai sesi fokus untuk ${row.course.title}`}
                  >
                    <Play size={13} aria-hidden="true" />
                    <span>Fokus</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* RIGHT COLUMN: Schedule Timeline + Upcoming Deadlines */}
      <div className="dash-col-right">
        {/* 1. Today's Schedule Timeline */}
        <Card>
          <div className="dash-card-head">
            <div>
              <h2 className="dash-card-title">Jadwal Hari Ini</h2>
              <span className="dash-card-sub">
                {todaySchedules.length > 0 ? `${todaySchedules.length} agenda` : 'Belum ada agenda'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="vlt-text-link"
            >
              Kalender
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '24px 0', display: 'flex', justifyContent: 'center' }}>
              <div className="vlt-loading-ring" aria-label="Memuat jadwal hari ini" />
            </div>
          ) : todaySchedules.length === 0 ? (
            <EmptyState
              compact
              icon={<Calendar size={20} />}
              title="Jadwal hari ini kosong"
              description="Tambahkan blok waktu belajar agar ritme tetap terjaga."
              action={{ label: 'Atur Jadwal', onClick: () => onNavigate('calendar') }}
            />
          ) : (
            <div className="dash-timeline">
              {todaySchedules.map((s, idx) => {
                const isFeatured = idx === (featuredScheduleIdx >= 0 ? featuredScheduleIdx : 0) && s.status !== 'completed';
                const startStr = formatTimeLocal(s.startTime);
                const endStr = formatTimeLocal(s.endTime);

                return (
                  <div key={s.id} className="dash-timeline-row">
                    <span className="dash-timeline-hour">{startStr}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('calendar')}
                      className={`dash-timeline-card ${isFeatured ? 'is-featured' : ''} ${
                        s.status === 'completed' ? 'is-completed' : ''
                      }`}
                    >
                      <span
                        className="dash-timeline-title"
                        style={{ textDecoration: s.status === 'completed' ? 'line-through' : 'none' }}
                      >
                        {s.title}
                      </span>
                      <span className="dash-timeline-sub">
                        <Clock size={12} aria-hidden="true" />
                        <span>
                          {startStr} - {endStr}
                          {s.courseTitle ? ` · ${s.courseTitle}` : ''}
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* 2. Upcoming Deadlines */}
        <Card>
          <div className="dash-card-head">
            <div>
              <h2 className="dash-card-title">Deadline Terdekat</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="vlt-text-link"
            >
              Lihat semua
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '24px 0', display: 'flex', justifyContent: 'center' }}>
              <div className="vlt-loading-ring" aria-label="Memuat deadline terdekat" />
            </div>
          ) : upcomingDeadlines.length === 0 ? (
            <EmptyState
              compact
              icon={<CheckCircle2 size={20} />}
              title="Tidak ada deadline tertunda"
              description="Target deadline baru bisa ditambahkan kapan saja di Calendar."
            />
          ) : (
            <div className="dash-deadline-list">
              {upcomingDeadlines.map((d) => {
                const formatted = formatRelativeDeadline(d.dueDate, now);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onNavigate('calendar')}
                    className="dash-deadline-row"
                  >
                    <div className={`dash-date-badge ${formatted.isOverdue ? 'is-overdue' : ''}`}>
                      <span className="dash-date-day">{formatted.day}</span>
                      <span className="dash-date-mon">{formatted.month}</span>
                    </div>
                    <div className="dash-deadline-info">
                      <span className="dash-deadline-title">{d.title}</span>
                      <span className={`dash-deadline-meta ${formatted.isOverdue ? 'is-overdue' : ''}`}>
                        {formatted.detail}
                        {d.courseTitle ? ` · ${d.courseTitle}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
