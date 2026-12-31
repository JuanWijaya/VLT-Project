import React from 'react';
import { GripVertical } from 'lucide-react';
import type { EnrichedCourse } from '../../lib/roadmap/types';
import './course-card.css';

interface CourseCardProps {
  course: EnrichedCourse;
  index: number;
  totalCount: number;
  isDragging?: boolean;
  isDragOver?: boolean;
  onSelect: (course: EnrichedCourse) => void;
  onDragStart?: (courseId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (courseId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (courseId: string) => void;
  onDrop?: (courseId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  onTouchDragStart?: (courseId: string, e: React.TouchEvent<HTMLButtonElement>) => void;
  onTouchDragMove?: (e: React.TouchEvent<HTMLButtonElement>) => void;
  onTouchDragEnd?: () => void;
  onKeyboardMove?: (courseId: string, direction: 'prev' | 'next') => void;
}

export const CourseCard: React.FC<CourseCardProps> = ({
  course,
  index,
  totalCount,
  isDragging = false,
  isDragOver = false,
  onSelect,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onTouchDragStart,
  onTouchDragMove,
  onTouchDragEnd,
  onKeyboardMove,
}) => {
  const isCompleted = course.totalLessons > 0 && course.completedLessons === course.totalLessons;
  const canReorder = totalCount > 1;

  const handleGripKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!onKeyboardMove || !canReorder) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      onKeyboardMove(course.id, 'prev');
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      onKeyboardMove(course.id, 'next');
    }
  };

  return (
    <div
      data-course-id={course.id}
      draggable={canReorder}
      onDragStart={(e) => onDragStart?.(course.id, e)}
      onDragOver={(e) => onDragOver?.(course.id, e)}
      onDragLeave={() => onDragLeave?.(course.id)}
      onDrop={(e) => onDrop?.(course.id, e)}
      onDragEnd={() => onDragEnd?.()}
      className={`vlt-card vlt-card-hover vlt-course-card ${isDragging ? 'is-dragging' : ''} ${
        isDragOver ? 'is-drag-over' : ''
      }`}
    >
      {/* Top Bar: Drag Handle + Percentage */}
      <div className="vlt-course-card-top">
        {canReorder ? (
          <button
            type="button"
            className="vlt-course-drag-handle"
            aria-label={`Atur urutan prioritas ${course.title} (posisi ${index + 1} dari ${totalCount}). Seret atau tekan tombol panah.`}
            title="Seret untuk atur prioritas (atau tekan tombol panah)"
            onKeyDown={handleGripKeyDown}
            onTouchStart={(e) => onTouchDragStart?.(course.id, e)}
            onTouchMove={(e) => onTouchDragMove?.(e)}
            onTouchEnd={() => onTouchDragEnd?.()}
          >
            <GripVertical size={16} aria-hidden="true" />
            <span className="vlt-course-rank">#{index + 1}</span>
          </button>
        ) : (
          <span className="vlt-course-rank" style={{ paddingLeft: 10, color: 'var(--text-tertiary)' }}>
            #1
          </span>
        )}

        <span className={`vlt-course-pct tabular-nums ${isCompleted ? 'is-completed' : ''}`}>
          {course.progressPercentage}%
        </span>
      </div>

      {/* Main Clickable Area */}
      <button
        type="button"
        onClick={() => onSelect(course)}
        className="vlt-course-card-body"
      >
        <div style={{ flex: 1, width: '100%' }}>
          <h3 className="vlt-course-title">{course.title}</h3>
          {course.description && <p className="vlt-course-desc">{course.description}</p>}
        </div>

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              height: 7,
              width: '100%',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-full)',
              overflow: 'hidden',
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

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.78rem',
              color: 'var(--text-tertiary)',
            }}
          >
            <span className="tabular-nums">
              {course.completedLessons}/{course.totalLessons} lesson selesai
            </span>
            <span style={{ fontWeight: 600, color: isCompleted ? 'var(--accent-emerald-text)' : 'var(--primary)' }}>
              {isCompleted ? 'Selesai' : 'Buka'}
            </span>
          </div>
        </div>
      </button>
    </div>
  );
};
