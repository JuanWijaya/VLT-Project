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

  const [isEditCourseOpen, setIsEditCourseOpen] = useState<boolean>(false);
  const [editingLesson, setEditingLesson] = useState<EnrichedLesson | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchCourseDetails(courseId, userId)
      .then((data) => {
        if (!active) return;
        setCourse(data.course);
        setLessons(data.lessons);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat detail course.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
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
    showFeedback('success', 'Detail course diperbarui.');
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
    showFeedback('success', 'Detail lesson diperbarui.');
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
    showFeedback('success', `Lesson "${deleteTarget.lesson.title}" dihapus.`);
    onCourseUpdated?.();
  };

  const filteredLessons = lessons.filter((l) => {
    if (statusFilter === 'ALL') return true;
    return l.status === statusFilter;
  });

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px 20px', gap: 12 }}>
        <div className="vlt-loading-ring" aria-hidden="true" />
        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Memuat detail course...</span>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <button type="button" onClick={onBack} className="vlt-cd-action-btn vlt-btn-secondary" style={{ width: 'fit-content' }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Semua Course</span>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Bar */}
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
          >
            <ListTree size={15} aria-hidden="true" />
            <span>Kembangkan AI</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEditCourseOpen(true)}
            className="vlt-cd-action-btn vlt-btn-secondary"
          >
            <Pencil size={15} aria-hidden="true" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="vlt-cd-action-btn vlt-btn-secondary"
          >
            <Upload size={15} aria-hidden="true" />
            <span>Impor Ulang</span>
          </button>

          <button
            type="button"
            onClick={() => setDeleteTarget({ type: 'course', course })}
            className="vlt-cd-action-btn vlt-cd-btn-danger-outline"
            aria-label="Hapus course"
            title="Hapus course"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Hapus</span>
          </button>
        </div>
      </div>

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

      {/* Clean Course Summary Card (flat, no gradient, no nested box) */}
      <Card style={{ padding: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: course.description ? 8 : 0 }}>
              {course.title}
            </h1>
            {course.description && (
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.55, maxWidth: 760 }}>
                {course.description}
              </p>
            )}
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div
              className="tabular-nums"
              style={{
                fontSize: '1.65rem',
                fontWeight: 800,
                color: isCompleted ? 'var(--accent-emerald)' : 'var(--primary)',
                lineHeight: 1.1,
              }}
            >
              {course.progressPercentage}%
            </div>
            <div className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
              {course.completedLessons} / {course.totalLessons} lesson
            </div>
          </div>
        </div>

        <div
          style={{
            height: 8,
            width: '100%',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-full)',
            overflow: 'hidden',
            marginTop: 18,
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${course.progressPercentage}%`,
              background: isCompleted ? 'var(--accent-emerald)' : 'var(--primary)',
              borderRadius: 'var(--radius-full)',
              transition: 'width var(--transition-normal)',
            }}
          />
        </div>
      </Card>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {(
          [
            { id: 'ALL', label: `Semua (${lessons.length})` },
            { id: 'not_started', label: `Belum mulai (${lessons.filter((l) => l.status === 'not_started').length})` },
            { id: 'in_progress', label: `Berjalan (${lessons.filter((l) => l.status === 'in_progress').length})` },
            { id: 'completed', label: `Selesai (${lessons.filter((l) => l.status === 'completed').length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`vlt-btn vlt-btn-sm ${statusFilter === tab.id ? 'vlt-btn-primary' : 'vlt-btn-secondary'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lessons Unified Card List */}
      {lessons.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BookOpen size={22} />}
            title="Belum ada lesson di course ini"
            description="Gunakan Kembangkan AI atau Impor Ulang JSON untuk menambahkan lesson."
            action={{
              label: 'Kembangkan AI',
              onClick: () => onOpenExpandWithAI(courseToRoadmapFile(course, lessons)),
            }}
          />
        </Card>
      ) : filteredLessons.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon={<BookOpen size={20} />}
            title="Tidak ada lesson di filter ini"
            description="Pilih status lain untuk melihat daftar materi."
          />
        </Card>
      ) : (
        <Card style={{ padding: '6px 20px' }}>
          <div className="vlt-cd-lesson-list">
            {filteredLessons.map((lesson, visibleIndex) => {
              const isUpdating = updatingLessonId === lesson.id;

              return (
                <div key={lesson.id} className="vlt-cd-lesson-item">
                  <div className="vlt-cd-lesson-row">
                    <div className="vlt-cd-lesson-left">
                      <div className="vlt-cd-lesson-order tabular-nums">{lesson.orderIndex}</div>

                      <div className="vlt-cd-lesson-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h3 className="vlt-cd-lesson-title">{lesson.title}</h3>
                          {lesson.isMissingFromSource && (
                            <Badge variant="amber" icon={<AlertTriangle size={11} />}>
                              Tidak di sumber baru
                            </Badge>
                          )}
                        </div>

                        {lesson.referenceUrl && (
                          <div className="vlt-cd-lesson-meta">
                            <a
                              href={lesson.referenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--primary)', fontWeight: 600 }}
                            >
                              <span>Buka referensi</span>
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="vlt-cd-lesson-right">
                      <div className="vlt-cd-lesson-controls">
                        {canReorder && (
                          <>
                            <button
                              type="button"
                              disabled={isReordering || visibleIndex === 0}
                              onClick={() => handleMoveLesson(visibleIndex, 'up')}
                              className="vlt-cd-icon-btn"
                              aria-label={`Pindahkan ${lesson.title} ke atas`}
                              title="Pindahkan ke atas"
                            >
                              <ArrowUp size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={isReordering || visibleIndex === lessons.length - 1}
                              onClick={() => handleMoveLesson(visibleIndex, 'down')}
                              className="vlt-cd-icon-btn"
                              aria-label={`Pindahkan ${lesson.title} ke bawah`}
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
                          title="Edit lesson"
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
                                : 'var(--bg-subtle)',
                          color:
                            lesson.status === 'completed'
                              ? 'var(--accent-emerald-text)'
                              : lesson.status === 'in_progress'
                                ? 'var(--primary-text)'
                                : 'var(--text-primary)',
                        }}
                      >
                        <option value="not_started">Belum mulai</option>
                        <option value="in_progress">Sedang dipelajari</option>
                        <option value="completed">Selesai</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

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
