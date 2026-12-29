import React, { useState, useEffect } from 'react';
import { X, Pencil, Trash2, AlertCircle, ShieldCheck } from 'lucide-react';
import {
  updateCourseDetails,
  updateLessonDetails,
  validateReferenceUrl,
  fetchLessonRelationCounts,
  type LessonRelationCounts,
} from '../../lib/roadmap/service';
import type { EnrichedCourse, EnrichedLesson } from '../../lib/roadmap/types';

/* ============================================================================
 * 1. EDIT COURSE MODAL (Judul & Deskripsi)
 * ============================================================================ */

interface EditCourseModalProps {
  isOpen: boolean;
  course: EnrichedCourse;
  userId: string;
  onClose: () => void;
  onSaved: (updated: { title: string; description: string | null; updatedAt: string }) => void;
}

export const EditCourseModal: React.FC<EditCourseModalProps> = ({
  isOpen,
  course,
  userId,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState<string>(course.title);
  const [description, setDescription] = useState<string>(course.description || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(course.title);
    setDescription(course.description || '');
    setError(null);
    setSaving(false);
  }, [isOpen, course]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Judul course wajib diisi.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateCourseDetails(course.id, userId, { title, description });
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan course.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="vlt-cd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-course-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="vlt-cd-modal">
        <div className="vlt-cd-modal-header">
          <div className="vlt-cd-modal-title-wrap">
            <div className="vlt-cd-modal-icon" aria-hidden="true">
              <Pencil size={18} />
            </div>
            <div>
              <h3 id="edit-course-modal-title" className="vlt-cd-modal-title">
                Edit Detail Course
              </h3>
              <span className="vlt-cd-modal-subtitle">
                Perubahan hanya diterapkan di aplikasi, file sumber asli tidak diubah.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="vlt-cd-icon-btn"
            aria-label="Tutup modal edit course"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="vlt-cd-modal-body">
            {error && (
              <div className="vlt-cd-feedback vlt-cd-feedback-error" role="alert">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </span>
              </div>
            )}

            <div className="vlt-cd-field">
              <label htmlFor="vlt-edit-course-title" className="vlt-cd-label">
                Judul Course
              </label>
              <input
                id="vlt-edit-course-title"
                type="text"
                className="vlt-cd-input"
                value={title}
                disabled={saving}
                maxLength={180}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Masukkan judul course"
              />
            </div>

            <div className="vlt-cd-field">
              <label htmlFor="vlt-edit-course-desc" className="vlt-cd-label">
                Deskripsi Course (opsional)
              </label>
              <textarea
                id="vlt-edit-course-desc"
                className="vlt-cd-textarea"
                value={description}
                disabled={saving}
                maxLength={1000}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ringkasan singkat tujuan belajar dari course ini"
              />
            </div>

            <div className="vlt-cd-readonly-box">
              <div>
                Stable ID: <span className="vlt-cd-readonly-code">{course.stableId}</span>
              </div>
              <div>
                Stable ID tetap dipertahankan agar proses Impor Ulang dan Kembangkan dengan AI tetap mengenali course ini.
              </div>
            </div>
          </div>

          <div className="vlt-cd-modal-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="vlt-cd-action-btn vlt-btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="vlt-cd-action-btn vlt-btn-primary"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. EDIT LESSON MODAL (Judul & Reference URL)
 * ============================================================================ */

interface EditLessonModalProps {
  lesson: EnrichedLesson | null;
  userId: string;
  onClose: () => void;
  onSaved: (
    lessonId: string,
    updated: { title: string; referenceUrl: string | null; updatedAt: string }
  ) => void;
}

export const EditLessonModal: React.FC<EditLessonModalProps> = ({
  lesson,
  userId,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState<string>('');
  const [referenceUrl, setReferenceUrl] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lesson) return;
    setTitle(lesson.title);
    setReferenceUrl(lesson.referenceUrl || '');
    setError(null);
    setSaving(false);
  }, [lesson]);

  useEffect(() => {
    if (!lesson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lesson, saving, onClose]);

  if (!lesson) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Judul lesson wajib diisi.');
      return;
    }

    const urlValidation = validateReferenceUrl(referenceUrl);
    if (!urlValidation.valid) {
      setError(urlValidation.message);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateLessonDetails(lesson.id, userId, { title, referenceUrl });
      onSaved(lesson.id, updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan lesson.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="vlt-cd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-lesson-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="vlt-cd-modal">
        <div className="vlt-cd-modal-header">
          <div className="vlt-cd-modal-title-wrap">
            <div className="vlt-cd-modal-icon" aria-hidden="true">
              <Pencil size={18} />
            </div>
            <div>
              <h3 id="edit-lesson-modal-title" className="vlt-cd-modal-title">
                Edit Lesson #{lesson.orderIndex}
              </h3>
              <span className="vlt-cd-modal-subtitle">
                Perbarui judul materi atau tambahkan link referensi belajar.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="vlt-cd-icon-btn"
            aria-label="Tutup modal edit lesson"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="vlt-cd-modal-body">
            {error && (
              <div className="vlt-cd-feedback vlt-cd-feedback-error" role="alert">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </span>
              </div>
            )}

            <div className="vlt-cd-field">
              <label htmlFor="vlt-edit-lesson-title" className="vlt-cd-label">
                Judul Lesson
              </label>
              <input
                id="vlt-edit-lesson-title"
                type="text"
                className="vlt-cd-input"
                value={title}
                disabled={saving}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Masukkan judul lesson"
              />
            </div>

            <div className="vlt-cd-field">
              <label htmlFor="vlt-edit-lesson-url" className="vlt-cd-label">
                Link Referensi Materi (opsional)
              </label>
              <input
                id="vlt-edit-lesson-url"
                type="url"
                className="vlt-cd-input"
                value={referenceUrl}
                disabled={saving}
                maxLength={500}
                onChange={(e) => setReferenceUrl(e.target.value)}
                placeholder="https://contoh-dokumentasi.dev/materi"
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Kosongkan kolom ini jika ingin menghapus link referensi dari lesson.
              </span>
            </div>

            <div className="vlt-cd-readonly-box">
              Stable ID: <span className="vlt-cd-readonly-code">{lesson.stableId}</span> (status belajar & riwayat sesi fokus tetap terjaga).
            </div>
          </div>

          <div className="vlt-cd-modal-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="vlt-cd-action-btn vlt-btn-secondary"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="vlt-cd-action-btn vlt-btn-primary"
            >
              {saving ? 'Menyimpan...' : 'Simpan Lesson'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. DELETE CONFIRMATION MODAL (Untuk Lesson maupun Course, PRD Bagian 8)
 * ============================================================================ */

export type DeleteTarget =
  | { type: 'lesson'; lesson: EnrichedLesson }
  | { type: 'course'; course: EnrichedCourse };

interface DeleteConfirmModalProps {
  target: DeleteTarget | null;
  userId: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  target,
  userId,
  onClose,
  onConfirm,
}) => {
  const [deleting, setDeleting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [relationCounts, setRelationCounts] = useState<LessonRelationCounts | null>(null);
  const [loadingRelations, setLoadingRelations] = useState<boolean>(false);

  useEffect(() => {
    if (!target) {
      setRelationCounts(null);
      setError(null);
      setDeleting(false);
      return;
    }

    setError(null);
    setDeleting(false);

    if (target.type === 'lesson') {
      let active = true;
      setLoadingRelations(true);
      fetchLessonRelationCounts(target.lesson.id, userId)
        .then((counts) => {
          if (active) setRelationCounts(counts);
        })
        .catch(() => {
          if (active) setRelationCounts(null);
        })
        .finally(() => {
          if (active) setLoadingRelations(false);
        });
      return () => {
        active = false;
      };
    } else {
      setRelationCounts(null);
      setLoadingRelations(false);
    }
  }, [target, userId]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, deleting, onClose]);

  if (!target) return null;

  const isLesson = target.type === 'lesson';
  const itemName = isLesson ? target.lesson.title : target.course.title;
  const totalRelations = relationCounts
    ? relationCounts.studySessions + relationCounts.schedules + relationCounts.deadlines
    : 0;

  const handleConfirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
      setDeleting(false);
    }
  };

  return (
    <div
      className="vlt-cd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div className="vlt-cd-modal">
        <div className="vlt-cd-modal-header">
          <div className="vlt-cd-modal-title-wrap">
            <div className="vlt-cd-modal-icon vlt-cd-modal-icon-danger" aria-hidden="true">
              <Trash2 size={18} />
            </div>
            <div>
              <h3 id="delete-confirm-modal-title" className="vlt-cd-modal-title">
                {isLesson ? 'Hapus Lesson Ini?' : 'Hapus Course Ini?'}
              </h3>
              <span className="vlt-cd-modal-subtitle">
                Tindakan ini tidak dapat dibatalkan.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="vlt-cd-icon-btn"
            aria-label="Tutup dialog konfirmasi hapus"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="vlt-cd-modal-body">
          {error && (
            <div className="vlt-cd-feedback vlt-cd-feedback-error" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </span>
            </div>
          )}

          <p style={{ fontSize: '0.875rem', color: 'var(--text-primary)', margin: 0, lineHeight: 1.6 }}>
            Kamu akan menghapus {isLesson ? 'lesson' : 'course'}{' '}
            <strong>&ldquo;{itemName}&rdquo;</strong>
            {!isLesson && target.course.totalLessons > 0
              ? ` beserta seluruh ${target.course.totalLessons} lesson di dalamnya.`
              : '.'}
          </p>

          {isLesson && loadingRelations && (
            <div className="vlt-cd-readonly-box">
              Memeriksa keterkaitan sesi fokus, jadwal, dan deadline...
            </div>
          )}

          {isLesson && !loadingRelations && relationCounts && totalRelations > 0 && (
            <div className="vlt-cd-impact-box">
              <strong>Data terkait yang ditemukan:</strong>
              <div>
                {relationCounts.studySessions} sesi fokus, {relationCounts.schedules} jadwal, dan{' '}
                {relationCounts.deadlines} deadline terhubung ke lesson ini.
              </div>
              <div>
                Sesuai aturan VLT, riwayat sesi fokus, jadwal, dan deadline tersebut tetap disimpan (relasi ke lesson akan dilepas secara aman tanpa referensi rusak).
              </div>
            </div>
          )}

          <div className="vlt-cd-readonly-box" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <ShieldCheck size={16} style={{ color: 'var(--accent-emerald)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              Riwayat waktu fokus Pomodoro dan data analitik historis tidak akan ikut terhapus.
            </span>
          </div>
        </div>

        <div className="vlt-cd-modal-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="vlt-cd-action-btn vlt-btn-secondary"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            className="vlt-cd-action-btn vlt-cd-btn-danger-solid"
          >
            {deleting ? 'Menghapus...' : isLesson ? 'Ya, Hapus Lesson' : 'Ya, Hapus Course'}
          </button>
        </div>
      </div>
    </div>
  );
};
