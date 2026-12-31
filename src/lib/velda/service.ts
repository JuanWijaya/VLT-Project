import { supabase, isSupabaseConfigured } from '../supabase';
import { createSchedule, createDeadline, formatDateToLocalKey } from '../calendar/service';
import { executeRoadmapImport, updateLessonStatus } from '../roadmap/service';
import { validateRoadmapJSON } from '../roadmap/validator';
import type { RoadmapFileV1 } from '../roadmap/types';
import type {
  VeldaChatMessage,
  VeldaProposedAction,
  VeldaExecuteResult,
} from '../../types/velda';

const VELDA_FUNCTION_NAME = 'velda-chat';
const STORAGE_KEY = (userId: string) => `vlt-velda-active-session-${userId}`;
const MAX_STORED_MESSAGES = 40;
const MAX_API_HISTORY_MESSAGES = 14;

/**
 * Mengembalikan string waktu lokal lengkap dengan offset zona waktu (mis. 2026-12-31T13:25:00+07:00)
 * agar Velda memahami konteks "hari ini", "besok", dan jam lokal pengguna dengan tepat.
 */
export function formatLocalNowIso(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offH = pad(Math.floor(absOffset / 60));
  const offM = pad(absOffset % 60);

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${offH}:${offM}`;
}

/**
 * Mengambil draf roadmap terakhir yang masih berstatus pending di obrolan aktif
 * agar revisi roadmap lewat chat tetap mempertahankan stable_id.
 */
export function findLatestPendingRoadmap(messages: VeldaChatMessage[]): RoadmapFileV1 | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const actions = messages[i].actions || [];
    for (let j = actions.length - 1; j >= 0; j -= 1) {
      const card = actions[j];
      if (card.action.type === 'propose_roadmap' && card.status === 'pending') {
        return card.action.roadmap;
      }
    }
  }
  return null;
}

export function loadVeldaSession(userId: string): VeldaChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Pastikan tidak ada kartu yang tersangkut di status 'confirming' setelah reload
    return parsed.map((msg: VeldaChatMessage) => ({
      ...msg,
      actions: msg.actions?.map((card) =>
        card.status === 'confirming' ? { ...card, status: 'pending' as const } : card
      ),
    }));
  } catch {
    return [];
  }
}

export function saveVeldaSession(userId: string, messages: VeldaChatMessage[]): void {
  try {
    const trimmed = messages.slice(-MAX_STORED_MESSAGES);
    localStorage.setItem(STORAGE_KEY(userId), JSON.stringify(trimmed));
  } catch (err) {
    console.warn('[Velda] Gagal menyimpan sesi aktif ke localStorage:', err);
  }
}

export function clearVeldaSession(userId: string): void {
  try {
    localStorage.removeItem(STORAGE_KEY(userId));
  } catch (err) {
    console.warn('[Velda] Gagal menghapus sesi aktif:', err);
  }
}

async function extractEdgeError(error: unknown): Promise<string> {
  if (error && typeof error === 'object') {
    const errObj = error as { name?: string; message?: string; context?: Response };
    if (errObj.context && typeof errObj.context.json === 'function') {
      try {
        const body = await errObj.context.clone().json();
        if (body && typeof body.error === 'string' && body.error.trim()) {
          return body.error.trim();
        }
        if (body && typeof body.message === 'string' && body.message.trim()) {
          return body.message.trim();
        }
      } catch {
        // fallback ke pesan standar
      }
    }

    if (errObj.name === 'FunctionsFetchError') {
      return 'Tidak dapat menghubungi Edge Function "velda-chat". Pastikan fungsi velda-chat sudah di-deploy ke proyek Supabase.';
    }
    if (errObj.name === 'FunctionsRelayError') {
      return 'Koneksi ke Supabase Edge Function terputus. Coba ulangi beberapa saat lagi.';
    }
    if (errObj.message) {
      return errObj.message;
    }
  }
  return 'Gagal menghubungi Velda AI. Silakan coba lagi.';
}

export async function sendVeldaMessage(params: {
  history: VeldaChatMessage[];
  activeDraftRoadmap: RoadmapFileV1 | null;
}): Promise<{ reply: string; proposedActions: VeldaProposedAction[]; model: string }> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Konfigurasi Supabase belum aktif di .env.local. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY sudah terisi.'
    );
  }

  const now = new Date();
  const compactMessages = params.history
    .slice(-MAX_API_HISTORY_MESSAGES)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const { data, error } = await supabase.functions.invoke(VELDA_FUNCTION_NAME, {
    body: {
      messages: compactMessages,
      clientDateKey: formatDateToLocalKey(now),
      clientNowIso: formatLocalNowIso(now),
      activeDraftRoadmap: params.activeDraftRoadmap,
    },
  });

  if (error) {
    throw new Error(await extractEdgeError(error));
  }

  if (!data || typeof data !== 'object' || typeof (data as { reply?: unknown }).reply !== 'string') {
    throw new Error('Respons dari Velda AI tidak valid. Silakan coba kirim ulang.');
  }

  const payload = data as {
    reply: string;
    proposedActions?: VeldaProposedAction[];
    model?: string;
  };

  return {
    reply: payload.reply,
    proposedActions: Array.isArray(payload.proposedActions) ? payload.proposedActions : [],
    model: typeof payload.model === 'string' ? payload.model : 'claude-haiku-4-5',
  };
}

/**
 * Mengeksekusi satu kartu aksi Velda setelah dikonfirmasi oleh pengguna.
 */
export async function executeVeldaAction(
  action: VeldaProposedAction,
  userId: string
): Promise<VeldaExecuteResult> {
  if (action.type === 'create_schedule') {
    await createSchedule(userId, {
      title: action.title,
      description: action.description,
      date: action.date,
      startTime: action.startTime,
      endTime: action.endTime,
      courseId: action.courseId ?? null,
      lessonId: action.lessonId ?? null,
    });

    return {
      success: true,
      message: `Jadwal "${action.title}" berhasil ditambahkan ke Calendar.`,
      targetPage: 'calendar',
    };
  }

  if (action.type === 'create_deadline') {
    await createDeadline(userId, {
      title: action.title,
      description: action.description,
      dueDate: action.dueDate,
      dueTime: action.dueTime || '23:59',
      courseId: action.courseId ?? null,
      lessonId: action.lessonId ?? null,
    });

    return {
      success: true,
      message: `Deadline "${action.title}" berhasil disimpan di Calendar.`,
      targetPage: 'calendar',
    };
  }

  if (action.type === 'propose_roadmap') {
    const validation = validateRoadmapJSON(action.roadmap);
    if (!validation.isValid) {
      const firstErr = validation.errors[0];
      throw new Error(
        `Validasi roadmap gagal (${firstErr ? `${firstErr.path}: ${firstErr.message}` : 'format tidak sesuai'}).`
      );
    }

    const res = await executeRoadmapImport(validation.data, userId);
    if (!res.success) {
      throw new Error(res.error || 'Gagal menyimpan roadmap course ke database.');
    }

    return {
      success: true,
      message: action.isUpdateExistingCourse
        ? `Pembaruan course "${validation.data.course.title}" (${validation.data.lessons.length} lesson) berhasil diterapkan.`
        : `Course "${validation.data.course.title}" (${validation.data.lessons.length} lesson) berhasil ditambahkan ke My Learning.`,
      targetPage: 'learning',
      targetCourseId: res.courseId,
    };
  }

  if (action.type === 'update_lesson_status') {
    if (action.updates.length === 0) {
      throw new Error('Tidak ada lesson yang dipilih untuk diperbarui.');
    }

    await Promise.all(
      action.updates.map((item) => updateLessonStatus(item.lessonId, item.newStatus, userId))
    );

    return {
      success: true,
      message: `${action.updates.length} status lesson berhasil diperbarui.`,
      targetPage: 'learning',
      targetCourseId: action.updates[0]?.courseId,
    };
  }

  throw new Error('Jenis aksi tidak dikenali.');
}
