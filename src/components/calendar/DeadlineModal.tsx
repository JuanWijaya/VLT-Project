import React, { useState, useEffect } from 'react';
import { X, Target, AlertCircle } from 'lucide-react';
import type { DeadlineItem, CreateDeadlineInput, DeadlineStatus } from '../../types/calendar';
import type { CourseOption } from '../../lib/calendar/service';
import { formatDateToLocalKey } from '../../lib/calendar/service';

interface DeadlineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: CreateDeadlineInput & { status?: DeadlineStatus }, deadlineId?: string) => Promise<void>;
  initialDeadline?: DeadlineItem | null;
  defaultDate?: string;
  courseOptions: CourseOption[];
}

export const DeadlineModal: React.FC<DeadlineModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialDeadline,
  defaultDate,
  courseOptions,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('23:59');
  const [courseId, setCourseId] = useState<string>('');
  const [lessonId, setLessonId] = useState<string>('');
  const [status, setStatus] = useState<DeadlineStatus>('pending');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialDeadline) {
      setTitle(initialDeadline.title);
      setDescription(initialDeadline.description || '');
      const dDate = new Date(initialDeadline.dueDate);
      setDueDate(formatDateToLocalKey(dDate));
      setDueTime(dDate.toTimeString().substring(0, 5) || '23:59');
      setCourseId(initialDeadline.courseId || '');
      setLessonId(initialDeadline.lessonId || '');
      setStatus(initialDeadline.status);
    } else {
      setTitle('');
      setDescription('');
      setDueDate(defaultDate || formatDateToLocalKey(new Date()));
      setDueTime('23:59');
      setCourseId('');
      setLessonId('');
      setStatus('pending');
    }
    setError(null);
  }, [initialDeadline, defaultDate, isOpen]);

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
      setError('Judul deadline wajib diisi.');
      return;
    }

    if (!dueDate) {
      setError('Tanggal deadline wajib dipilih.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        {
          title: title.trim(),
          description: description.trim() || undefined,
          dueDate,
          dueTime: dueTime || '23:59',
          courseId: courseId || null,
          lessonId: lessonId || null,
          status,
        },
        initialDeadline?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan deadline.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="vlt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={initialDeadline ? 'Edit deadline' : 'Tambah deadline'}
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
                background: 'var(--accent-rose-subtle)',
                color: 'var(--accent-rose)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              aria-hidden="true"
            >
              <Target size={17} />
            </div>
            <h3 style={{ fontSize: '1.025rem', fontWeight: 700 }}>
              {initialDeadline ? 'Edit Deadline' : 'Deadline Baru'}
            </h3>
          </div>
          <button type="button" className="vlt-btn-icon" onClick={onClose} aria-label="Tutup modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-rose-subtle)',
                color: 'var(--accent-rose-text)',
                fontSize: '0.8125rem',
              }}
            >
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="vlt-deadline-title" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
              Judul Deadline
            </label>
            <input
              id="vlt-deadline-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Selesaikan Modul Auth"
              className="vlt-input"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="vlt-deadline-date" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Tanggal Batas
              </label>
              <input
                id="vlt-deadline-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="vlt-input"
                required
              />
            </div>

            <div>
              <label htmlFor="vlt-deadline-time" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Jam Batas
              </label>
              <input
                id="vlt-deadline-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="vlt-input"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label htmlFor="vlt-deadline-course" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Course (Opsional)
              </label>
              <select
                id="vlt-deadline-course"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setLessonId('');
                }}
                className="vlt-select"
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
              <label htmlFor="vlt-deadline-lesson" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Lesson (Opsional)
              </label>
              <select
                id="vlt-deadline-lesson"
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                disabled={!selectedCourse || selectedCourse.lessons.length === 0}
                className="vlt-select"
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

          {initialDeadline && (
            <div>
              <label htmlFor="vlt-deadline-status" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
                Status
              </label>
              <select
                id="vlt-deadline-status"
                className="vlt-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as DeadlineStatus)}
              >
                <option value="pending">Tertunda</option>
                <option value="completed">Tercapai</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="vlt-deadline-desc" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: 6 }}>
              Catatan (Opsional)
            </label>
            <textarea
              id="vlt-deadline-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan tambahan..."
              rows={2}
              className="vlt-textarea"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
            <button type="button" className="vlt-btn vlt-btn-secondary" onClick={onClose} disabled={submitting}>
              Batal
            </button>
            <button type="submit" className="vlt-btn vlt-btn-primary" disabled={submitting}>
              {submitting ? 'Menyimpan...' : initialDeadline ? 'Simpan' : 'Tambah Deadline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
