import React, { useState, useEffect } from 'react';
import { X, Calendar, AlertCircle } from 'lucide-react';
import type { ScheduleItem, CreateScheduleInput, ScheduleStatus } from '../../types/calendar';
import type { CourseOption } from '../../lib/calendar/service';
import { formatDateToLocalKey } from '../../lib/calendar/service';

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: CreateScheduleInput & { status?: ScheduleStatus }, scheduleId?: string) => Promise<void>;
  initialSchedule?: ScheduleItem | null;
  defaultDate?: string;
  courseOptions: CourseOption[];
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialSchedule,
  defaultDate,
  courseOptions,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [courseId, setCourseId] = useState<string>('');
  const [lessonId, setLessonId] = useState<string>('');
  const [status, setStatus] = useState<ScheduleStatus>('scheduled');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialSchedule) {
      setTitle(initialSchedule.title);
      setDescription(initialSchedule.description || '');
      const sDate = new Date(initialSchedule.startTime);
      setDate(formatDateToLocalKey(sDate));
      setStartTime(sDate.toTimeString().substring(0, 5));
      const eDate = new Date(initialSchedule.endTime);
      setEndTime(eDate.toTimeString().substring(0, 5));
      setCourseId(initialSchedule.courseId || '');
      setLessonId(initialSchedule.lessonId || '');
      setStatus(initialSchedule.status);
    } else {
      setTitle('');
      setDescription('');
      setDate(defaultDate || formatDateToLocalKey(new Date()));
      setStartTime('09:00');
      setEndTime('10:00');
      setCourseId('');
      setLessonId('');
      setStatus('scheduled');
    }
    setError(null);
  }, [initialSchedule, defaultDate, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const selectedCourse = courseOptions.find((c) => c.id === courseId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Judul jadwal wajib diisi.');
      return;
    }

    if (!date) {
      setError('Tanggal jadwal wajib dipilih.');
      return;
    }

    const startMs = new Date(`${date}T${startTime}:00`).getTime();
    const endMs = new Date(`${date}T${endTime}:00`).getTime();
    if (endMs < startMs) {
      setError('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        {
          title: title.trim(),
          description: description.trim() || undefined,
          date,
          startTime,
          endTime,
          courseId: courseId || null,
          lessonId: lessonId || null,
          status,
        },
        initialSchedule?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="vlt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={initialSchedule ? 'Edit jadwal belajar' : 'Tambah jadwal belajar'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="vlt-modal-panel">
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 'var(--radius-md)',
                background: 'var(--primary-subtle)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              aria-hidden="true"
            >
              <Calendar size={17} />
            </div>
            <h3 style={{ fontSize: '1.025rem', fontWeight: 700 }}>
              {initialSchedule ? 'Edit Jadwal' : 'Jadwal Baru'}
            </h3>
          </div>

          <button type="button" onClick={onClose} className="vlt-btn-icon" aria-label="Tutup modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div
              role="alert"
              style={{
                background: 'var(--accent-rose-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                fontSize: '0.8125rem',
                color: 'var(--accent-rose-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="vlt-schedule-title" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
              Judul Aktivitas
            </label>
            <input
              id="vlt-schedule-title"
              type="text"
              required
              className="vlt-input"
              placeholder="Contoh: Belajar Server Actions"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
            <div>
              <label htmlFor="vlt-schedule-date" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Tanggal
              </label>
              <input
                id="vlt-schedule-date"
                type="date"
                required
                className="vlt-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="vlt-schedule-start" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Mulai
              </label>
              <input
                id="vlt-schedule-start"
                type="time"
                required
                className="vlt-input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="vlt-schedule-end" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Selesai
              </label>
              <input
                id="vlt-schedule-end"
                type="time"
                required
                className="vlt-input"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label htmlFor="vlt-schedule-course" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Course (Opsional)
              </label>
              <select
                id="vlt-schedule-course"
                className="vlt-select"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setLessonId('');
                }}
              >
                <option value="">Tanpa course</option>
                {courseOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="vlt-schedule-lesson" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Lesson (Opsional)
              </label>
              <select
                id="vlt-schedule-lesson"
                className="vlt-select"
                value={lessonId}
                disabled={!courseId || !selectedCourse || selectedCourse.lessons.length === 0}
                onChange={(e) => setLessonId(e.target.value)}
              >
                <option value="">Seluruh course</option>
                {selectedCourse?.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.orderIndex}. {l.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="vlt-schedule-desc" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
              Catatan (Opsional)
            </label>
            <textarea
              id="vlt-schedule-desc"
              rows={2}
              className="vlt-textarea"
              placeholder="Catatan singkat untuk sesi ini..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {initialSchedule && (
            <div>
              <label htmlFor="vlt-schedule-status" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Status
              </label>
              <select
                id="vlt-schedule-status"
                className="vlt-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ScheduleStatus)}
              >
                <option value="scheduled">Terjadwal</option>
                <option value="completed">Selesai</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
            <button type="button" onClick={onClose} className="vlt-btn vlt-btn-secondary" disabled={submitting}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className="vlt-btn vlt-btn-primary">
              {submitting ? 'Menyimpan...' : initialSchedule ? 'Simpan' : 'Tambah Jadwal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
