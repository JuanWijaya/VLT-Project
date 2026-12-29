import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ListTree,
  BookOpen,
  FileText,
  RotateCcw,
  Download,
  CornerDownLeft,
  Check,
  AlertCircle,
  ExternalLink,
  Info,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import {
  generateRoadmapWithAI,
  refineRoadmapWithAI,
  computeDraftHighlights,
  downloadRoadmapJson,
  type AIInputMode,
  type AILevel,
  type AIDepth,
  type AILanguage,
} from '../../lib/roadmap/aiService';
import type { RoadmapFileV1 } from '../../lib/roadmap/types';
import './ai-roadmap-modal.css';

interface DraftVersion {
  version: number;
  roadmap: RoadmapFileV1;
  summary: string;
  model?: string;
}

interface AIRoadmapModalProps {
  isOpen: boolean;
  sessionId: number;
  onClose: () => void;
  initialCourseDraft?: RoadmapFileV1 | null;
  onFinalizeDraft: (roadmap: RoadmapFileV1, sourceLabel: string) => void;
}

const QUICK_REVISIONS_NEW: string[] = [
  'Ringkas jadi lebih padat',
  'Tambahkan 1 lesson proyek praktik di akhir',
  'Pecah materi yang terlalu luas jadi 2 lesson',
];

const QUICK_REVISIONS_EXPAND: string[] = [
  'Tambahkan 3 lesson lanjutan di akhir course',
  'Tambahkan lesson studi kasus praktik',
  'Rapikan urutan dan judul tanpa menghapus lesson lama',
];

export const AIRoadmapModal: React.FC<AIRoadmapModalProps> = ({
  isOpen,
  sessionId,
  onClose,
  initialCourseDraft = null,
  onFinalizeDraft,
}) => {
  const isExpandMode = Boolean(initialCourseDraft);

  // Step 1: Guided Form states
  const [inputMode, setInputMode] = useState<AIInputMode>('topic');
  const [promptText, setPromptText] = useState<string>('');
  const [level, setLevel] = useState<AILevel>('beginner');
  const [depth, setDepth] = useState<AIDepth>('standard');
  const [language, setLanguage] = useState<AILanguage>('id');
  const [includeReferenceUrls, setIncludeReferenceUrls] = useState<boolean>(false);

  // Step 2: Draft & Multi-Round Refinement states
  const [history, setHistory] = useState<DraftVersion[]>([]);
  const [revisionInput, setRevisionInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastSessionRef = useRef<number>(-1);
  const revisionInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Reset state hanya saat sesi baru dimulai (bukan saat kembali dari Preview & Merge)
  useEffect(() => {
    if (lastSessionRef.current === sessionId) return;
    lastSessionRef.current = sessionId;

    setInputMode('topic');
    setPromptText('');
    setLevel('beginner');
    setDepth('standard');
    setLanguage('id');
    setIncludeReferenceUrls(false);
    setRevisionInput('');
    setIsLoading(false);
    setLoadingMessage('');
    setErrorMessage(null);

    if (initialCourseDraft) {
      setHistory([
        {
          version: 0,
          roadmap: initialCourseDraft,
          summary:
            'Memuat struktur course tersimpan sebagai dasar revisi. Stable ID lesson eksisting akan dipertahankan agar progres belajarmu tetap aman.',
        },
      ]);
    } else {
      setHistory([]);
    }
  }, [sessionId, initialCourseDraft]);

  // Tutup modal dengan tombol Escape saat tidak sedang memproses permintaan
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  const currentEntry = history.length > 0 ? history[history.length - 1] : null;
  const previousEntry = history.length > 1 ? history[history.length - 2] : null;

  const lessonHighlights = useMemo(() => {
    if (!currentEntry) return new Map();
    return computeDraftHighlights(previousEntry?.roadmap ?? null, currentEntry.roadmap);
  }, [previousEntry, currentEntry]);

  if (!isOpen) return null;

  const inDraftStudio = Boolean(currentEntry);
  const canUndo = history.length > 1;
  const hasRevisedExpandDraft = !isExpandMode || (currentEntry !== null && currentEntry.version > 0);

  const handleGenerateInitial = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = promptText.trim();
    if (!trimmed) {
      setErrorMessage(
        inputMode === 'topic'
          ? 'Tuliskan topik atau tujuan belajar terlebih dahulu.'
          : 'Tempelkan daftar silabus atau materi mentah terlebih dahulu.'
      );
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setLoadingMessage('Menyusun draf roadmap awal dengan Claude Haiku...');

    try {
      const result = await generateRoadmapWithAI({
        inputMode,
        prompt: trimmed,
        level,
        depth,
        language,
        includeReferenceUrls,
      });

      setHistory([
        {
          version: 1,
          roadmap: result.roadmap,
          summary: result.changeSummary,
          model: result.model,
        },
      ]);
      setRevisionInput('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyusun roadmap. Coba ulangi beberapa saat lagi.'
      );
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  };

  const handleSendRevision = async (customInstruction?: string) => {
    if (!currentEntry) return;
    const trimmed = (customInstruction ?? revisionInput).trim();
    if (!trimmed) {
      setErrorMessage('Tuliskan instruksi revisi terlebih dahulu sebelum mengirim.');
      return;
    }

    const nextVersion = currentEntry.version + 1;
    setIsLoading(true);
    setErrorMessage(null);
    setLoadingMessage(`Menerapkan revisi ke draf v${nextVersion} dengan Claude Haiku...`);

    try {
      const result = await refineRoadmapWithAI({
        currentDraft: currentEntry.roadmap,
        instruction: trimmed,
        language,
        includeReferenceUrls,
        preserveCourseId: isExpandMode,
      });

      setHistory((prev) => [
        ...prev,
        {
          version: nextVersion,
          roadmap: result.roadmap,
          summary: result.changeSummary,
          model: result.model,
        },
      ]);
      setRevisionInput('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menerapkan revisi. Coba ulangi beberapa saat lagi.'
      );
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  };

  const handleUndoVersion = () => {
    if (!canUndo || isLoading) return;
    setErrorMessage(null);
    setHistory((prev) => prev.slice(0, -1));
  };

  const handleRestartForm = () => {
    if (isLoading || isExpandMode) return;
    setErrorMessage(null);
    setHistory([]);
    setRevisionInput('');
  };

  const handleApplyQuickRevision = (text: string) => {
    setRevisionInput(text);
    revisionInputRef.current?.focus();
  };

  const handleFinalize = () => {
    if (!currentEntry || isLoading || !hasRevisedExpandDraft) return;
    const versionTag = currentEntry.version > 0 ? `v${currentEntry.version}` : 'dasar';
    const sourceLabel = isExpandMode
      ? `Pengembangan AI ${versionTag} (${currentEntry.roadmap.course.id}.json)`
      : `Draf AI ${versionTag} (${currentEntry.roadmap.course.id}.json)`;
    onFinalizeDraft(currentEntry.roadmap, sourceLabel);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && !isLoading) {
      onClose();
    }
  };

  const quickChips = isExpandMode ? QUICK_REVISIONS_EXPAND : QUICK_REVISIONS_NEW;

  return (
    <div
      className="vlt-ai-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-roadmap-modal-title"
      onClick={handleBackdropClick}
    >
      <div className="vlt-ai-dialog">
        {/* Header */}
        <div className="vlt-ai-header">
          <div className="vlt-ai-header-left">
            <div className="vlt-ai-icon-box" aria-hidden="true">
              <ListTree size={20} />
            </div>
            <div>
              <h3 id="ai-roadmap-modal-title" className="vlt-ai-title">
                {isExpandMode ? 'Kembangkan Course dengan AI' : 'Susun Roadmap dengan AI'}
              </h3>
              <span className="vlt-ai-subtitle">
                {inDraftStudio
                  ? 'Revisi draf berkali-kali lewat prompt sampai cocok, lalu lanjut ke Preview & Merge.'
                  : 'Hasil akhir tetap mengikuti skema JSON v1.0 dan diverifikasi di Preview & Merge.'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="vlt-ai-close-btn"
            aria-label="Tutup modal susun roadmap"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="vlt-ai-body">
          {/* Error Banner */}
          {errorMessage && (
            <div className="vlt-ai-alert vlt-ai-alert-error" role="alert">
              <AlertCircle size={18} className="vlt-ai-alert-icon" aria-hidden="true" />
              <div className="vlt-ai-alert-content">{errorMessage}</div>
            </div>
          )}

          {/* Loading Banner */}
          {isLoading && (
            <div className="vlt-ai-alert vlt-ai-alert-info" role="status" aria-live="polite">
              <span className="vlt-ai-spinner vlt-ai-alert-icon" aria-hidden="true" />
              <div className="vlt-ai-alert-content">
                <strong>{loadingMessage}</strong>
                <div>Menunggu respons terstruktur sesuai kontrak skema v1.0.</div>
              </div>
            </div>
          )}

          {/* STEP 1: GUIDED FORM (hanya untuk buat course baru) */}
          {!currentEntry ? (
            <form id="vlt-ai-generate-form" onSubmit={handleGenerateInitial} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Mode Input */}
              <div className="vlt-ai-field">
                <span className="vlt-ai-label">Sumber Penyusunan</span>
                <div className="vlt-ai-mode-group" role="tablist" aria-label="Pilih sumber penyusunan roadmap">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'topic'}
                    disabled={isLoading}
                    onClick={() => setInputMode('topic')}
                    className={`vlt-ai-mode-btn ${inputMode === 'topic' ? 'is-active' : ''}`}
                  >
                    <BookOpen size={16} aria-hidden="true" />
                    <span>Dari Topik & Tujuan</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'syllabus'}
                    disabled={isLoading}
                    onClick={() => setInputMode('syllabus')}
                    className={`vlt-ai-mode-btn ${inputMode === 'syllabus' ? 'is-active' : ''}`}
                  >
                    <FileText size={16} aria-hidden="true" />
                    <span>Dari Silabus Mentah</span>
                  </button>
                </div>
              </div>

              {/* Prompt / Syllabus Textarea */}
              <div className="vlt-ai-field">
                <div className="vlt-ai-label-row">
                  <label htmlFor="vlt-ai-prompt" className="vlt-ai-label">
                    {inputMode === 'topic' ? 'Topik dan tujuan belajarmu' : 'Tempel silabus atau daftar materi'}
                  </label>
                  <span className="vlt-ai-hint">{promptText.length.toLocaleString('id-ID')} / 12.000 karakter</span>
                </div>
                <textarea
                  id="vlt-ai-prompt"
                  className="vlt-ai-textarea"
                  rows={inputMode === 'syllabus' ? 7 : 4}
                  maxLength={12000}
                  disabled={isLoading}
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isLoading) {
                      e.preventDefault();
                      handleGenerateInitial();
                    }
                  }}
                  placeholder={
                    inputMode === 'topic'
                      ? 'Contoh: Belajar Docker dan Docker Compose untuk backend Node.js, fokus praktik containerizing app dan database Postgres.'
                      : 'Tempel daftar bab buku, outline video kursus, atau catatan poin materi yang ingin dirapikan menjadi roadmap lesson.'
                  }
                />
              </div>

              {/* Parameter Grid */}
              <div className="vlt-ai-options-grid">
                <div className="vlt-ai-field">
                  <label htmlFor="vlt-ai-level" className="vlt-ai-label">
                    Level Materi
                  </label>
                  <select
                    id="vlt-ai-level"
                    className="vlt-ai-select"
                    disabled={isLoading}
                    value={level}
                    onChange={(e) => setLevel(e.target.value as AILevel)}
                  >
                    <option value="beginner">Pemula (dari dasar)</option>
                    <option value="intermediate">Menengah (praktis)</option>
                    <option value="advanced">Mahir (arsitektur & optimasi)</option>
                  </select>
                </div>

                <div className="vlt-ai-field">
                  <label htmlFor="vlt-ai-depth" className="vlt-ai-label">
                    Perkiraan Jumlah Lesson
                  </label>
                  <select
                    id="vlt-ai-depth"
                    className="vlt-ai-select"
                    disabled={isLoading}
                    value={depth}
                    onChange={(e) => setDepth(e.target.value as AIDepth)}
                  >
                    <option value="compact">Ringkas (5 sampai 8 lesson)</option>
                    <option value="standard">Standar (8 sampai 14 lesson)</option>
                    <option value="deep">Mendalam (15 sampai 24 lesson)</option>
                  </select>
                </div>

                <div className="vlt-ai-field">
                  <label htmlFor="vlt-ai-language" className="vlt-ai-label">
                    Bahasa Roadmap
                  </label>
                  <select
                    id="vlt-ai-language"
                    className="vlt-ai-select"
                    disabled={isLoading}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as AILanguage)}
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              {/* Optional Reference URL Checkbox (default unchecked) */}
              <label htmlFor="vlt-ai-ref-urls" className="vlt-ai-checkbox-row">
                <input
                  id="vlt-ai-ref-urls"
                  type="checkbox"
                  disabled={isLoading}
                  checked={includeReferenceUrls}
                  onChange={(e) => setIncludeReferenceUrls(e.target.checked)}
                />
                <span className="vlt-ai-checkbox-text">
                  <span className="vlt-ai-checkbox-title">Sertakan link dokumentasi resmi (opsional)</span>
                  <span className="vlt-ai-checkbox-desc">
                    Secara default field referenceUrl dikosongkan agar bebas link mati. Centang jika ingin Claude menambahkan link dokumentasi utama yang dikenal.
                  </span>
                </span>
              </label>
            </form>
          ) : (
            /* STEP 2: DRAFT & MULTI-ROUND REFINEMENT STUDIO */
            <>
              {/* Course Summary Card */}
              <div className="vlt-ai-draft-card">
                <div className="vlt-ai-draft-meta">
                  <div className="vlt-ai-draft-badges">
                    <Badge variant={currentEntry.version === 0 ? 'subtle' : 'primary'}>
                      {currentEntry.version === 0 ? 'Dasar Tersimpan' : `Draf v${currentEntry.version}`}
                    </Badge>
                    <Badge variant="subtle">{currentEntry.roadmap.lessons.length} Lesson</Badge>
                    <span className="vlt-ai-draft-id">ID: {currentEntry.roadmap.course.id}</span>
                  </div>

                  <div className="vlt-ai-draft-tools">
                    {canUndo && (
                      <button
                        type="button"
                        onClick={handleUndoVersion}
                        disabled={isLoading}
                        className="vlt-ai-btn vlt-ai-btn-secondary vlt-ai-btn-compact"
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Undo ke {previousEntry?.version === 0 ? 'Dasar' : `v${previousEntry?.version}`}</span>
                      </button>
                    )}

                    {!isExpandMode && (
                      <button
                        type="button"
                        onClick={handleRestartForm}
                        disabled={isLoading}
                        className="vlt-ai-btn vlt-ai-btn-subtle vlt-ai-btn-compact"
                      >
                        Ubah Form Awal
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="vlt-ai-draft-title">{currentEntry.roadmap.course.title}</h4>
                {currentEntry.roadmap.course.description && (
                  <p className="vlt-ai-draft-desc">{currentEntry.roadmap.course.description}</p>
                )}
              </div>

              {/* Latest Change Summary */}
              <div
                className={`vlt-ai-alert ${
                  currentEntry.version > 0 ? 'vlt-ai-alert-emerald' : 'vlt-ai-alert-info'
                }`}
              >
                <Info size={16} className="vlt-ai-alert-icon" aria-hidden="true" />
                <div className="vlt-ai-alert-content">
                  <strong>
                    {currentEntry.version === 0
                      ? 'Mode Kembangkan Course:'
                      : `Ringkasan Versi v${currentEntry.version}:`}
                  </strong>{' '}
                  {currentEntry.summary}
                </div>
              </div>

              {/* Reference URL toggle in draft studio too */}
              <label htmlFor="vlt-ai-ref-urls-refine" className="vlt-ai-checkbox-row">
                <input
                  id="vlt-ai-ref-urls-refine"
                  type="checkbox"
                  disabled={isLoading}
                  checked={includeReferenceUrls}
                  onChange={(e) => setIncludeReferenceUrls(e.target.checked)}
                />
                <span className="vlt-ai-checkbox-text">
                  <span className="vlt-ai-checkbox-title">Izinkan AI mengisi link dokumentasi resmi pada revisi berikutnya</span>
                  <span className="vlt-ai-checkbox-desc">
                    Link yang sudah ada pada lesson lama tetap dipertahankan kecuali kamu meminta mengubahnya.
                  </span>
                </span>
              </label>

              {/* Lesson List Preview */}
              <div className="vlt-ai-lessons-section">
                <div className="vlt-ai-lessons-header">
                  <span className="vlt-ai-label">
                    Daftar Lesson ({currentEntry.roadmap.lessons.length})
                  </span>
                  {lessonHighlights.size > 0 && (
                    <span className="vlt-ai-hint">
                      Menyorot {lessonHighlights.size} lesson yang ditambah atau diubah pada revisi terakhir
                    </span>
                  )}
                </div>

                <div className="vlt-ai-lessons-list">
                  {currentEntry.roadmap.lessons.map((lesson) => {
                    const delta = lessonHighlights.get(lesson.id);
                    const rowClass =
                      delta === 'added'
                        ? 'vlt-ai-lesson-row is-added'
                        : delta === 'changed'
                          ? 'vlt-ai-lesson-row is-changed'
                          : 'vlt-ai-lesson-row';

                    return (
                      <div key={lesson.id} className={rowClass}>
                        <div className="vlt-ai-lesson-main">
                          <span className="vlt-ai-lesson-num">{lesson.order}</span>
                          <div className="vlt-ai-lesson-text">
                            <span className="vlt-ai-lesson-title">{lesson.title}</span>
                            <div className="vlt-ai-lesson-sub">
                              <span className="vlt-ai-lesson-id">{lesson.id}</span>
                              {lesson.referenceUrl && (
                                <a
                                  href={lesson.referenceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="vlt-ai-ref-link"
                                >
                                  <span>Referensi</span>
                                  <ExternalLink size={12} aria-hidden="true" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        {delta === 'added' && <Badge variant="emerald">Baru</Badge>}
                        {delta === 'changed' && <Badge variant="primary">Diubah</Badge>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="vlt-ai-footer">
          {!currentEntry ? (
            <div className="vlt-ai-action-bar">
              <span className="vlt-ai-hint">Tips: tekan Ctrl+Enter untuk langsung menyusun draf.</span>
              <div className="vlt-ai-action-bar-group">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  className="vlt-ai-btn vlt-ai-btn-secondary"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="vlt-ai-generate-form"
                  disabled={isLoading || !promptText.trim()}
                  className="vlt-ai-btn vlt-ai-btn-primary"
                >
                  {isLoading ? (
                    <>
                      <span className="vlt-ai-spinner" aria-hidden="true" />
                      <span>Menyusun Draf...</span>
                    </>
                  ) : (
                    <>
                      <ListTree size={16} aria-hidden="true" />
                      <span>Susun Draf Roadmap</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Quick revision starters */}
              <div className="vlt-ai-quick-chips" aria-label="Contoh instruksi revisi cepat">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleApplyQuickRevision(chip)}
                    className="vlt-ai-chip"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Revision input + submit */}
              <div className="vlt-ai-field">
                <label htmlFor="vlt-ai-revision-input" className="vlt-ai-label">
                  Instruksi revisi berikutnya (bisa berkali-kali sampai cocok)
                </label>
                <div className="vlt-ai-revise-row">
                  <textarea
                    ref={revisionInputRef}
                    id="vlt-ai-revision-input"
                    className="vlt-ai-revise-input"
                    rows={2}
                    maxLength={2500}
                    disabled={isLoading}
                    value={revisionInput}
                    onChange={(e) => setRevisionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isLoading) {
                        e.preventDefault();
                        handleSendRevision();
                      }
                    }}
                    placeholder={
                      isExpandMode
                        ? 'Contoh: Tambahkan 3 lesson lanjutan soal testing dan deployment setelah lesson terakhir.'
                        : 'Contoh: Pecah lesson 3 jadi 2 bagian, hapus pengenalan dasar, lalu tambahkan proyek akhir.'
                    }
                  />
                  <button
                    type="button"
                    onClick={() => handleSendRevision()}
                    disabled={isLoading || !revisionInput.trim()}
                    className="vlt-ai-btn vlt-ai-btn-secondary"
                  >
                    <CornerDownLeft size={16} aria-hidden="true" />
                    <span>Kirim Revisi</span>
                  </button>
                </div>
              </div>

              {/* Finalize Action Bar */}
              <div className="vlt-ai-action-bar">
                <button
                  type="button"
                  onClick={() => downloadRoadmapJson(currentEntry.roadmap)}
                  disabled={isLoading}
                  className="vlt-ai-btn vlt-ai-btn-subtle"
                >
                  <Download size={16} aria-hidden="true" />
                  <span>Unduh .json</span>
                </button>

                <div className="vlt-ai-action-bar-group">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isLoading}
                    className="vlt-ai-btn vlt-ai-btn-secondary"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalize}
                    disabled={isLoading || !hasRevisedExpandDraft}
                    className="vlt-ai-btn vlt-ai-btn-primary"
                    title={
                      !hasRevisedExpandDraft
                        ? 'Kirim minimal 1 instruksi revisi terlebih dahulu sebelum menyimpan perubahan'
                        : 'Lanjutkan draf ini ke validasi dan Preview & Merge'
                    }
                  >
                    <Check size={16} aria-hidden="true" />
                    <span>Finalkan & Preview Merge</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
