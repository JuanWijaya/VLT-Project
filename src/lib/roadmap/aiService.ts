import { supabase, isSupabaseConfigured } from '../supabase';
import { validateRoadmapJSON } from './validator';
import type { EnrichedCourse, EnrichedLesson, RoadmapFileV1 } from './types';

export type AIInputMode = 'topic' | 'syllabus';
export type AILevel = 'beginner' | 'intermediate' | 'advanced';
export type AIDepth = 'compact' | 'standard' | 'deep';
export type AILanguage = 'id' | 'en';

export interface GenerateRoadmapParams {
  inputMode: AIInputMode;
  prompt: string;
  level: AILevel;
  depth: AIDepth;
  language: AILanguage;
  includeReferenceUrls: boolean;
}

export interface RefineRoadmapParams {
  currentDraft: RoadmapFileV1;
  instruction: string;
  language: AILanguage;
  includeReferenceUrls: boolean;
  preserveCourseId: boolean;
}

export interface AIRoadmapResult {
  roadmap: RoadmapFileV1;
  changeSummary: string;
  model: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  } | null;
}

export type DraftLessonDelta = 'added' | 'changed';

const EDGE_FUNCTION_NAME = 'ai-roadmap';

/**
 * Mengonversi course & lesson tersimpan menjadi objek RoadmapFileV1
 * untuk dijadikan currentDraft awal pada alur "Kembangkan dengan AI".
 */
export function courseToRoadmapFile(
  course: EnrichedCourse,
  lessons: EnrichedLesson[]
): RoadmapFileV1 {
  const sortedLessons = [...lessons].sort((a, b) => a.orderIndex - b.orderIndex);

  return {
    schemaVersion: '1.0',
    course: {
      id: course.stableId,
      title: course.title,
      ...(course.description ? { description: course.description } : {}),
    },
    lessons: sortedLessons.map((lesson, idx) => ({
      id: lesson.stableId,
      title: lesson.title,
      order: idx + 1,
      ...(lesson.referenceUrl ? { referenceUrl: lesson.referenceUrl } : {}),
    })),
  };
}

/**
 * Menghitung delta sederhana antar versi draf agar pengguna langsung melihat
 * lesson mana yang baru ditambahkan atau diubah pada putaran revisi terakhir.
 */
export function computeDraftHighlights(
  previous: RoadmapFileV1 | null,
  current: RoadmapFileV1
): Map<string, DraftLessonDelta> {
  const highlights = new Map<string, DraftLessonDelta>();
  if (!previous) return highlights;

  const prevMap = new Map(previous.lessons.map((l) => [l.id, l]));

  for (const lesson of current.lessons) {
    const prev = prevMap.get(lesson.id);
    if (!prev) {
      highlights.set(lesson.id, 'added');
    } else if (
      prev.title !== lesson.title ||
      prev.order !== lesson.order ||
      (prev.referenceUrl || '') !== (lesson.referenceUrl || '')
    ) {
      highlights.set(lesson.id, 'changed');
    }
  }

  return highlights;
}

/**
 * Mengunduh draf RoadmapFileV1 sebagai berkas .json lokal.
 */
export function downloadRoadmapJson(roadmap: RoadmapFileV1): void {
  const jsonText = JSON.stringify(roadmap, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = roadmap.course.id.replace(/[^a-z0-9-_]/gi, '-') || 'vlt-roadmap';

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

async function extractEdgeFunctionError(error: unknown): Promise<string> {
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
        // Fallback ke pesan error standar jika body bukan JSON
      }
    }

    if (errObj.name === 'FunctionsFetchError') {
      return 'Tidak dapat menghubungi Edge Function "ai-roadmap". Pastikan Edge Function sudah di-deploy ke proyek Supabase dan koneksi internet aktif.';
    }

    if (errObj.name === 'FunctionsRelayError') {
      return 'Koneksi ke Supabase Edge Function terputus. Coba ulangi beberapa saat lagi.';
    }

    if (errObj.message) {
      return errObj.message;
    }
  }

  return 'Gagal memproses permintaan ke layanan AI. Silakan coba lagi.';
}

async function invokeAIRoadmapFunction(body: Record<string, unknown>): Promise<AIRoadmapResult> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Konfigurasi Supabase belum aktif di .env.local. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY sudah terisi.'
    );
  }

  const { data, error } = await supabase.functions.invoke(EDGE_FUNCTION_NAME, {
    body,
  });

  if (error) {
    const friendlyMessage = await extractEdgeFunctionError(error);
    throw new Error(friendlyMessage);
  }

  if (!data || typeof data !== 'object' || !('roadmap' in data)) {
    throw new Error('Respons dari Edge Function tidak memuat data roadmap yang valid.');
  }

  const rawResult = data as {
    roadmap: unknown;
    changeSummary?: string;
    model?: string;
    usage?: { input_tokens?: number; output_tokens?: number } | null;
  };

  // Defense in depth: validasi ulang dengan validator resmi VLT v1.0
  const validation = validateRoadmapJSON(rawResult.roadmap);
  if (!validation.isValid) {
    const firstErr = validation.errors[0];
    throw new Error(
      `Draf dari AI belum lolos validasi skema v1.0 (${firstErr ? `${firstErr.path}: ${firstErr.message}` : 'format tidak sesuai'}). Silakan coba generate ulang.`
    );
  }

  return {
    roadmap: validation.data,
    changeSummary:
      typeof rawResult.changeSummary === 'string' && rawResult.changeSummary.trim()
        ? rawResult.changeSummary.trim()
        : 'Draf roadmap siap ditinjau.',
    model: typeof rawResult.model === 'string' ? rawResult.model : 'claude-haiku-4-5',
    usage: rawResult.usage ?? null,
  };
}

export async function generateRoadmapWithAI(
  params: GenerateRoadmapParams
): Promise<AIRoadmapResult> {
  return invokeAIRoadmapFunction({
    action: 'generate',
    inputMode: params.inputMode,
    prompt: params.prompt,
    level: params.level,
    depth: params.depth,
    language: params.language,
    includeReferenceUrls: params.includeReferenceUrls,
  });
}

export async function refineRoadmapWithAI(
  params: RefineRoadmapParams
): Promise<AIRoadmapResult> {
  return invokeAIRoadmapFunction({
    action: 'refine',
    currentDraft: params.currentDraft,
    instruction: params.instruction,
    language: params.language,
    includeReferenceUrls: params.includeReferenceUrls,
    preserveCourseId: params.preserveCourseId,
  });
}
