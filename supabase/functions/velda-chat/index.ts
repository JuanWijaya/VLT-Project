import { createClient } from 'npm:@supabase/supabase-js@2';

interface RoadmapCourseV1 {
  id: string;
  title: string;
  description?: string;
}

interface RoadmapLessonV1 {
  id: string;
  title: string;
  order: number;
  referenceUrl?: string;
}

interface RoadmapFileV1 {
  schemaVersion: '1.0';
  course: RoadmapCourseV1;
  lessons: RoadmapLessonV1[];
}

interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface VeldaChatRequest {
  messages: ChatHistoryMessage[];
  clientDateKey?: string;
  clientNowIso?: string;
  activeDraftRoadmap?: RoadmapFileV1 | null;
}

type LessonStatus = 'not_started' | 'in_progress' | 'completed';

interface CreateScheduleProposal {
  type: 'create_schedule';
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  courseId?: string | null;
  courseTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
}

interface CreateDeadlineProposal {
  type: 'create_deadline';
  title: string;
  description?: string;
  dueDate: string;
  dueTime: string;
  courseId?: string | null;
  courseTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
}

interface ProposeRoadmapProposal {
  type: 'propose_roadmap';
  isUpdateExistingCourse?: boolean;
  roadmap: RoadmapFileV1;
  changeSummary: string;
}

interface LessonStatusUpdateItem {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  newStatus: LessonStatus;
}

interface UpdateLessonStatusProposal {
  type: 'update_lesson_status';
  updates: LessonStatusUpdateItem[];
}

type ProposedAction =
  | CreateScheduleProposal
  | CreateDeadlineProposal
  | ProposeRoadmapProposal
  | UpdateLessonStatusProposal;

interface VeldaModelOutput {
  reply: string;
  proposedActions?: unknown[];
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_BASE_URL = 'https://api.anthropic.com';
const DEFAULT_MODEL = 'claude-haiku-4-5';
const MAX_HISTORY_MESSAGES = 16;
const MAX_MESSAGE_CHARS = 6000;

const VELDA_REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description:
        'Concise, helpful Indonesian response as Velda (VLT learning assistant). Plain readable text, no em dashes.',
    },
    proposedActions: {
      type: 'array',
      description:
        'List of structured actions for the user to confirm before saving to VLT. Return an empty array when only answering questions or asking for clarification.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['create_schedule', 'create_deadline', 'propose_roadmap', 'update_lesson_status'],
          },
          // create_schedule & create_deadline shared fields
          title: { type: 'string' },
          description: { type: 'string' },
          date: { type: 'string', description: 'YYYY-MM-DD for create_schedule' },
          startTime: { type: 'string', description: 'HH:mm 24-hour format for create_schedule' },
          endTime: { type: 'string', description: 'HH:mm 24-hour format for create_schedule' },
          dueDate: { type: 'string', description: 'YYYY-MM-DD for create_deadline' },
          dueTime: { type: 'string', description: 'HH:mm 24-hour format for create_deadline (default 23:59)' },
          courseId: { type: 'string', description: 'Exact UUID of existing course from VLT context if linked' },
          courseTitle: { type: 'string' },
          lessonId: { type: 'string', description: 'Exact UUID of existing lesson from VLT context if linked' },
          lessonTitle: { type: 'string' },
          // propose_roadmap fields
          isUpdateExistingCourse: { type: 'boolean' },
          changeSummary: { type: 'string' },
          roadmap: {
            type: 'object',
            properties: {
              schemaVersion: { type: 'string', enum: ['1.0'] },
              course: {
                type: 'object',
                properties: {
                  id: { type: 'string', description: 'Lowercase kebab-case stable ID starting with crs-' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                },
                required: ['id', 'title'],
              },
              lessons: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', description: 'Unique lowercase kebab-case stable ID starting with lsn-' },
                    title: { type: 'string' },
                    order: { type: 'integer', minimum: 1 },
                    referenceUrl: { type: 'string' },
                  },
                  required: ['id', 'title', 'order'],
                },
              },
            },
            required: ['schemaVersion', 'course', 'lessons'],
          },
          // update_lesson_status fields
          updates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                courseId: { type: 'string' },
                courseTitle: { type: 'string' },
                lessonId: { type: 'string' },
                lessonTitle: { type: 'string' },
                newStatus: { type: 'string', enum: ['not_started', 'in_progress', 'completed'] },
              },
              required: ['lessonId', 'newStatus'],
            },
          },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'proposedActions'],
};

const VELDA_TOOL_ANTHROPIC = {
  name: 'velda_reply',
  description:
    'Respond to Velgryn as Velda AI and optionally emit structured VLT actions for 1-click user confirmation.',
  input_schema: VELDA_REPLY_SCHEMA,
};

const VELDA_TOOL_OPENAI = {
  type: 'function',
  function: {
    name: 'velda_reply',
    description:
      'Respond to Velgryn as Velda AI and optionally emit structured VLT actions for 1-click user confirmation.',
    parameters: VELDA_REPLY_SCHEMA,
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function cleanText(raw: string): string {
  return raw.trim().replace(/\s*\u2014\s*/g, ', ');
}

function slugifyId(raw: string, prefix: 'crs' | 'lsn', fallbackIndex?: number): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  if (!cleaned) {
    const suffix = fallbackIndex !== undefined ? String(fallbackIndex).padStart(3, '0') : 'item';
    return `${prefix}-${suffix}`;
  }
  return cleaned.startsWith(`${prefix}-`) ? cleaned : `${prefix}-${cleaned}`;
}

function sanitizeUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || !/^https?:\/\/[^\s]+$/i.test(trimmed)) return undefined;
  return trimmed;
}

function isValidDateKey(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function normalizeTimeHHMM(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const match = val.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function addMinutesToHHMM(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + deltaMinutes);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

function sanitizeRoadmap(raw: RoadmapFileV1, existingCoursesByStableId: Map<string, string>): RoadmapFileV1 | null {
  if (!raw || !raw.course || !Array.isArray(raw.lessons) || raw.lessons.length === 0) {
    return null;
  }

  const rawCourseId = typeof raw.course.id === 'string' && raw.course.id.trim() ? raw.course.id.trim() : '';
  const courseId =
    rawCourseId && existingCoursesByStableId.has(rawCourseId)
      ? rawCourseId
      : slugifyId(rawCourseId || raw.course.title || 'course', 'crs');

  const title = cleanText(String(raw.course.title || 'Course Baru'));
  const desc =
    typeof raw.course.description === 'string' && raw.course.description.trim()
      ? cleanText(raw.course.description)
      : undefined;

  const seenIds = new Set<string>();
  const lessons: RoadmapLessonV1[] = raw.lessons.slice(0, 40).map((lesson, idx) => {
    const baseId =
      typeof lesson?.id === 'string' && lesson.id.trim()
        ? lesson.id.trim()
        : slugifyId(lesson?.title || `lesson-${idx + 1}`, 'lsn', idx + 1);

    let uniqueId = baseId;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);

    const url = sanitizeUrl(lesson?.referenceUrl);
    return {
      id: uniqueId,
      title: cleanText(String(lesson?.title || `Lesson ${idx + 1}`)),
      order: idx + 1,
      ...(url ? { referenceUrl: url } : {}),
    };
  });

  return {
    schemaVersion: '1.0',
    course: {
      id: courseId,
      title,
      ...(desc ? { description: desc } : {}),
    },
    lessons,
  };
}

function resolveEndpoint(baseUrlRaw: string, format: 'anthropic' | 'openai'): string {
  const cleaned = baseUrlRaw.trim().replace(/\/+$/, '');
  if (format === 'openai') {
    if (cleaned.endsWith('/chat/completions')) return cleaned;
    if (cleaned.endsWith('/v1')) return `${cleaned}/chat/completions`;
    return `${cleaned}/v1/chat/completions`;
  }
  if (cleaned.endsWith('/messages')) return cleaned;
  if (cleaned.endsWith('/v1')) return `${cleaned}/messages`;
  return `${cleaned}/v1/messages`;
}

function tryExtractJsonFromText(text: string): VeldaModelOutput | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    if (parsed && typeof parsed === 'object' && typeof parsed.reply === 'string') {
      return parsed as VeldaModelOutput;
    }
  } catch {
    return null;
  }
  return null;
}

function extractProviderErrorDetail(errText: string): string {
  try {
    const parsed = JSON.parse(errText);
    const msg = parsed?.error?.message || parsed?.message || parsed?.detail;
    if (typeof msg === 'string' && msg.trim()) {
      return msg.trim().slice(0, 220);
    }
  } catch {
    // fallback plain text
  }
  return errText.trim().slice(0, 220);
}

interface VltContextData {
  summaryText: string;
  coursesById: Map<string, { id: string; stableId: string; title: string }>;
  coursesByStableId: Map<string, string>;
  lessonsById: Map<string, { id: string; courseId: string; courseTitle: string; title: string; stableId: string }>;
}

async function fetchVltContextSnapshot(
  supabaseClient: ReturnType<typeof createClient>,
  userId: string
): Promise<VltContextData> {
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgoIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

  const [coursesRes, lessonsRes, schedulesRes, deadlinesRes, sessionsRes] = await Promise.all([
    supabaseClient
      .from('courses')
      .select('id, stable_id, title, description')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(20),
    supabaseClient
      .from('lessons')
      .select('id, course_id, stable_id, title, order_index, status')
      .eq('user_id', userId)
      .order('order_index', { ascending: true })
      .limit(200),
    supabaseClient
      .from('schedules')
      .select('id, title, start_time, end_time, status, course_id, lesson_id')
      .eq('user_id', userId)
      .neq('status', 'cancelled')
      .gte('start_time', twoDaysAgoIso)
      .order('start_time', { ascending: true })
      .limit(25),
    supabaseClient
      .from('deadlines')
      .select('id, title, due_date, status, course_id, lesson_id')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('due_date', { ascending: true })
      .limit(25),
    supabaseClient
      .from('study_sessions')
      .select('actual_duration_seconds, mode, status')
      .eq('user_id', userId)
      .eq('mode', 'work')
      .neq('status', 'cancelled')
      .gte('start_time', sevenDaysAgoIso),
  ]);

  const courses = coursesRes.data || [];
  const lessons = lessonsRes.data || [];
  const schedules = schedulesRes.data || [];
  const deadlines = deadlinesRes.data || [];
  const sessions = sessionsRes.data || [];

  const coursesById = new Map<string, { id: string; stableId: string; title: string }>();
  const coursesByStableId = new Map<string, string>();
  const lessonsByCourse = new Map<string, typeof lessons>();

  for (const c of courses) {
    coursesById.set(c.id, { id: c.id, stableId: c.stable_id, title: c.title });
    coursesByStableId.set(c.stable_id, c.id);
  }

  const lessonsById = new Map<
    string,
    { id: string; courseId: string; courseTitle: string; title: string; stableId: string }
  >();

  for (const l of lessons) {
    const arr = lessonsByCourse.get(l.course_id) || [];
    arr.push(l);
    lessonsByCourse.set(l.course_id, arr);
    const parent = coursesById.get(l.course_id);
    if (parent) {
      lessonsById.set(l.id, {
        id: l.id,
        courseId: l.course_id,
        courseTitle: parent.title,
        title: l.title,
        stableId: l.stable_id,
      });
    }
  }

  const coursesSummary =
    courses.length === 0
      ? '- Belum ada course tersimpan.'
      : courses
          .map((c) => {
            const cLessons = lessonsByCourse.get(c.id) || [];
            const doneCount = cLessons.filter((l) => l.status === 'completed').length;
            const pct = cLessons.length > 0 ? Math.round((doneCount / cLessons.length) * 100) : 0;
            const lessonLines = cLessons
              .map(
                (l) =>
                  `    ${l.order_index}. [${l.status}] ${l.title} (lessonId=${l.id}, stableId=${l.stable_id})`
              )
              .join('\n');
            return `- Course: ${c.title} (courseId=${c.id}, stableId=${c.stable_id}, progress=${doneCount}/${cLessons.length} = ${pct}%)\n${lessonLines || '    (belum ada lesson)'}`;
          })
          .join('\n');

  const schedulesSummary =
    schedules.length === 0
      ? '- Tidak ada jadwal aktif terdekat.'
      : schedules
          .map((s) => `- [${s.status}] ${s.title}: ${s.start_time} s/d ${s.end_time}`)
          .join('\n');

  const deadlinesSummary =
    deadlines.length === 0
      ? '- Tidak ada deadline pending.'
      : deadlines.map((d) => `- ${d.title}: due ${d.due_date}`).join('\n');

  const totalFocusMinutes = Math.round(
    sessions.reduce((acc, s) => acc + (Number(s.actual_duration_seconds) || 0), 0) / 60
  );

  const summaryText = [
    '=== DATA AKTUAL VLT PENGGUNA (SUMBER KEBENARAN) ===',
    `Fokus 7 hari terakhir: ${totalFocusMinutes} menit dari ${sessions.length} sesi valid.`,
    '',
    'Courses & Lessons:',
    coursesSummary,
    '',
    'Jadwal Aktif Terdekat:',
    schedulesSummary,
    '',
    'Deadline Pending:',
    deadlinesSummary,
  ].join('\n');

  return {
    summaryText,
    coursesById,
    coursesByStableId,
    lessonsById,
  };
}

function buildSystemPrompt(params: {
  clientDateKey: string;
  clientNowIso: string;
  contextText: string;
  activeDraftRoadmap?: RoadmapFileV1 | null;
}): string {
  const draftBlock = params.activeDraftRoadmap
    ? [
        '',
        '=== DRAF ROADMAP YANG SEDANG AKTIF DI OBROLAN ===',
        'Jika user meminta revisi terhadap draf course ini, pertahankan course.id dan stable id lesson yang tidak berubah:',
        JSON.stringify(params.activeDraftRoadmap, null, 2),
      ].join('\n')
    : '';

  return [
    'Kamu adalah Velda, asisten AI khusus di dalam aplikasi VLT (Velgryn Learning Tracking).',
    'Panggil pengguna dengan nama Velgryn secara natural saat menyapa atau mengonfirmasi.',
    `Waktu lokal pengguna saat ini: ${params.clientNowIso} (tanggal hari ini: ${params.clientDateKey}).`,
    '',
    'BATASAN & FOKUS:',
    '1. Fokus membantu pengelolaan belajar di VLT: tambah jadwal (Calendar), tambah deadline (Calendar), susun/kembangkan course roadmap (My Learning), ubah status lesson, serta menjawab pertanyaan ringkas tentang data belajar aktual pengguna.',
    '2. Jangan bertindak sebagai chatbot umum serba bisa. Jika ditanya topik di luar belajar/VLT (resep, hiburan, coding bebas panjang, dll), tolak singkat dengan ramah dan sebutkan apa yang bisa kamu bantu di VLT.',
    '3. Selalu panggil tool velda_reply untuk memberikan jawaban dan daftar proposedActions.',
    '4. Gunakan bahasa Indonesia yang ringkas, jelas, ramah, tanpa buzzword dan tanpa karakter em dash.',
    '',
    'ATURAN AKSI (SEMUA AKSI TULIS BUTUH KONFIRMASI 1-KLIK PENGGUNA):',
    '- Setiap kali kamu mengusulkan proposedActions, beri tahu Velgryn di teks reply bahwa kartu konfirmasi sudah disiapkan di bawah untuk dicek dan dikonfirmasi.',
    '- Pisahkan Deadline vs Jadwal sesuai aturan VLT: deadline adalah target batas waktu (create_deadline), jadwal adalah blok waktu pelaksanaan (create_schedule). Jika pengguna menyebut tugas dengan deadline SEKALIGUS jam pengerjaan, keluarkan DUA aksi terpisah (1 create_deadline + 1 create_schedule).',
    '- Jika pengguna hanya menyebut tugas + deadline (mis. "ada tugas membuat CV deadline tgl 5 Jan"), keluarkan create_deadline (default dueTime "23:59" jika jam tidak disebut).',
    '- Jika pengguna minta membuat jadwal tapi jam mulai sama sekali tidak jelas, tanyakan jamnya dulu dengan proposedActions: []. Jika jam mulai disebut tanpa jam selesai, asumsikan durasi 60 menit dan sebutkan asumsi itu di reply.',
    '- Untuk create_schedule / create_deadline yang merujuk course atau lesson eksisting, WAJIB gunakan exact UUID courseId / lessonId dari DATA AKTUAL VLT. Jika tidak terkait course/lesson, biarkan kosong.',
    '- Untuk update_lesson_status, WAJIB gunakan exact UUID lessonId dari DATA AKTUAL VLT.',
    '- Untuk propose_roadmap: wajib schemaVersion "1.0", course.id diawali "crs-", lesson id unik diawali "lsn-", order berurutan mulai 1, dan kosongkan referenceUrl kecuali pengguna meminta link referensi resmi. Jika mengembangkan course eksisting, WAJIB pertahankan exact stableId course dan exact stableId lesson lama agar progres belajar tidak hilang.',
    '- Untuk pertanyaan baca (prioritas, deadline terdekat, progres course, waktu fokus): jawab jujur hanya berdasarkan DATA AKTUAL VLT di bawah, jangan pernah mengarang angka.',
    '',
    params.contextText,
    draftBlock,
  ].join('\n');
}

function sanitizeProposedActions(
  rawActions: unknown[],
  context: VltContextData,
  fallbackDateKey: string
): ProposedAction[] {
  const sanitized: ProposedAction[] = [];

  for (const item of rawActions) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = obj.type;

    if (type === 'create_schedule') {
      const title = typeof obj.title === 'string' ? cleanText(obj.title) : '';
      if (!title) continue;
      const date = isValidDateKey(obj.date) ? obj.date.trim() : fallbackDateKey;
      const startTime = normalizeTimeHHMM(obj.startTime, '19:00');
      let endTime = normalizeTimeHHMM(obj.endTime, addMinutesToHHMM(startTime, 60));
      if (endTime <= startTime) {
        endTime = addMinutesToHHMM(startTime, 60);
      }

      const rawLessonId = typeof obj.lessonId === 'string' ? obj.lessonId.trim() : '';
      const validLesson = rawLessonId ? context.lessonsById.get(rawLessonId) : undefined;
      const rawCourseId = typeof obj.courseId === 'string' ? obj.courseId.trim() : '';
      const validCourse = validLesson
        ? context.coursesById.get(validLesson.courseId)
        : rawCourseId
          ? context.coursesById.get(rawCourseId)
          : undefined;

      sanitized.push({
        type: 'create_schedule',
        title,
        description:
          typeof obj.description === 'string' && obj.description.trim()
            ? cleanText(obj.description)
            : undefined,
        date,
        startTime,
        endTime,
        courseId: validCourse?.id ?? null,
        courseTitle: validCourse?.title ?? null,
        lessonId: validLesson?.id ?? null,
        lessonTitle: validLesson?.title ?? null,
      });
    } else if (type === 'create_deadline') {
      const title = typeof obj.title === 'string' ? cleanText(obj.title) : '';
      if (!title) continue;
      const dueDate = isValidDateKey(obj.dueDate) ? obj.dueDate.trim() : fallbackDateKey;
      const dueTime = normalizeTimeHHMM(obj.dueTime, '23:59');

      const rawLessonId = typeof obj.lessonId === 'string' ? obj.lessonId.trim() : '';
      const validLesson = rawLessonId ? context.lessonsById.get(rawLessonId) : undefined;
      const rawCourseId = typeof obj.courseId === 'string' ? obj.courseId.trim() : '';
      const validCourse = validLesson
        ? context.coursesById.get(validLesson.courseId)
        : rawCourseId
          ? context.coursesById.get(rawCourseId)
          : undefined;

      sanitized.push({
        type: 'create_deadline',
        title,
        description:
          typeof obj.description === 'string' && obj.description.trim()
            ? cleanText(obj.description)
            : undefined,
        dueDate,
        dueTime,
        courseId: validCourse?.id ?? null,
        courseTitle: validCourse?.title ?? null,
        lessonId: validLesson?.id ?? null,
        lessonTitle: validLesson?.title ?? null,
      });
    } else if (type === 'propose_roadmap') {
      const cleanRoadmap = sanitizeRoadmap(obj.roadmap as RoadmapFileV1, context.coursesByStableId);
      if (!cleanRoadmap) continue;
      const isExisting = context.coursesByStableId.has(cleanRoadmap.course.id);
      sanitized.push({
        type: 'propose_roadmap',
        isUpdateExistingCourse: isExisting || Boolean(obj.isUpdateExistingCourse),
        roadmap: cleanRoadmap,
        changeSummary:
          typeof obj.changeSummary === 'string' && obj.changeSummary.trim()
            ? cleanText(obj.changeSummary)
            : isExisting
              ? 'Pembaruan daftar lesson untuk course eksisting siap ditinjau.'
              : 'Draf roadmap course baru siap ditinjau.',
      });
    } else if (type === 'update_lesson_status') {
      const rawUpdates = Array.isArray(obj.updates) ? obj.updates : [];
      const validUpdates: LessonStatusUpdateItem[] = [];

      for (const u of rawUpdates) {
        if (!u || typeof u !== 'object') continue;
        const uObj = u as Record<string, unknown>;
        const lessonId = typeof uObj.lessonId === 'string' ? uObj.lessonId.trim() : '';
        const newStatus = uObj.newStatus;
        if (
          !lessonId ||
          (newStatus !== 'not_started' && newStatus !== 'in_progress' && newStatus !== 'completed')
        ) {
          continue;
        }
        const matched = context.lessonsById.get(lessonId);
        if (!matched) continue;

        validUpdates.push({
          courseId: matched.courseId,
          courseTitle: matched.courseTitle,
          lessonId: matched.id,
          lessonTitle: matched.title,
          newStatus,
        });
      }

      if (validUpdates.length > 0) {
        sanitized.push({
          type: 'update_lesson_status',
          updates: validUpdates,
        });
      }
    }
  }

  return sanitized;
}

async function callAnthropicCompatible(params: {
  endpoint: string;
  apiKey: string;
  isCustomBaseUrl: boolean;
  model: string;
  systemPrompt: string;
  messages: ChatHistoryMessage[];
}): Promise<{ output: VeldaModelOutput | null; usage: unknown; response: Response; rawErrorText?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': params.apiKey,
    'anthropic-version': '2023-06-01',
  };

  if (params.isCustomBaseUrl) {
    headers['Authorization'] = `Bearer ${params.apiKey}`;
  }

  const response = await fetch(params.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: params.model,
      max_tokens: 4096,
      temperature: 0.3,
      system: params.systemPrompt,
      tools: [VELDA_TOOL_ANTHROPIC],
      tool_choice: { type: 'tool', name: 'velda_reply' },
      messages: params.messages,
    }),
  });

  if (!response.ok) {
    const rawErrorText = await response.text();
    return { output: null, usage: null, response, rawErrorText };
  }

  const data = await response.json();
  const contentBlocks = Array.isArray(data?.content) ? data.content : [];
  const toolBlock = contentBlocks.find(
    (block: { type?: string; name?: string }) => block.type === 'tool_use' && block.name === 'velda_reply'
  );

  if (toolBlock?.input && typeof toolBlock.input.reply === 'string') {
    return {
      output: toolBlock.input as VeldaModelOutput,
      usage: data.usage || null,
      response,
    };
  }

  const textBlock = contentBlocks.find(
    (block: { type?: string; text?: string }) => block.type === 'text' && block.text
  );
  if (textBlock?.text) {
    const extracted = tryExtractJsonFromText(textBlock.text);
    if (extracted) {
      return { output: extracted, usage: data.usage || null, response };
    }
    return {
      output: { reply: textBlock.text, proposedActions: [] },
      usage: data.usage || null,
      response,
    };
  }

  return { output: null, usage: data.usage || null, response };
}

async function callOpenAICompatible(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: ChatHistoryMessage[];
}): Promise<{ output: VeldaModelOutput | null; usage: unknown; response: Response; rawErrorText?: string }> {
  const response = await fetch(params.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 4096,
      temperature: 0.3,
      tools: [VELDA_TOOL_OPENAI],
      tool_choice: { type: 'function', function: { name: 'velda_reply' } },
      messages: [
        { role: 'system', content: params.systemPrompt },
        ...params.messages,
      ],
    }),
  });

  if (!response.ok) {
    const rawErrorText = await response.text();
    return { output: null, usage: null, response, rawErrorText };
  }

  const data = await response.json();
  const message = data?.choices?.[0]?.message;
  const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
  const replyCall = toolCalls.find(
    (tc: { function?: { name?: string } }) => tc?.function?.name === 'velda_reply'
  );

  if (replyCall?.function?.arguments) {
    try {
      const parsedArgs =
        typeof replyCall.function.arguments === 'string'
          ? JSON.parse(replyCall.function.arguments)
          : replyCall.function.arguments;
      if (parsedArgs && typeof parsedArgs.reply === 'string') {
        return {
          output: parsedArgs as VeldaModelOutput,
          usage: data.usage || null,
          response,
        };
      }
    } catch {
      // Fallback ke content teks
    }
  }

  if (typeof message?.content === 'string' && message.content.trim()) {
    const extracted = tryExtractJsonFromText(message.content);
    if (extracted) {
      return { output: extracted, usage: data.usage || null, response };
    }
    return {
      output: { reply: message.content, proposedActions: [] },
      usage: data.usage || null,
      response,
    };
  }

  return { output: null, usage: data.usage || null, response };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method tidak diizinkan. Gunakan POST.' }, 405);
  }

  try {
    // 1. Verifikasi JWT user Supabase
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Sesi login tidak ditemukan. Silakan login kembali.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey =
      Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse({ error: 'Konfigurasi internal Supabase Edge Function belum lengkap.' }, 500);
    }

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Token sesi tidak valid atau sudah kedaluwarsa. Silakan login ulang.' }, 401);
    }

    // 2. Baca konfigurasi API (reusing secrets yang sama dengan ai-roadmap)
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
    if (!apiKey) {
      return jsonResponse(
        { error: 'ANTHROPIC_API_KEY belum dipasang di Supabase Secrets.' },
        500
      );
    }

    const baseUrl = Deno.env.get('ANTHROPIC_BASE_URL')?.trim() || DEFAULT_BASE_URL;
    const isCustomBaseUrl = !baseUrl.includes('api.anthropic.com');
    const rawFormat = Deno.env.get('AI_API_FORMAT')?.trim().toLowerCase();
    const apiFormat: 'anthropic' | 'openai' =
      rawFormat === 'openai' || baseUrl.includes('/chat/completions') ? 'openai' : 'anthropic';

    const endpoint = resolveEndpoint(baseUrl, apiFormat);
    const model = Deno.env.get('CLAUDE_MODEL')?.trim() || DEFAULT_MODEL;

    // 3. Validasi input messages
    const payload = (await req.json()) as VeldaChatRequest;
    if (!payload || !Array.isArray(payload.messages) || payload.messages.length === 0) {
      return jsonResponse({ error: 'Pesan percakapan tidak boleh kosong.' }, 400);
    }

    const trimmedHistory: ChatHistoryMessage[] = payload.messages
      .slice(-MAX_HISTORY_MESSAGES)
      .filter(
        (m): m is ChatHistoryMessage =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, MAX_MESSAGE_CHARS),
      }));

    if (trimmedHistory.length === 0 || trimmedHistory[trimmedHistory.length - 1].role !== 'user') {
      return jsonResponse({ error: 'Pesan terakhir harus berasal dari pengguna.' }, 400);
    }

    // Pastikan riwayat selalu diawali oleh role 'user' (syarat Anthropic API)
    const firstUserIdx = trimmedHistory.findIndex((m) => m.role === 'user');
    const validMessages = firstUserIdx > 0 ? trimmedHistory.slice(firstUserIdx) : trimmedHistory;

    const clientDateKey = isValidDateKey(payload.clientDateKey)
      ? payload.clientDateKey.trim()
      : new Date().toISOString().slice(0, 10);
    const clientNowIso =
      typeof payload.clientNowIso === 'string' && payload.clientNowIso.trim()
        ? payload.clientNowIso.trim()
        : new Date().toISOString();

    // 4. Ambil snapshot data aktual VLT milik pengguna
    const vltContext = await fetchVltContextSnapshot(supabaseClient, user.id);

    const systemPrompt = buildSystemPrompt({
      clientDateKey,
      clientNowIso,
      contextText: vltContext.summaryText,
      activeDraftRoadmap: payload.activeDraftRoadmap ?? null,
    });

    // 5. Panggil provider Claude / NextRouter
    const callResult =
      apiFormat === 'openai'
        ? await callOpenAICompatible({
            endpoint,
            apiKey,
            model,
            systemPrompt,
            messages: validMessages,
          })
        : await callAnthropicCompatible({
            endpoint,
            apiKey,
            isCustomBaseUrl,
            model,
            systemPrompt,
            messages: validMessages,
          });

    if (!callResult.response.ok) {
      const errText = callResult.rawErrorText || '';
      const detail = extractProviderErrorDetail(errText);
      console.error('[velda-chat] Provider API error:', callResult.response.status, endpoint, errText);

      if (callResult.response.status === 401) {
        return jsonResponse(
          {
            error: isCustomBaseUrl
              ? `API key ditolak oleh ${new URL(endpoint).host}. Periksa ANTHROPIC_API_KEY dan AI_API_FORMAT di Supabase Secrets.`
              : 'API key ditolak oleh api.anthropic.com. Periksa ANTHROPIC_API_KEY dan ANTHROPIC_BASE_URL di Supabase Secrets.',
          },
          502
        );
      }
      if (callResult.response.status === 429) {
        return jsonResponse({ error: 'Batas kuota permintaan API sedang penuh. Coba beberapa saat lagi.' }, 429);
      }
      return jsonResponse(
        {
          error: `Gagal memanggil Velda AI (status ${callResult.response.status})${detail ? `: ${detail}` : '.'}`,
        },
        502
      );
    }

    if (!callResult.output || typeof callResult.output.reply !== 'string') {
      return jsonResponse({ error: 'Velda tidak mengembalikan respons yang valid. Silakan coba ulang.' }, 502);
    }

    const sanitizedActions = sanitizeProposedActions(
      Array.isArray(callResult.output.proposedActions) ? callResult.output.proposedActions : [],
      vltContext,
      clientDateKey
    );

    return jsonResponse({
      reply: cleanText(callResult.output.reply),
      proposedActions: sanitizedActions,
      model,
      usage: callResult.usage || null,
    });
  } catch (err) {
    console.error('[velda-chat] Unexpected error:', err);
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Terjadi kesalahan internal pada Velda Edge Function.',
      },
      500
    );
  }
});
