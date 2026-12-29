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

interface GeneratePayload {
  action: 'generate';
  inputMode: 'topic' | 'syllabus';
  prompt: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  depth: 'compact' | 'standard' | 'deep';
  language: 'id' | 'en';
  includeReferenceUrls?: boolean;
}

interface RefinePayload {
  action: 'refine';
  currentDraft: RoadmapFileV1;
  instruction: string;
  language?: 'id' | 'en';
  includeReferenceUrls?: boolean;
  preserveCourseId?: boolean;
}

type RequestPayload = GeneratePayload | RefinePayload;

interface ModelStructuredOutput {
  roadmap: RoadmapFileV1;
  changeSummary?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_BASE_URL = 'https://api.anthropic.com';
const DEFAULT_MODEL = 'claude-haiku-4-5';
const MAX_TOPIC_CHARS = 12000;
const MAX_INSTRUCTION_CHARS = 2500;

const EMIT_ROADMAP_SCHEMA = {
  type: 'object',
  properties: {
    roadmap: {
      type: 'object',
      properties: {
        schemaVersion: {
          type: 'string',
          enum: ['1.0'],
          description: 'Must always be "1.0".',
        },
        course: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description:
                'Stable lowercase kebab-case course ID starting with "crs-", e.g. "crs-docker-basics".',
            },
            title: {
              type: 'string',
              description: 'Clear, concise course title.',
            },
            description: {
              type: 'string',
              description: 'Concise 1-2 sentence overview of the course learning outcomes.',
            },
          },
          required: ['id', 'title', 'description'],
        },
        lessons: {
          type: 'array',
          minItems: 1,
          maxItems: 40,
          items: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description:
                  'Unique stable lowercase kebab-case lesson ID starting with "lsn-", e.g. "lsn-dkr-001".',
              },
              title: {
                type: 'string',
                description: 'Specific, actionable lesson title.',
              },
              order: {
                type: 'integer',
                minimum: 1,
                description: 'Sequential positive integer starting at 1.',
              },
              referenceUrl: {
                type: 'string',
                description:
                  'Optional official documentation root URL starting with https://. Omit when reference URLs are disabled.',
              },
            },
            required: ['id', 'title', 'order'],
          },
        },
      },
      required: ['schemaVersion', 'course', 'lessons'],
    },
    changeSummary: {
      type: 'string',
      description:
        'Concise 1-2 sentence summary describing the generated roadmap or the revisions applied. Avoid em dashes.',
    },
  },
  required: ['roadmap', 'changeSummary'],
};

const EMIT_ROADMAP_TOOL_ANTHROPIC = {
  name: 'emit_roadmap',
  description:
    'Emit a valid VLT RoadmapFileV1 JSON payload along with a concise summary of what was generated or changed.',
  input_schema: EMIT_ROADMAP_SCHEMA,
};

const EMIT_ROADMAP_TOOL_OPENAI = {
  type: 'function',
  function: {
    name: 'emit_roadmap',
    description:
      'Emit a valid VLT RoadmapFileV1 JSON payload along with a concise summary of what was generated or changed.',
    parameters: EMIT_ROADMAP_SCHEMA,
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
  if (!trimmed) return undefined;
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizeRoadmapOutput(
  rawRoadmap: RoadmapFileV1,
  options: { forcedCourseId?: string; allowReferenceUrls: boolean; existingLessonUrls?: Map<string, string> }
): RoadmapFileV1 {
  const courseId = options.forcedCourseId
    ? options.forcedCourseId
    : slugifyId(rawRoadmap.course?.id || rawRoadmap.course?.title || 'course', 'crs');

  const courseTitle = String(rawRoadmap.course?.title || 'Untitled Course').trim();
  const courseDesc =
    typeof rawRoadmap.course?.description === 'string' && rawRoadmap.course.description.trim()
      ? rawRoadmap.course.description.trim()
      : undefined;

  const seenIds = new Set<string>();
  const rawLessons = Array.isArray(rawRoadmap.lessons) ? rawRoadmap.lessons : [];

  const sanitizedLessons: RoadmapLessonV1[] = rawLessons.map((lesson, idx) => {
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

    const incomingUrl = sanitizeUrl(lesson?.referenceUrl);
    const preservedUrl = options.existingLessonUrls?.get(uniqueId);

    let finalUrl: string | undefined;
    if (options.allowReferenceUrls) {
      finalUrl = incomingUrl || preservedUrl;
    } else if (preservedUrl && incomingUrl === preservedUrl) {
      finalUrl = preservedUrl;
    }

    const sanitizedLesson: RoadmapLessonV1 = {
      id: uniqueId,
      title: String(lesson?.title || `Lesson ${idx + 1}`).trim(),
      order: idx + 1,
    };

    if (finalUrl) {
      sanitizedLesson.referenceUrl = finalUrl;
    }

    return sanitizedLesson;
  });

  return {
    schemaVersion: '1.0',
    course: {
      id: courseId,
      title: courseTitle,
      ...(courseDesc ? { description: courseDesc } : {}),
    },
    lessons: sanitizedLessons,
  };
}

function buildSystemPrompt(language: 'id' | 'en', includeReferenceUrls: boolean): string {
  const langLabel = language === 'en' ? 'English' : 'Bahasa Indonesia';
  const refRule = includeReferenceUrls
    ? 'You may populate referenceUrl ONLY with real, well-known official documentation root or stable guide URLs (e.g. https://react.dev/learn, https://docs.docker.com/). Never invent deep paths or uncertain URLs; omit referenceUrl when unsure.'
    : 'Leave referenceUrl omitted on all newly generated lessons unless preserving an existing referenceUrl from currentDraft.';

  return [
    'You are an expert curriculum designer for VLT (Velgryn Learning Tracking).',
    'Your job is to produce clean, structured, practical learning roadmaps strictly matching the VLT RoadmapFileV1 JSON schema.',
    `Write course title, description, lesson titles, and changeSummary in ${langLabel} (keep technical terms natural).`,
    'Always invoke the emit_roadmap tool to return the result.',
    'Rules:',
    '1. schemaVersion must always be "1.0".',
    '2. course.id must be a concise lowercase kebab-case stable ID starting with "crs-".',
    '3. Every lesson must have a unique lowercase kebab-case stable ID starting with "lsn-", an actionable title, and sequential order starting at 1.',
    '4. Avoid filler lessons, buzzwords, emojis, or em dashes.',
    `5. ${refRule}`,
    '6. When refining an existing roadmap (currentDraft): keep course.id unchanged, and strictly preserve the exact stable id of every existing lesson that remains (even if renamed or reordered). Only mint new unique lsn-* IDs for newly added lessons.',
  ].join('\n');
}

function buildUserMessage(payload: RequestPayload): string {
  if (payload.action === 'generate') {
    const depthGuide: Record<GeneratePayload['depth'], string> = {
      compact: '5 to 8 focused lessons',
      standard: '8 to 14 well-paced lessons',
      deep: '15 to 24 comprehensive lessons covering fundamentals to applied practice',
    };
    const levelGuide: Record<GeneratePayload['level'], string> = {
      beginner: 'Beginner (assume minimal prior knowledge, explain foundations step by step)',
      intermediate: 'Intermediate (assume basics are known, focus on practical patterns and real workflows)',
      advanced: 'Advanced (focus on architecture, edge cases, optimization, and production mastery)',
    };

    const sourceHeading =
      payload.inputMode === 'syllabus'
        ? 'Raw syllabus / outline to structure into a VLT roadmap:'
        : 'Learning topic and goal:';

    return [
      'Create a new VLT learning roadmap.',
      `Target level: ${levelGuide[payload.level]}`,
      `Target size: ${depthGuide[payload.depth]}`,
      '',
      sourceHeading,
      payload.prompt.trim(),
    ].join('\n');
  }

  return [
    'Revise the following existing VLT roadmap based on the user instruction.',
    payload.preserveCourseId
      ? 'IMPORTANT: This roadmap belongs to an already-saved course. You MUST keep course.id identical and keep existing lesson IDs unchanged whenever those lessons remain.'
      : 'Keep course.id and unchanged lesson IDs stable so version tracking stays clean.',
    '',
    'Current roadmap draft (JSON):',
    JSON.stringify(payload.currentDraft, null, 2),
    '',
    'User revision instruction:',
    payload.instruction.trim(),
  ].join('\n');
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

function tryExtractJsonFromText(text: string): ModelStructuredOutput | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    if (parsed && typeof parsed === 'object') {
      if ('roadmap' in parsed && parsed.roadmap) {
        return parsed as ModelStructuredOutput;
      }
      if ('schemaVersion' in parsed && 'course' in parsed && 'lessons' in parsed) {
        return { roadmap: parsed as RoadmapFileV1 };
      }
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
    // plain text fallback
  }
  return errText.trim().slice(0, 220);
}

async function callAnthropicCompatible(params: {
  endpoint: string;
  apiKey: string;
  isCustomBaseUrl: boolean;
  model: string;
  systemPrompt: string;
  userMessage: string;
}): Promise<{ output: ModelStructuredOutput | null; usage: unknown; response: Response; rawErrorText?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': params.apiKey,
    'anthropic-version': '2023-06-01',
  };

  // Beberapa gateway router (seperti NextRouter/NewAPI) memeriksa header Bearer juga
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
      tools: [EMIT_ROADMAP_TOOL_ANTHROPIC],
      tool_choice: { type: 'tool', name: 'emit_roadmap' },
      messages: [{ role: 'user', content: params.userMessage }],
    }),
  });

  if (!response.ok) {
    const rawErrorText = await response.text();
    return { output: null, usage: null, response, rawErrorText };
  }

  const data = await response.json();
  const contentBlocks = Array.isArray(data?.content) ? data.content : [];
  const toolBlock = contentBlocks.find(
    (block: { type?: string; name?: string }) => block.type === 'tool_use' && block.name === 'emit_roadmap'
  );

  if (toolBlock?.input?.roadmap) {
    return {
      output: toolBlock.input as ModelStructuredOutput,
      usage: data.usage || null,
      response,
    };
  }

  // Fallback jika gateway mengembalikan JSON dalam blok teks
  const textBlock = contentBlocks.find((block: { type?: string; text?: string }) => block.type === 'text' && block.text);
  const parsedFallback = textBlock?.text ? tryExtractJsonFromText(textBlock.text) : null;

  return {
    output: parsedFallback,
    usage: data.usage || null,
    response,
  };
}

async function callOpenAICompatible(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userMessage: string;
}): Promise<{ output: ModelStructuredOutput | null; usage: unknown; response: Response; rawErrorText?: string }> {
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
      tools: [EMIT_ROADMAP_TOOL_OPENAI],
      tool_choice: { type: 'function', function: { name: 'emit_roadmap' } },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userMessage },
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
  const emitCall = toolCalls.find(
    (tc: { function?: { name?: string } }) => tc?.function?.name === 'emit_roadmap'
  );

  if (emitCall?.function?.arguments) {
    try {
      const parsedArgs =
        typeof emitCall.function.arguments === 'string'
          ? JSON.parse(emitCall.function.arguments)
          : emitCall.function.arguments;
      if (parsedArgs?.roadmap) {
        return {
          output: parsedArgs as ModelStructuredOutput,
          usage: data.usage || null,
          response,
        };
      }
    } catch {
      // Lanjut ke fallback content text
    }
  }

  const parsedFallback =
    typeof message?.content === 'string' ? tryExtractJsonFromText(message.content) : null;

  return {
    output: parsedFallback,
    usage: data.usage || null,
    response,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method tidak diizinkan. Gunakan POST.' }, 405);
  }

  try {
    // 1. Verifikasi autentikasi user Supabase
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

    // 2. Baca konfigurasi API provider dari Supabase Secrets
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'ANTHROPIC_API_KEY belum dipasang di Supabase Secrets. Tambahkan secret tersebut lalu coba lagi.',
        },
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

    // 3. Validasi request body
    const payload = (await req.json()) as RequestPayload;

    if (!payload || (payload.action !== 'generate' && payload.action !== 'refine')) {
      return jsonResponse({ error: 'Parameter action harus "generate" atau "refine".' }, 400);
    }

    if (payload.action === 'generate') {
      if (!payload.prompt || typeof payload.prompt !== 'string' || !payload.prompt.trim()) {
        return jsonResponse({ error: 'Topik atau silabus tidak boleh kosong.' }, 400);
      }
      if (payload.prompt.length > MAX_TOPIC_CHARS) {
        return jsonResponse(
          { error: `Input terlalu panjang (maksimal ${MAX_TOPIC_CHARS} karakter).` },
          400
        );
      }
    } else {
      if (!payload.currentDraft || !payload.currentDraft.course || !Array.isArray(payload.currentDraft.lessons)) {
        return jsonResponse({ error: 'Data currentDraft tidak valid untuk proses revisi.' }, 400);
      }
      if (!payload.instruction || typeof payload.instruction !== 'string' || !payload.instruction.trim()) {
        return jsonResponse({ error: 'Instruksi revisi tidak boleh kosong.' }, 400);
      }
      if (payload.instruction.length > MAX_INSTRUCTION_CHARS) {
        return jsonResponse(
          { error: `Instruksi revisi terlalu panjang (maksimal ${MAX_INSTRUCTION_CHARS} karakter).` },
          400
        );
      }
    }

    const language: 'id' | 'en' = payload.language === 'en' ? 'en' : 'id';
    const includeReferenceUrls = Boolean(payload.includeReferenceUrls);
    const systemPrompt = buildSystemPrompt(language, includeReferenceUrls);
    const userMessage = buildUserMessage(payload);

    // 4. Panggil provider (Anthropic native atau OpenAI-compatible router seperti NextRouter)
    const callResult =
      apiFormat === 'openai'
        ? await callOpenAICompatible({ endpoint, apiKey, model, systemPrompt, userMessage })
        : await callAnthropicCompatible({
            endpoint,
            apiKey,
            isCustomBaseUrl,
            model,
            systemPrompt,
            userMessage,
          });

    if (!callResult.response.ok) {
      const errText = callResult.rawErrorText || '';
      const detail = extractProviderErrorDetail(errText);
      console.error('[ai-roadmap] Provider API error:', callResult.response.status, endpoint, errText);

      if (callResult.response.status === 401) {
        return jsonResponse(
          {
            error: isCustomBaseUrl
              ? `API key ditolak oleh ${new URL(endpoint).host}. Periksa ANTHROPIC_API_KEY dan AI_API_FORMAT di Supabase Secrets.`
              : 'API key ditolak oleh api.anthropic.com. Jika kamu memakai router pihak ketiga (seperti NextRouter), pasang juga secret ANTHROPIC_BASE_URL di Supabase Secrets.',
          },
          502
        );
      }
      if (callResult.response.status === 429) {
        return jsonResponse({ error: 'Batas kuota permintaan API sedang penuh. Tunggu sebentar lalu coba lagi.' }, 429);
      }
      if (callResult.response.status === 402 || (callResult.response.status === 400 && errText.toLowerCase().includes('credit'))) {
        return jsonResponse({ error: 'Saldo kredit API tidak mencukupi. Periksa saldo di dashboard provider API-mu.' }, 402);
      }
      if (callResult.response.status === 404) {
        return jsonResponse(
          {
            error: `Endpoint atau model "${model}" tidak ditemukan (${new URL(endpoint).host}). Periksa ANTHROPIC_BASE_URL, AI_API_FORMAT, dan CLAUDE_MODEL. Detail: ${detail}`,
          },
          502
        );
      }

      return jsonResponse(
        {
          error: `Gagal memanggil API model "${model}" (status ${callResult.response.status})${detail ? `: ${detail}` : '.'}`,
        },
        502
      );
    }

    if (!callResult.output || !callResult.output.roadmap) {
      console.error('[ai-roadmap] Missing structured roadmap output from provider');
      return jsonResponse({ error: 'Model tidak mengembalikan struktur roadmap yang valid. Silakan coba ulang.' }, 502);
    }

    const existingLessonUrls = new Map<string, string>();
    if (payload.action === 'refine') {
      for (const l of payload.currentDraft.lessons) {
        if (l.referenceUrl) {
          existingLessonUrls.set(l.id, l.referenceUrl);
        }
      }
    }

    const sanitizedRoadmap = sanitizeRoadmapOutput(callResult.output.roadmap, {
      forcedCourseId:
        payload.action === 'refine' && payload.preserveCourseId
          ? payload.currentDraft.course.id
          : undefined,
      allowReferenceUrls: includeReferenceUrls,
      existingLessonUrls,
    });

    const changeSummary =
      typeof callResult.output.changeSummary === 'string' && callResult.output.changeSummary.trim()
        ? callResult.output.changeSummary.trim().replace(/\s*\u2014\s*/g, ', ')
        : payload.action === 'generate'
          ? 'Draf roadmap awal berhasil disusun.'
          : 'Revisi berhasil diterapkan pada draf roadmap.';

    return jsonResponse({
      roadmap: sanitizedRoadmap,
      changeSummary,
      model,
      usage: callResult.usage || null,
    });
  } catch (err) {
    console.error('[ai-roadmap] Unexpected error:', err);
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Terjadi kesalahan internal pada Edge Function.',
      },
      500
    );
  }
});
