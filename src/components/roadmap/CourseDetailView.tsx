import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  BookOpen,
  ExternalLink,
  Upload,
  Trash2,
  AlertTriangle,
  Layers,
  ListTree,
  Pencil,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import {
  fetchCourseDetails,
  updateLessonStatus,
  deleteCourse,
  deleteLesson,
  reorderCourseLessons,
} from '../../lib/roadmap/service';
import { courseToRoadmapFile } from '../../lib/roadmap/aiService';
import { calculateProgressPercentage } from '../../lib/roadmap/merger';
import type { EnrichedCourse, EnrichedLesson, RoadmapFileV1 } from '../../lib/roadmap/types';
import type { LessonStatus } from '../../types';
import {
  EditCourseModal,
  EditLessonModal,
  DeleteConfirmModal,
  type DeleteTarget,
} from './CourseManageModals';
import './course-detail.css';

interface CourseDetailViewProps {
  courseId: string;
  userId: string;
  onBack: () => void;
  onOpenImport: () => void;
  onOpenExpandWithAI: (initialDraft: RoadmapFileV1) => void;
  onCourseDeleted: () => void;
  onCourseUpdated?: () => void;
}

export const CourseDetailView: React.FC<CourseDetailViewProps> = ({
  courseId,
  userId,
  onBack,
  onOpenImport,
  onOpenExpandWithAI,
  onCourseDeleted,
  onCourseUpdated,
}) => {
  const [course, setCourse] = useState<EnrichedCourse | null>(null);
  const [lessons, setLessons] = useState<EnrichedLesson[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | LessonStatus>('ALL');
  const [updatingLessonId, setUpdatingLessonId] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState<boolean>(false);

  // Stage B management modals & feedback
  const [isEditCourseOpen, setIsEditCourseOpen] = useState<boolean>(false);
  const [editingLesson, setEditingLesson] = useState<EnrichedLesson | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCourseDetails(courseId, userId);
      setCourse(data.course);
      setLessons(data.lessons);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail course.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [courseId, userId]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
  };

  const handleStatusChange = async (lessonId: string, newStatus: LessonStatus) => {
    setUpdatingLessonId(lessonId);
    setFeedback(null);
    try {
      await updateLessonStatus(lessonId, newStatus, userId);

      setLessons((prev) => {
        const updated = prev.map((l) => (l.id === lessonId ? { ...l, status: newStatus } : l));
        const total = updated.length;
        const completed = updated.filter((l) => l.status === 'completed').length;
        setCourse((cur) =>
          cur
            ? {
                ...cur,
                totalLessons: total,
                completedLessons: completed,
                progressPercentage: calculateProgressPercentage(total, completed),
              }
            : cur
        );
        return updated;
      });
      onCourseUpdated?.();
    } catch (err) {
      showFeedback(
        'error',
        `Gagal mengubah status lesson: ${err instanceof Error ? err.message : 'Kesalahan jaringan'}`
      );
    } finally {
      setUpdatingLessonId(null);
    }
  };

  const handleCourseSaved = (updated: { title: string; description: string | null; updatedAt: string }) => {
    setCourse((prev) =>
      prev
        ? {
            ...prev,
            title: updated.title,
            description: updated.description,
            updatedAt: updated.updatedAt,
          }
        : prev
    );
    showFeedback('success', 'Detail course berhasil diperbarui.');
    onCourseUpdated?.();
  };

  const handleLessonSaved = (
    lessonId: string,
    updated: { title: string; referenceUrl: string | null; updatedAt: string }
  ) => {
    setLessons((prev) =>
      prev.map((l) =>
        l.id === lessonId
          ? {
              ...l,
              title: updated.title,
              referenceUrl: updated.referenceUrl,
              updatedAt: updated.updatedAt,
            }
          : l
      )
    );
    showFeedback('success', 'Detail lesson berhasil diperbarui.');
  };

  const handleMoveLesson = async (index: number, direction: 'up' | 'down') => {
    if (!course || isReordering) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;

    const previousLessons = lessons;
    const reordered = [...lessons];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const normalized = reordered.map((l, idx) => ({
      ...l,
      orderIndex: idx + 1,
    }));

    setLessons(normalized);
    setIsReordering(true);
    setFeedback(null);

    try {
      await reorderCourseLessons(
        course.id,
        userId,
        normalized.map((l) => l.id)
      );
    } catch (err) {
      setLessons(previousLessons);
      showFeedback(
        'error',
        `Gagal menyimpan urutan lesson: ${err instanceof Error ? err.message : 'Kesalahan jaringan'}`
      );
    } finally {
      setIsReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !course) return;

    if (deleteTarget.type === 'course') {
      await deleteCourse(course.id, userId);
      onCourseDeleted();
      return;
    }

    const remaining = lessons
      .filter((l) => l.id !== deleteTarget.lesson.id)
      .map((l, idx) => ({ ...l, orderIndex: idx + 1 }));

    await deleteLesson(
      deleteTarget.lesson.id,
      course.id,
      userId,
      remaining.map((l) => l.id)
    );

    setLessons(remaining);
    const total = remaining.length;
    const completed = remaining.filter((l) => l.status === 'completed').length;
    setCourse((prev) =>
      prev
        ? {
            ...prev,
            totalLessons: total,
            completedLessons: completed,
            progressPercentage: calculateProgressPercentage(total, completed),
          }
        : prev
    );
    showFeedback('success', `Lesson "${deleteTarget.lesson.title}" berhasil dihapus.`);
    onCourseUpdated?.();
  };

  const filteredLessons = lessons.filter((l) => {
    if (statusFilter === 'ALL') return true;
    return l.status === statusFilter;
  });

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 20px', gap: 12 }}>
        <div className="status-dot-pulse" style={{ width: 14, height: 14 }} />
        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Memuat detail course...</span>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <button type="button" onClick={onBack} className="vlt-cd-action-btn vlt-btn-secondary" style={{ width: 'fit-content' }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Kembali ke Semua Course</span>
        </button>
        <div className="vlt-cd-feedback vlt-cd-feedback-error" role="alert">
          <span>{error || 'Course tidak ditemukan.'}</span>
        </div>
      </div>
    );
  }

  const isCompleted = course.totalLessons > 0 && course.completedLessons === course.totalLessons;
  const canReorder = statusFilter === 'ALL' && lessons.length > 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Navigation & Management Actions */}
      <div className="vlt-cd-top-bar">
        <button
          type="button"
          onClick={onBack}
          className="vlt-cd-action-btn vlt-btn-secondary"
          style={{ width: 'fit-content' }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Semua Course</span>
        </button>

        <div className="vlt-cd-actions-row">
          <button
            type="button"
            onClick={() => onOpenExpandWithAI(courseToRoadmapFile(course, lessons))}
            className="vlt-cd-action-btn vlt-btn-primary"
            title="Tambahkan atau perbarui lesson pada course ini dengan bantuan AI"
          >
            <ListTree size={15} aria-hidden="true" />
            <span>Kembangkan dengan AI</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEditCourseOpen(true)}
            className="vlt-cd-action-btn vlt-btn-secondary"
            title="Ubah judul atau deskripsi course ini"
          >
            <Pencil size={15} aria-hidden="true" />
            <span>Edit Course</span>
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="vlt-cd-action-btn vlt-btn-secondary"
            title="Impor ulang file JSON untuk memperbarui course ini"
          >
            <Upload size={15} aria-hidden="true" />
            <span>Impor Ulang</span>
          </button>

          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'course', course })}
            className="vlt-cd-action-btn vlt-cd-btn-danger-outline"
            title="Hapus course ini beserta lesson di dalamnya"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Hapus Course</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {feedback && (
        <div
          className={`vlt-cd-feedback ${
            feedback.type === 'success' ? 'vlt-cd-feedback-success' : 'vlt-cd-feedback-error'
          }`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="vlt-cd-icon-btn"
            style={{ minWidth: 32, minHeight: 32, border: 'none', background: 'transparent' }}
            aria-label="Tutup notifikasi"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Course Header Banner */}
      <Card style={{ background: 'linear-gradient(135deg, var(--bg-surface) 0%, var(--bg-subtle) 100%)', padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <Badge variant={isCompleted ? 'emerald' : 'primary'}>
            {isCompleted ? 'Course Selesai' : 'Roadmap Aktif'}
          </Badge>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            ID: {course.stableId}
          </span>
        </div>

        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 8, color: 'var(--text-primary)' }}>
          {course.title}
        </h2>
        <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 840, marginBottom: 24 }}>
          {course.description || 'Belum ada deskripsi course. Klik Edit Course untuk menambahkan ringkasan.'}
        </p>

        {/* Big Progress Section */}
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px 20px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={18} style={{ color: 'var(--primary)' }} aria-hidden="true" />
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Progres Pembelajaran
              </span>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                ({course.completedLessons} dari {course.totalLessons} lesson selesai)
              </span>
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: isCompleted ? 'var(--accent-emerald)' : 'var(--primary)' }}>
              {course.progressPercentage}%
            </div>
          </div>

          <div style={{
            height: 10,
            width: '100%',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-full)',
            overflow: 'hidden',
          }}>
            <div style={{
              height: '100%',
              width: `${course.progressPercentage}%`,
              background: isCompleted ? 'var(--accent-emerald)' : 'linear-gradient(90deg, #4F46E5 0%, #06B6D4 100%)',
              transition: 'width var(--transition-normal)',
            }} />
          </div>
        </div>
      </Card>

      {/* Filter Tabs & Lesson Hint */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`vlt-btn vlt-btn-sm ${statusFilter === 'ALL' ? 'vlt-btn-primary' : 'vlt-btn-secondary'}`}
          >
            Semua ({lessons.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('not_started')}
            className={`vlt-btn vlt-btn-sm ${statusFilter === 'not_started' ? 'vlt-btn-primary' : 'vlt-btn-secondary'}`}
          >
            Belum dimulai ({lessons.filter((l) => l.status === 'not_started').length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('in_progress')}
            className={`vlt-btn vlt-btn-sm ${statusFilter === 'in_progress' ? 'vlt-btn-primary' : 'vlt-btn-secondary'}`}
          >
            Sedang dipelajari ({lessons.filter((l) => l.status === 'in_progress').length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('completed')}
            className={`vlt-btn vlt-btn-sm ${statusFilter === 'completed' ? 'vlt-btn-primary' : 'vlt-btn-secondary'}`}
          >
            Selesai ({lessons.filter((l) => l.status === 'completed').length})
          </button>
        </div>

        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {statusFilter === 'ALL'
            ? 'Gunakan tombol panah untuk mengatur urutan, atau ikon pensil untuk edit judul & link referensi.'
            : 'Pilih tab "Semua" untuk mengubah urutan lesson.'}
        </span>
      </div>

      {/* Lessons List */}
      {lessons.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} />}
          title="Belum ada lesson di course ini"
          description="Gunakan Kembangkan dengan AI atau Impor Ulang JSON untuk menambahkan daftar lesson ke course ini."
          action={{
            label: 'Kembangkan dengan AI',
            onClick: () => onOpenExpandWithAI(courseToRoadmapFile(course, lessons)),
          }}
        />
      ) : filteredLessons.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} />}
          title="Tidak ada lesson pada filter ini"
          description="Pilih tab filter lain untuk melihat daftar materi pembelajaran Anda."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredLessons.map((lesson, visibleIndex) => {
            const isUpdating = updatingLessonId === lesson.id;

            return (
              <Card key={lesson.id} style={{ padding: '14px 18px' }}>
                <div className="vlt-cd-lesson-row">
                  {/* Left: Order, Title, Reference URL, Missing badge */}
                  <div className="vlt-cd-lesson-left">
                    <div className="vlt-cd-lesson-order">{lesson.orderIndex}</div>

                    <div className="vlt-cd-lesson-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h4 className="vlt-cd-lesson-title">{lesson.title}</h4>

                        {lesson.isMissingFromSource && (
                          <Badge variant="amber" icon={<AlertTriangle size={11} />}>
                            Tidak di file sumber baru
                          </Badge>
                        )}
                      </div>

                      <div className="vlt-cd-lesson-meta">
                        <span style={{ fontFamily: 'var(--font-mono)' }}>ID: {lesson.stableId}</span>
                        {lesson.referenceUrl && (
                          <a
                            href={lesson.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--primary)' }}
                          >
                            <span>Referensi Materi</span>
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Reorder, Edit, Delete, Status Selector */}
                  <div className="vlt-cd-lesson-right">
                    <div className="vlt-cd-lesson-controls">
                      {canReorder && (
                        <>
                          <button
                            type="button"
                            disabled={isReordering || visibleIndex === 0}
                            onClick={() => handleMoveLesson(visibleIndex, 'up')}
                            className="vlt-cd-icon-btn"
                            aria-label={`Pindahkan lesson ${lesson.title} ke atas`}
                            title="Pindahkan ke atas"
                          >
                            <ArrowUp size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isReordering || visibleIndex === lessons.length - 1}
                            onClick={() => handleMoveLesson(visibleIndex, 'down')}
                            className="vlt-cd-icon-btn"
                            aria-label={`Pindahkan lesson ${lesson.title} ke bawah`}
                            title="Pindahkan ke bawah"
                          >
                            <ArrowDown size={15} aria-hidden="true" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={isUpdating || isReordering}
                        onClick={() => setEditingLesson(lesson)}
                        className="vlt-cd-icon-btn"
                        aria-label={`Edit lesson ${lesson.title}`}
                        title="Edit judul & link referensi"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating || isReordering}
                        onClick={() => setDeleteTarget({ type: 'lesson', lesson })}
                        className="vlt-cd-icon-btn vlt-cd-icon-btn-danger"
                        aria-label={`Hapus lesson ${lesson.title}`}
                        title="Hapus lesson"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>

                    <select
                      aria-label={`Status lesson ${lesson.title}`}
                      value={lesson.status}
                      disabled={isUpdating}
                      onChange={(e) => handleStatusChange(lesson.id, e.target.value as LessonStatus)}
                      className="vlt-cd-status-select"
                      style={{
                        background:
                          lesson.status === 'completed'
                            ? 'var(--accent-emerald-subtle)'
                            : lesson.status === 'in_progress'
                              ? 'var(--primary-subtle)'
                              : 'var(--bg-surface)',
                        color:
                          lesson.status === 'completed'
                            ? 'var(--accent-emerald-text)'
                            : lesson.status === 'in_progress'
                              ? 'var(--primary-text)'
                              : 'var(--text-primary)',
                      }}
                      title="Ubah status lesson ini"
                    >
                      <option value="not_started">Belum dimulai</option>
                      <option value="in_progress">Sedang dipelajari</option>
                      <option value="completed">Selesai</option>
                    </select>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Stage B Modals */}
      <EditCourseModal
        isOpen={isEditCourseOpen}
        course={course}
        userId={userId}
        onClose={() => setIsEditCourseOpen(false)}
        onSaved={handleCourseSaved}
      />

      <EditLessonModal
        lesson={editingLesson}
        userId={userId}
        onClose={() => setEditingLesson(null)}
        onSaved={handleLessonSaved}
      />

      <DeleteConfirmModal
        target={deleteTarget}
        userId={userId}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
