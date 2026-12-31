import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Edit2,
  AlertCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import {
  fetchSchedules,
  fetchDeadlines,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  createDeadline,
  updateDeadline,
  deleteDeadline,
  fetchCoursesWithLessons,
  formatDateToLocalKey,
  formatTimeLocal,
  type CourseOption,
} from '../lib/calendar/service';
import type {
  ScheduleItem,
  DeadlineItem,
  CreateScheduleInput,
  CreateDeadlineInput,
  ScheduleStatus,
  DeadlineStatus,
} from '../types/calendar';
import { ScheduleModal } from '../components/calendar/ScheduleModal';
import { DeadlineModal } from '../components/calendar/DeadlineModal';

export const CalendarPage: React.FC = () => {
  const { user } = useAuth();

  const [viewDate, setViewDate] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => formatDateToLocalKey(new Date()));

  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [courseOptions, setCourseOptions] = useState<CourseOption[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'all' | 'schedules' | 'deadlines'>('all');

  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false);
  const [deadlineModalOpen, setDeadlineModalOpen] = useState<boolean>(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [editingDeadline, setEditingDeadline] = useState<DeadlineItem | null>(null);

  const [deletingItem, setDeletingItem] = useState<{
    type: 'schedule' | 'deadline';
    id: string;
    title: string;
  } | null>(null);

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const daysOfWeek = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();

  const loadData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setError(null);
    try {
      const [fetchedSchedules, fetchedDeadlines, fetchedCourses] = await Promise.all([
        fetchSchedules(user.id),
        fetchDeadlines(user.id),
        fetchCoursesWithLessons(user.id),
      ]);
      setSchedules(fetchedSchedules);
      setDeadlines(fetchedDeadlines);
      setCourseOptions(fetchedCourses);
    } catch (err) {
      console.error('[CalendarPage] Gagal memuat data:', err);
      setError('Gagal memuat jadwal dan deadline. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!deletingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeletingItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deletingItem]);

  const handlePrevMonth = () => setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  const handleNextMonth = () => setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  const handleGoToToday = () => {
    const today = new Date();
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDateKey(formatDateToLocalKey(today));
  };

  const scheduleMap = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    schedules.forEach((item) => {
      const key = formatDateToLocalKey(new Date(item.startTime));
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    });
    return map;
  }, [schedules]);

  const deadlineMap = useMemo(() => {
    const map = new Map<string, DeadlineItem[]>();
    deadlines.forEach((item) => {
      const key = formatDateToLocalKey(new Date(item.dueDate));
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    });
    return map;
  }, [deadlines]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1);
    let startingDay = firstDay.getDay() - 1;
    if (startingDay < 0) startingDay = 6;

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();
    const todayKey = formatDateToLocalKey(new Date());

    const cells: Array<{
      dayNumber: number;
      dateKey: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      hasSchedule: boolean;
      hasDeadline: boolean;
    }> = [];

    for (let i = startingDay - 1; i >= 0; i -= 1) {
      const day = daysInPrevMonth - i;
      const d = new Date(currentYear, currentMonth - 1, day);
      const dateKey = formatDateToLocalKey(d);
      cells.push({
        dayNumber: day,
        dateKey,
        isCurrentMonth: false,
        isToday: dateKey === todayKey,
        isSelected: dateKey === selectedDateKey,
        hasSchedule: (scheduleMap.get(dateKey)?.length || 0) > 0,
        hasDeadline: (deadlineMap.get(dateKey)?.length || 0) > 0,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(currentYear, currentMonth, day);
      const dateKey = formatDateToLocalKey(d);
      cells.push({
        dayNumber: day,
        dateKey,
        isCurrentMonth: true,
        isToday: dateKey === todayKey,
        isSelected: dateKey === selectedDateKey,
        hasSchedule: (scheduleMap.get(dateKey)?.length || 0) > 0,
        hasDeadline: (deadlineMap.get(dateKey)?.length || 0) > 0,
      });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let day = 1; day <= remaining; day += 1) {
      const d = new Date(currentYear, currentMonth + 1, day);
      const dateKey = formatDateToLocalKey(d);
      cells.push({
        dayNumber: day,
        dateKey,
        isCurrentMonth: false,
        isToday: dateKey === todayKey,
        isSelected: dateKey === selectedDateKey,
        hasSchedule: (scheduleMap.get(dateKey)?.length || 0) > 0,
        hasDeadline: (deadlineMap.get(dateKey)?.length || 0) > 0,
      });
    }

    return cells;
  }, [currentYear, currentMonth, selectedDateKey, scheduleMap, deadlineMap]);

  const selectedSchedules = useMemo(
    () => (scheduleMap.get(selectedDateKey) || []).slice().sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [scheduleMap, selectedDateKey]
  );

  const selectedDeadlines = useMemo(
    () => (deadlineMap.get(selectedDateKey) || []).slice().sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    [deadlineMap, selectedDateKey]
  );

  const formattedSelectedDate = useMemo(() => {
    try {
      const [y, m, d] = selectedDateKey.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return selectedDateKey;
    }
  }, [selectedDateKey]);

  const handleScheduleSubmit = async (
    input: CreateScheduleInput & { status?: ScheduleStatus },
    scheduleId?: string
  ) => {
    if (!user) return;
    if (scheduleId) {
      await updateSchedule(user.id, scheduleId, input);
    } else {
      await createSchedule(user.id, input);
    }
    await loadData();
  };

  const handleToggleScheduleStatus = async (item: ScheduleItem) => {
    if (!user) return;
    const newStatus: ScheduleStatus = item.status === 'completed' ? 'scheduled' : 'completed';
    setSchedules((prev) => prev.map((s) => (s.id === item.id ? { ...s, status: newStatus } : s)));
    try {
      await updateSchedule(user.id, item.id, { status: newStatus });
    } catch {
      await loadData();
    }
  };

  const handleDeadlineSubmit = async (
    input: CreateDeadlineInput & { status?: DeadlineStatus },
    deadlineId?: string
  ) => {
    if (!user) return;
    if (deadlineId) {
      await updateDeadline(user.id, deadlineId, input);
    } else {
      await createDeadline(user.id, input);
    }
    await loadData();
  };

  const handleToggleDeadlineStatus = async (item: DeadlineItem) => {
    if (!user) return;
    const newStatus: DeadlineStatus = item.status === 'completed' ? 'pending' : 'completed';
    setDeadlines((prev) => prev.map((d) => (d.id === item.id ? { ...d, status: newStatus } : d)));
    try {
      await updateDeadline(user.id, item.id, { status: newStatus });
    } catch {
      await loadData();
    }
  };

  const executeDelete = async () => {
    if (!user || !deletingItem) return;
    try {
      if (deletingItem.type === 'schedule') {
        await deleteSchedule(user.id, deletingItem.id);
      } else {
        await deleteDeadline(user.id, deletingItem.id);
      }
      setDeletingItem(null);
      await loadData();
    } catch (err) {
      console.error('[CalendarPage] Gagal menghapus:', err);
      setError('Gagal menghapus item yang dipilih.');
      setDeletingItem(null);
    }
  };

  const isEmptySelection =
    (activeFilter === 'all' && selectedSchedules.length === 0 && selectedDeadlines.length === 0) ||
    (activeFilter === 'schedules' && selectedSchedules.length === 0) ||
    (activeFilter === 'deadlines' && selectedDeadlines.length === 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Clean Page Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Calendar</h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="vlt-btn vlt-btn-secondary vlt-btn-sm"
            onClick={() => {
              setEditingDeadline(null);
              setDeadlineModalOpen(true);
            }}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Deadline</span>
          </button>
          <button
            type="button"
            className="vlt-btn vlt-btn-primary vlt-btn-sm"
            onClick={() => {
              setEditingSchedule(null);
              setScheduleModalOpen(true);
            }}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Jadwal</span>
          </button>
          <button
            type="button"
            className="vlt-btn-icon"
            onClick={loadData}
            aria-label="Muat ulang kalender"
            title="Sinkronkan"
          >
            <RefreshCw size={16} className={isLoading ? 'vlt-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            background: 'var(--accent-rose-subtle)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--accent-rose-text)',
            fontSize: '0.875rem',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button type="button" className="vlt-btn vlt-btn-secondary vlt-btn-sm" onClick={loadData}>
            Coba Lagi
          </button>
        </div>
      )}

      {/* Main Responsive 2-Column Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left: Month Calendar Card */}
        <Card style={{ padding: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, gap: 10 }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700 }}>
              {monthNames[currentMonth]} {currentYear}
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className="vlt-btn vlt-btn-subtle vlt-btn-sm"
                onClick={handleGoToToday}
              >
                Hari Ini
              </button>
              <button
                type="button"
                className="vlt-btn-icon"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                title="Bulan sebelumnya"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="vlt-btn-icon"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                title="Bulan berikutnya"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, textAlign: 'center', marginBottom: 8 }}>
            {daysOfWeek.map((day) => (
              <div key={day} style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', padding: '4px 0' }}>
                {day}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {calendarCells.map((cell) => {
              const { dayNumber, dateKey, isCurrentMonth, isToday, isSelected, hasSchedule, hasDeadline } = cell;

              let bg = 'transparent';
              let color = isCurrentMonth ? 'var(--text-primary)' : 'var(--text-tertiary)';
              let border = '1px solid transparent';

              if (isSelected) {
                bg = 'var(--primary)';
                color = '#FFFFFF';
              } else if (isToday) {
                bg = 'var(--primary-subtle)';
                color = 'var(--primary-text)';
                border = '1px solid var(--primary)';
              }

              return (
                <button
                  type="button"
                  key={dateKey}
                  onClick={() => setSelectedDateKey(dateKey)}
                  aria-label={`Pilih tanggal ${dateKey}`}
                  aria-pressed={isSelected}
                  style={{
                    minHeight: 48,
                    borderRadius: '12px',
                    border,
                    background: bg,
                    color,
                    opacity: isCurrentMonth || isSelected ? 1 : 0.48,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    fontSize: '0.84rem',
                    fontWeight: isToday || isSelected ? 700 : 500,
                    fontVariantNumeric: 'tabular-nums',
                    transition: 'background-color var(--transition-fast)',
                  }}
                >
                  <span>{dayNumber}</span>
                  <span style={{ display: 'flex', gap: 4, height: 5, alignItems: 'center' }} aria-hidden="true">
                    {hasSchedule && (
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          background: isSelected ? '#FFFFFF' : 'var(--primary)',
                        }}
                      />
                    )}
                    {hasDeadline && (
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          background: isSelected ? '#FECDD3' : 'var(--accent-rose)',
                        }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--primary)' }} aria-hidden="true" />
              Jadwal
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent-rose)' }} aria-hidden="true" />
              Deadline
            </span>
          </div>
        </Card>

        {/* Right: Selected Date Agenda */}
        <Card style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ fontSize: '1.0625rem', fontWeight: 700 }}>{formattedSelectedDate}</h2>
          </div>

          {/* Segmented Filter */}
          <div
            role="tablist"
            aria-label="Filter agenda"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 4,
              background: 'var(--bg-subtle)',
              padding: 4,
              borderRadius: 'var(--radius-md)',
            }}
          >
            {(
              [
                { id: 'all', label: `Semua (${selectedSchedules.length + selectedDeadlines.length})` },
                { id: 'schedules', label: `Jadwal (${selectedSchedules.length})` },
                { id: 'deadlines', label: `Deadline (${selectedDeadlines.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeFilter === tab.id}
                onClick={() => setActiveFilter(tab.id)}
                style={{
                  minHeight: 36,
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: activeFilter === tab.id ? 'var(--bg-surface)' : 'transparent',
                  color: activeFilter === tab.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: activeFilter === tab.id ? 700 : 500,
                  fontSize: '0.78rem',
                  boxShadow: activeFilter === tab.id ? 'var(--shadow-sm)' : 'none',
                  transition: 'background-color var(--transition-fast)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isEmptySelection ? (
            <EmptyState
              compact
              icon={<CalendarIcon size={20} />}
              title="Belum ada agenda pada tanggal ini"
              description="Tambahkan jadwal belajar atau target deadline untuk tanggal ini."
              action={{
                label: 'Tambah Jadwal',
                onClick: () => {
                  setEditingSchedule(null);
                  setScheduleModalOpen(true);
                },
              }}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(activeFilter === 'all' || activeFilter === 'schedules') &&
                selectedSchedules.map((item) => {
                  const isCompleted = item.status === 'completed';
                  return (
                    <div
                      key={`schedule-${item.id}`}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '14px',
                        background: 'var(--bg-subtle)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 10,
                        opacity: isCompleted ? 0.68 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
                        <button
                          type="button"
                          onClick={() => handleToggleScheduleStatus(item)}
                          aria-label={isCompleted ? `Tandai ${item.title} belum selesai` : `Tandai ${item.title} selesai`}
                          style={{
                            color: isCompleted ? 'var(--accent-emerald)' : 'var(--primary)',
                            paddingTop: 2,
                            flexShrink: 0,
                          }}
                        >
                          {isCompleted ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
                        </button>

                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.9rem',
                              fontWeight: 700,
                              color: 'var(--text-primary)',
                              textDecoration: isCompleted ? 'line-through' : 'none',
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 3, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            <Clock size={12} aria-hidden="true" />
                            <span className="tabular-nums">
                              {formatTimeLocal(item.startTime)} - {formatTimeLocal(item.endTime)}
                            </span>
                            {item.courseTitle && <span>· {item.courseTitle}</span>}
                          </div>
                          {item.description && (
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="vlt-btn-icon"
                          onClick={() => {
                            setEditingSchedule(item);
                            setScheduleModalOpen(true);
                          }}
                          aria-label={`Edit jadwal ${item.title}`}
                        >
                          <Edit2 size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="vlt-btn-icon"
                          onClick={() => setDeletingItem({ type: 'schedule', id: item.id, title: item.title })}
                          aria-label={`Hapus jadwal ${item.title}`}
                          style={{ color: 'var(--accent-rose)' }}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}

              {(activeFilter === 'all' || activeFilter === 'deadlines') &&
                selectedDeadlines.map((item) => {
                  const isCompleted = item.status === 'completed';
                  return (
                    <div
                      key={`deadline-${item.id}`}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '14px',
                        background: isCompleted ? 'var(--bg-subtle)' : 'var(--accent-rose-subtle)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 10,
                        opacity: isCompleted ? 0.68 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
                        <button
                          type="button"
                          onClick={() => handleToggleDeadlineStatus(item)}
                          aria-label={isCompleted ? `Tandai deadline ${item.title} tertunda` : `Tandai deadline ${item.title} tercapai`}
                          style={{
                            color: isCompleted ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                            paddingTop: 2,
                            flexShrink: 0,
                          }}
                        >
                          {isCompleted ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
                        </button>

                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.9rem',
                              fontWeight: 700,
                              color: isCompleted ? 'var(--text-primary)' : 'var(--accent-rose-text)',
                              textDecoration: isCompleted ? 'line-through' : 'none',
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: isCompleted ? 'var(--text-secondary)' : 'var(--accent-rose-text)', marginTop: 3 }}>
                            Deadline {formatTimeLocal(item.dueDate) || '23:59'}
                            {item.courseTitle ? ` · ${item.courseTitle}` : ''}
                          </div>
                          {item.description && (
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="vlt-btn-icon"
                          onClick={() => {
                            setEditingDeadline(item);
                            setDeadlineModalOpen(true);
                          }}
                          aria-label={`Edit deadline ${item.title}`}
                        >
                          <Edit2 size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="vlt-btn-icon"
                          onClick={() => setDeletingItem({ type: 'deadline', id: item.id, title: item.title })}
                          aria-label={`Hapus deadline ${item.title}`}
                          style={{ color: 'var(--accent-rose)' }}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </Card>
      </div>

      <ScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => {
          setScheduleModalOpen(false);
          setEditingSchedule(null);
        }}
        onSubmit={handleScheduleSubmit}
        initialSchedule={editingSchedule}
        defaultDate={selectedDateKey}
        courseOptions={courseOptions}
      />

      <DeadlineModal
        isOpen={deadlineModalOpen}
        onClose={() => {
          setDeadlineModalOpen(false);
          setEditingDeadline(null);
        }}
        onSubmit={handleDeadlineSubmit}
        initialDeadline={editingDeadline}
        defaultDate={selectedDateKey}
        courseOptions={courseOptions}
      />

      {deletingItem && (
        <div
          className="vlt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus agenda"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingItem(null);
          }}
        >
          <div className="vlt-modal-panel" style={{ maxWidth: 420, padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: '1.025rem', fontWeight: 700 }}>
                Hapus {deletingItem.type === 'schedule' ? 'Jadwal' : 'Deadline'}?
              </h3>
              <button
                type="button"
                className="vlt-btn-icon"
                onClick={() => setDeletingItem(null)}
                aria-label="Tutup dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
              <strong>&ldquo;{deletingItem.title}&rdquo;</strong> akan dihapus dari kalender. Data course dan riwayat fokus tetap aman.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="vlt-btn vlt-btn-secondary vlt-btn-sm" onClick={() => setDeletingItem(null)}>
                Batal
              </button>
              <button type="button" className="vlt-btn vlt-btn-danger vlt-btn-sm" onClick={executeDelete}>
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
