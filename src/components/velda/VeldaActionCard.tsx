import React from 'react';
import {
  CalendarDays,
  Target,
  ListTree,
  CheckSquare,
  Check,
  Clock,
  BookOpen,
  ExternalLink,
  Download,
  AlertCircle,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { downloadRoadmapJson } from '../../lib/roadmap/aiService';
import type { LessonStatus, NavPage } from '../../types';
import type { VeldaActionCardItem } from '../../types/velda';

interface VeldaActionCardProps {
  card: VeldaActionCardItem;
  onConfirm: (cardId: string) => void;
  onCancel: (cardId: string) => void;
  onNavigate: (page: NavPage) => void;
  onOpenCourse: (courseId: string) => void;
}

const STATUS_LABELS: Record<LessonStatus, string> = {
  not_started: 'Belum dimulai',
  in_progress: 'Sedang dipelajari',
  completed: 'Selesai',
};

function formatDateReadable(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateKey;
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  return dateObj.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const VeldaActionCard: React.FC<VeldaActionCardProps> = ({
  card,
  onConfirm,
  onCancel,
  onNavigate,
  onOpenCourse,
}) => {
  const { action, status } = card;
  const isBusy = status === 'confirming';
  const canAct = status === 'pending' || status === 'error';

  const headerMeta = (() => {
    switch (action.type) {
      case 'create_schedule':
        return {
          icon: <CalendarDays size={15} style={{ color: 'var(--primary)' }} aria-hidden="true" />,
          label: 'Jadwal Calendar',
        };
      case 'create_deadline':
        return {
          icon: <Target size={15} style={{ color: 'var(--accent-rose)' }} aria-hidden="true" />,
          label: 'Deadline Calendar',
        };
      case 'propose_roadmap':
        return {
          icon: <ListTree size={15} style={{ color: 'var(--primary)' }} aria-hidden="true" />,
          label: action.isUpdateExistingCourse ? 'Pembaruan Course' : 'Roadmap Course Baru',
        };
      case 'update_lesson_status':
        return {
          icon: <CheckSquare size={15} style={{ color: 'var(--accent-emerald)' }} aria-hidden="true" />,
          label: 'Status Lesson',
        };
    }
  })();

  const statusBadge = (() => {
    if (status === 'confirmed') return <Badge variant="emerald">Tersimpan</Badge>;
    if (status === 'cancelled') return <Badge variant="subtle">Dibatalkan</Badge>;
    if (status === 'confirming') return <Badge variant="primary">Menyimpan...</Badge>;
    if (status === 'error') return <Badge variant="rose">Gagal</Badge>;
    return <Badge variant="amber">Perlu konfirmasi</Badge>;
  })();

  return (
    <div
      className={`velda-action-card ${
        status === 'confirmed' ? 'is-confirmed' : status === 'cancelled' ? 'is-cancelled' : ''
      }`}
    >
      <div className="velda-action-top">
        <span className="velda-action-kind">
          {headerMeta.icon}
          <span>{headerMeta.label}</span>
        </span>
        {statusBadge}
      </div>

      {action.type === 'create_schedule' && (
        <>
          <h4 className="velda-action-title">{action.title}</h4>
          {action.description && <p className="velda-action-desc">{action.description}</p>}
          <div className="velda-meta-list">
            <span className="velda-meta-chip">
              <CalendarDays size={14} aria-hidden="true" />
              <span>{formatDateReadable(action.date)}</span>
            </span>
            <span className="velda-meta-chip">
              <Clock size={14} aria-hidden="true" />
              <span>
                {action.startTime} - {action.endTime}
              </span>
            </span>
            {action.courseTitle && (
              <span className="velda-meta-chip">
                <BookOpen size={14} aria-hidden="true" />
                <span>
                  {action.courseTitle}
                  {action.lessonTitle ? `: ${action.lessonTitle}` : ''}
                </span>
              </span>
            )}
          </div>
        </>
      )}

      {action.type === 'create_deadline' && (
        <>
          <h4 className="velda-action-title">{action.title}</h4>
          {action.description && <p className="velda-action-desc">{action.description}</p>}
          <div className="velda-meta-list">
            <span className="velda-meta-chip">
              <Target size={14} aria-hidden="true" />
              <span>
                {formatDateReadable(action.dueDate)}, {action.dueTime}
              </span>
            </span>
            {action.courseTitle && (
              <span className="velda-meta-chip">
                <BookOpen size={14} aria-hidden="true" />
                <span>
                  {action.courseTitle}
                  {action.lessonTitle ? `: ${action.lessonTitle}` : ''}
                </span>
              </span>
            )}
          </div>
        </>
      )}

      {action.type === 'propose_roadmap' && (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <h4 className="velda-action-title">{action.roadmap.course.title}</h4>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
              {action.roadmap.lessons.length} lesson
            </span>
          </div>
          {action.roadmap.course.description && (
            <p className="velda-action-desc">{action.roadmap.course.description}</p>
          )}
          <div className="velda-roadmap-list" aria-label="Daftar lesson yang diusulkan">
            {action.roadmap.lessons.map((lesson) => (
              <div key={lesson.id} className="velda-roadmap-item">
                <span className="velda-roadmap-num">{lesson.order}.</span>
                <span>{lesson.title}</span>
              </div>
            ))}
          </div>
          {canAct && (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              Balas di chat jika masih ingin mengubah daftar lesson sebelum disimpan.
            </span>
          )}
        </>
      )}

      {action.type === 'update_lesson_status' && (
        <div className="velda-status-list">
          {action.updates.map((item) => (
            <div key={item.lessonId} className="velda-status-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                  {item.lessonTitle}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  {item.courseTitle}
                </div>
              </div>
              <Badge
                variant={
                  item.newStatus === 'completed'
                    ? 'emerald'
                    : item.newStatus === 'in_progress'
                      ? 'primary'
                      : 'subtle'
                }
              >
                {STATUS_LABELS[item.newStatus]}
              </Badge>
            </div>
          ))}
        </div>
      )}

      {status === 'error' && card.errorMessage && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: 'var(--accent-rose-text)',
            background: 'var(--accent-rose-subtle)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.8125rem',
          }}
        >
          <AlertCircle size={15} aria-hidden="true" />
          <span>{card.errorMessage}</span>
        </div>
      )}

      {status === 'confirmed' && card.resultMessage && (
        <div
          role="status"
          style={{
            color: 'var(--accent-emerald-text)',
            background: 'var(--accent-emerald-subtle)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.8125rem',
            fontWeight: 500,
          }}
        >
          {card.resultMessage}
        </div>
      )}

      {(canAct || (status === 'confirmed' && card.targetPage) || action.type === 'propose_roadmap') && (
        <div className="velda-action-foot">
          {action.type === 'propose_roadmap' && (
            <button
              type="button"
              onClick={() => downloadRoadmapJson(action.roadmap)}
              disabled={isBusy}
              className="velda-card-btn velda-card-btn-ghost"
            >
              <Download size={14} aria-hidden="true" />
              <span>Unduh .json</span>
            </button>
          )}

          <div className="velda-action-btns">
            {canAct && (
              <>
                <button
                  type="button"
                  onClick={() => onCancel(card.id)}
                  disabled={isBusy}
                  className="velda-card-btn velda-card-btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => onConfirm(card.id)}
                  disabled={isBusy}
                  className="velda-card-btn velda-card-btn-primary"
                >
                  <Check size={14} aria-hidden="true" />
                  <span>
                    {action.type === 'propose_roadmap'
                      ? 'Simpan Course'
                      : action.type === 'update_lesson_status'
                        ? 'Terapkan'
                        : 'Simpan'}
                  </span>
                </button>
              </>
            )}

            {status === 'confirmed' && card.targetPage && (
              <button
                type="button"
                onClick={() => {
                  if (card.targetPage === 'learning' && card.targetCourseId) {
                    onOpenCourse(card.targetCourseId);
                  } else if (card.targetPage) {
                    onNavigate(card.targetPage);
                  }
                }}
                className="velda-card-btn velda-card-btn-outline"
              >
                <span>
                  {card.targetPage === 'calendar' ? 'Lihat di Calendar' : 'Buka di My Learning'}
                </span>
                <ExternalLink size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
