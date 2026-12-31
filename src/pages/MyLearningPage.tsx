import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Upload, BookOpen, ListTree, RotateCcw } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { fetchUserCourses } from '../lib/roadmap/service';
import {
  getStoredCourseOrder,
  saveStoredCourseOrder,
  clearStoredCourseOrder,
  sortCoursesWithManualOrder,
} from '../lib/priorities/service';
import type { EnrichedCourse, RoadmapFileV1 } from '../lib/roadmap/types';
import { CourseCard } from '../components/roadmap/CourseCard';
import { CourseDetailView } from '../components/roadmap/CourseDetailView';
import { RoadmapImportModal } from '../components/roadmap/RoadmapImportModal';
import { AIRoadmapModal } from '../components/roadmap/AIRoadmapModal';

interface MyLearningPageProps {
  initialCourseId?: string | null;
  onConsumeInitialCourse?: () => void;
}

export const MyLearningPage: React.FC<MyLearningPageProps> = ({
  initialCourseId = null,
  onConsumeInitialCourse,
}) => {
  const { user } = useAuth();
  const [courses, setCourses] = useState<EnrichedCourse[]>([]);
  const [manualOrderIds, setManualOrderIds] = useState<string[] | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<EnrichedCourse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Drag-and-drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [reorderStatus, setReorderStatus] = useState<string>('');

  // Modal states
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [pendingImportDraft, setPendingImportDraft] = useState<{
    roadmap: RoadmapFileV1;
    sourceLabel: string;
  } | null>(null);
  const [isAIModalOpen, setIsAIModalOpen] = useState<boolean>(false);
  const [aiSessionId, setAiSessionId] = useState<number>(0);
  const [aiExpandDraft, setAiExpandDraft] = useState<RoadmapFileV1 | null>(null);
  const [detailVersion, setDetailVersion] = useState<number>(0);

  const openManualImport = () => {
    setPendingImportDraft(null);
    setIsImportModalOpen(true);
  };

  const openFreshAIGenerator = () => {
    setPendingImportDraft(null);
    setAiExpandDraft(null);
    setAiSessionId((prev) => prev + 1);
    setIsAIModalOpen(true);
  };

  const openExpandCourseWithAI = (courseDraft: RoadmapFileV1) => {
    setPendingImportDraft(null);
    setAiExpandDraft(courseDraft);
    setAiSessionId((prev) => prev + 1);
    setIsAIModalOpen(true);
  };

  const handleAIFinalizeDraft = (roadmap: RoadmapFileV1, sourceLabel: string) => {
    setIsAIModalOpen(false);
    setPendingImportDraft({ roadmap, sourceLabel });
    setIsImportModalOpen(true);
  };

  const handleBackToAIRevision = () => {
    setIsImportModalOpen(false);
    setIsAIModalOpen(true);
  };

  const loadCourses = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const storedOrder = getStoredCourseOrder(user.id);
      setManualOrderIds(storedOrder);

      const data = await fetchUserCourses(user.id);
      setCourses(data);
      setSelectedCourse((prev) => {
        if (!prev) return null;
        return data.find((c) => c.id === prev.id) || null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar course.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (!initialCourseId || courses.length === 0) return;
    const match = courses.find((c) => c.id === initialCourseId);
    if (match) {
      setSelectedCourse(match);
      onConsumeInitialCourse?.();
    }
  }, [initialCourseId, courses, onConsumeInitialCourse]);

  const orderedCourses = useMemo(
    () => sortCoursesWithManualOrder(courses, manualOrderIds),
    [courses, manualOrderIds]
  );

  const commitCourseOrder = useCallback(
    (sourceId: string, targetId: string) => {
      if (!user || sourceId === targetId) return;

      const ids = orderedCourses.map((c) => c.id);
      const fromIndex = ids.indexOf(sourceId);
      const toIndex = ids.indexOf(targetId);
      if (fromIndex < 0 || toIndex < 0) return;

      const nextIds = [...ids];
      const [moved] = nextIds.splice(fromIndex, 1);
      nextIds.splice(toIndex, 0, moved);

      setManualOrderIds(nextIds);
      saveStoredCourseOrder(user.id, nextIds);

      const movedCourse = orderedCourses[fromIndex];
      if (movedCourse) {
        setReorderStatus(`Urutan prioritas ${movedCourse.title} dipindah ke posisi ${toIndex + 1}.`);
      }
    },
    [user, orderedCourses]
  );

  const handleKeyboardMove = (courseId: string, direction: 'prev' | 'next') => {
    const idx = orderedCourses.findIndex((c) => c.id === courseId);
    if (idx < 0) return;
    const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= orderedCourses.length) return;
    commitCourseOrder(courseId, orderedCourses[targetIdx].id);
  };

  const handleResetOrder = () => {
    if (!user) return;
    clearStoredCourseOrder(user.id);
    setManualOrderIds(null);
    setReorderStatus('Urutan course dikembalikan ke urutan awal.');
  };

  // HTML5 Drag Handlers (Desktop)
  const handleDragStart = (courseId: string, e: React.DragEvent<HTMLDivElement>) => {
    setDraggingId(courseId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', courseId);
  };

  const handleDragOver = (courseId: string, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggingId && draggingId !== courseId && dragOverId !== courseId) {
      setDragOverId(courseId);
    }
  };

  const handleDragLeave = (courseId: string) => {
    if (dragOverId === courseId) {
      setDragOverId(null);
    }
  };

  const handleDrop = (targetCourseId: string, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const sourceId = draggingId || e.dataTransfer.getData('text/plain');
    if (sourceId && sourceId !== targetCourseId) {
      commitCourseOrder(sourceId, targetCourseId);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  // Touch Drag Handlers (Mobile & Tablet via grip handle)
  const handleTouchDragStart = (courseId: string, e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setDraggingId(courseId);
    setDragOverId(null);
  };

  const handleTouchDragMove = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (!draggingId) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const cardEl = el?.closest<HTMLElement>('[data-course-id]');
    const targetId = cardEl?.dataset.courseId || null;
    if (targetId && targetId !== draggingId) {
      setDragOverId(targetId);
    } else if (!targetId) {
      setDragOverId(null);
    }
  };

  const handleTouchDragEnd = () => {
    if (draggingId && dragOverId && draggingId !== dragOverId) {
      commitCourseOrder(draggingId, dragOverId);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        role="status"
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)' }}
      >
        {reorderStatus}
      </div>

      {selectedCourse && user ? (
        <CourseDetailView
          key={`${selectedCourse.id}-${detailVersion}`}
          courseId={selectedCourse.id}
          userId={user.id}
          onBack={() => setSelectedCourse(null)}
          onOpenImport={openManualImport}
          onOpenExpandWithAI={openExpandCourseWithAI}
          onCourseDeleted={() => {
            setSelectedCourse(null);
            loadCourses();
          }}
          onCourseUpdated={() => loadCourses()}
        />
      ) : (
        <>
          {/* Clean Page Header */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>My Learning</h1>
              {!loading && (
                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                  {orderedCourses.length} course
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              {manualOrderIds && orderedCourses.length > 1 && (
                <button
                  type="button"
                  onClick={handleResetOrder}
                  className="vlt-btn vlt-btn-subtle vlt-btn-sm"
                  title="Kembalikan urutan course ke bawaan"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset Urutan</span>
                </button>
              )}
              <button
                type="button"
                onClick={openFreshAIGenerator}
                className="vlt-btn vlt-btn-primary"
              >
                <ListTree size={16} aria-hidden="true" />
                <span>Susun dengan AI</span>
              </button>
              <button
                type="button"
                onClick={openManualImport}
                className="vlt-btn vlt-btn-secondary"
              >
                <Upload size={16} aria-hidden="true" />
                <span>Impor JSON</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                background: 'var(--accent-rose-subtle)',
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                color: 'var(--accent-rose-text)',
                fontSize: '0.875rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <span>{error}</span>
              <button type="button" onClick={loadCourses} className="vlt-btn vlt-btn-secondary vlt-btn-sm">
                Coba Lagi
              </button>
            </div>
          )}

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px 20px', gap: 12 }}>
              <div className="vlt-loading-ring" aria-hidden="true" />
              <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                Memuat daftar course...
              </span>
            </div>
          ) : orderedCourses.length === 0 ? (
            <div className="vlt-card" style={{ padding: 28 }}>
              <EmptyState
                icon={<BookOpen size={22} />}
                title="Belum ada course tersimpan"
                description="Susun roadmap baru dengan bantuan AI atau impor file JSON roadmap untuk mulai melacak progres belajar."
                action={{
                  label: 'Susun dengan AI',
                  onClick: openFreshAIGenerator,
                }}
              />
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
              gap: 18,
            }}>
              {orderedCourses.map((course, idx) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  index={idx}
                  totalCount={orderedCourses.length}
                  isDragging={draggingId === course.id}
                  isDragOver={dragOverId === course.id}
                  onSelect={(c) => setSelectedCourse(c)}
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onDragEnd={handleDragEnd}
                  onTouchDragStart={handleTouchDragStart}
                  onTouchDragMove={handleTouchDragMove}
                  onTouchDragEnd={handleTouchDragEnd}
                  onKeyboardMove={handleKeyboardMove}
                />
              ))}
            </div>
          )}
        </>
      )}

      {user && (
        <>
          <AIRoadmapModal
            isOpen={isAIModalOpen}
            sessionId={aiSessionId}
            onClose={() => setIsAIModalOpen(false)}
            initialCourseDraft={aiExpandDraft}
            onFinalizeDraft={handleAIFinalizeDraft}
          />
          <RoadmapImportModal
            isOpen={isImportModalOpen}
            onClose={() => {
              setIsImportModalOpen(false);
              setPendingImportDraft(null);
            }}
            userId={user.id}
            initialRoadmapData={pendingImportDraft?.roadmap ?? null}
            initialSourceLabel={pendingImportDraft?.sourceLabel}
            onBackToSource={pendingImportDraft ? handleBackToAIRevision : undefined}
            onSuccess={() => {
              setPendingImportDraft(null);
              setAiExpandDraft(null);
              loadCourses();
              setDetailVersion((v) => v + 1);
            }}
          />
        </>
      )}
    </div>
  );
};
