import type { LessonStatus, NavPage } from './index';
import type { RoadmapFileV1 } from '../lib/roadmap/types';

export interface VeldaScheduleProposal {
  type: 'create_schedule';
  title: string;
  description?: string;
  date: string;      // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  courseId?: string | null;
  courseTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
}

export interface VeldaDeadlineProposal {
  type: 'create_deadline';
  title: string;
  description?: string;
  dueDate: string;   // YYYY-MM-DD
  dueTime: string;   // HH:mm
  courseId?: string | null;
  courseTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
}

export interface VeldaRoadmapProposal {
  type: 'propose_roadmap';
  isUpdateExistingCourse?: boolean;
  roadmap: RoadmapFileV1;
  changeSummary: string;
}

export interface VeldaLessonStatusItem {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  newStatus: LessonStatus;
}

export interface VeldaUpdateLessonStatusProposal {
  type: 'update_lesson_status';
  updates: VeldaLessonStatusItem[];
}

export type VeldaProposedAction =
  | VeldaScheduleProposal
  | VeldaDeadlineProposal
  | VeldaRoadmapProposal
  | VeldaUpdateLessonStatusProposal;

export type VeldaActionStatus = 'pending' | 'confirming' | 'confirmed' | 'cancelled' | 'error';

export interface VeldaActionCardItem {
  id: string;
  action: VeldaProposedAction;
  status: VeldaActionStatus;
  resultMessage?: string;
  errorMessage?: string;
  targetPage?: NavPage;
  targetCourseId?: string;
}

export interface VeldaChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  actions?: VeldaActionCardItem[];
}

export interface VeldaExecuteResult {
  success: boolean;
  message: string;
  targetPage?: NavPage;
  targetCourseId?: string;
}
