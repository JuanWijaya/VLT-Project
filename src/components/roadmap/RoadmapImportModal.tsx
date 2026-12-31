import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  FileJson,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  AlertTriangle,
} from 'lucide-react';
import { validateRoadmapJSON } from '../../lib/roadmap/validator';
import { calculateRoadmapDiff } from '../../lib/roadmap/merger';
import { executeRoadmapImport, fetchCourseDetails, fetchUserCourses } from '../../lib/roadmap/service';
import type { RoadmapFileV1, RoadmapDiff, EnrichedLesson } from '../../lib/roadmap/types';
import { Badge } from '../common/Badge';

interface RoadmapImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onSuccess: (courseId?: string) => void;
  initialRoadmapData?: RoadmapFileV1 | null;
  initialSourceLabel?: string;
  onBackToSource?: () => void;
}

type Step = 'SELECT_FILE' | 'PREPARING_DIFF' | 'VALIDATION_ERROR' | 'PREVIEW_MERGE' | 'SUBMITTING' | 'SUCCESS';

export const RoadmapImportModal: React.FC<RoadmapImportModalProps> = ({
  isOpen,
  onClose,
  userId,
  onSuccess,
  initialRoadmapData = null,
  initialSourceLabel,
  onBackToSource,
}) => {
  const [step, setStep] = useState<Step>('SELECT_FILE');
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [validationErrors, setValidationErrors] = useState<Array<{ path: string; message: string }>>([]);
  const [validatedData, setValidatedData] = useState<RoadmapFileV1 | null>(null);
  const [diff, setDiff] = useState<RoadmapDiff | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const prepareRoadmapForMerge = useCallback(
    async (rawInput: string | RoadmapFileV1, sourceLabel: string, sizeBytes: number) => {
      setFileName(sourceLabel);
      setFileSize(sizeBytes);
      setIsProcessing(true);
      setErrorMessage(null);

      try {
        const validation = validateRoadmapJSON(rawInput);

        if (!validation.isValid) {
          setValidationErrors(validation.errors);
          setStep('VALIDATION_ERROR');
          return;
        }

        const data = validation.data;
        setValidatedData(data);

        const userCourses = await fetchUserCourses(userId);
        const existingCourse = userCourses.find((c) => c.stableId === data.course.id) || null;

        let existingLessons: EnrichedLesson[] = [];
        if (existingCourse) {
          const details = await fetchCourseDetails(existingCourse.id, userId);
          existingLessons = details.lessons;
        }

        const computedDiff = calculateRoadmapDiff(data, existingCourse, existingLessons);
        setDiff(computedDiff);
        setStep('PREVIEW_MERGE');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Gagal memproses berkas JSON.');
        setStep('VALIDATION_ERROR');
      } finally {
        setIsProcessing(false);
      }
    },
    [userId]
  );

  const handleClose = useCallback(() => {
    setStep('SELECT_FILE');
    setFileName('');
    setFileSize(0);
    setValidationErrors([]);
    setValidatedData(null);
    setDiff(null);
    setErrorMessage(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    if (initialRoadmapData) {
      setStep('PREPARING_DIFF');
      const serialized = JSON.stringify(initialRoadmapData);
      const label = initialSourceLabel || `Draf AI (${initialRoadmapData.course.id}.json)`;
      prepareRoadmapForMerge(initialRoadmapData, label, new Blob([serialized]).size);
    } else {
      setStep('SELECT_FILE');
      setFileName('');
      setFileSize(0);
      setValidationErrors([]);
      setValidatedData(null);
      setDiff(null);
      setErrorMessage(null);
    }
  }, [isOpen, initialRoadmapData, initialSourceLabel, prepareRoadmapForMerge]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'SUBMITTING') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, step, handleClose]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      await prepareRoadmapForMerge(text, file.name, file.size);
    };

    reader.onerror = () => {
      setErrorMessage('Gagal membaca berkas dari perangkat.');
      setStep('VALIDATION_ERROR');
      setIsProcessing(false);
    };

    reader.readAsText(file);
  };

  const handleConfirmMerge = async () => {
    if (!validatedData) return;

    setStep('SUBMITTING');
    try {
      const res = await executeRoadmapImport(validatedData, userId);
      if (!res.success) {
        throw new Error(res.error || 'Gagal menyimpan roadmap.');
      }
      setStep('SUCCESS');
      setTimeout(() => {
        onSuccess(res.courseId);
        handleClose();
      }, 1300);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
      setStep('PREVIEW_MERGE');
    }
  };

  return (
    <div
      className="vlt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Impor Roadmap Course"
      onClick={(e) => {
        if (e.target === e.currentTarget && step !== 'SUBMITTING') handleClose();
      }}
    >
      <div className="vlt-modal-panel" style={{ maxWidth: 680 }}>
        {/* Header */}
        <div style={{
          padding: '18px 22px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34,
              height: 34,
              borderRadius: 'var(--radius-md)',
              background: 'var(--primary-subtle)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }} aria-hidden="true">
              <FileJson size={18} />
            </div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Impor Roadmap JSON
            </h3>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="vlt-btn-icon"
            aria-label="Tutup modal impor"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 22, overflowY: 'auto', flex: 1 }}>
          {step === 'PREPARING_DIFF' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '52px 20px', gap: 12 }}>
              <div className="vlt-loading-ring" aria-hidden="true" />
              <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Menyiapkan pratinjau merge...</span>
            </div>
          )}

          {step === 'SELECT_FILE' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <label style={{
                border: '1.5px dashed var(--border-medium)',
                borderRadius: 'var(--radius-lg)',
                padding: '36px 20px',
                textAlign: 'center',
                background: 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
              }}>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  disabled={isProcessing}
                  style={{ display: 'none' }}
                />
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: '14px',
                  background: 'var(--primary-subtle)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }} aria-hidden="true">
                  <Upload size={22} />
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {isProcessing ? 'Memproses file...' : 'Pilih file JSON roadmap (.json)'}
                </div>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', maxWidth: 380 }}>
                  File akan divalidasi dengan skema v1.0 dan ditampilkan pratinjaunya sebelum disimpan.
                </span>
              </label>

              <div style={{
                background: 'var(--bg-subtle)',
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
              }}>
                Format wajib: <code>schemaVersion: &quot;1.0&quot;</code>, objek <code>course</code> (<code>id</code>, <code>title</code>), dan array <code>lessons</code> (<code>id</code>, <code>title</code>, <code>order</code>).
              </div>
            </div>
          )}

          {step === 'VALIDATION_ERROR' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{
                background: 'var(--accent-rose-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                color: 'var(--accent-rose-text)',
              }}>
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 2 }}>
                    Validasi format JSON gagal
                  </div>
                  <div style={{ fontSize: '0.8125rem' }}>
                    Perbaiki daftar kesalahan di bawah ini sebelum mengimpor ulang.
                  </div>
                </div>
              </div>

              <div style={{
                maxHeight: 220,
                overflowY: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: '0.8125rem',
                color: 'var(--accent-rose-text)',
              }}>
                {validationErrors.map((err, i) => (
                  <div key={i}>
                    <strong>[{err.path}]</strong> {err.message}
                  </div>
                ))}
                {errorMessage && <div>{errorMessage}</div>}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setStep('SELECT_FILE')} className="vlt-btn vlt-btn-secondary">
                  Pilih File Lain
                </button>
              </div>
            </div>
          )}

          {step === 'PREVIEW_MERGE' && diff && validatedData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {errorMessage && (
                <div style={{ background: 'var(--accent-rose-subtle)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.8125rem', color: 'var(--accent-rose-text)' }}>
                  {errorMessage}
                </div>
              )}

              <div style={{
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <Badge variant={diff.isNewCourse ? 'primary' : 'emerald'}>
                      {diff.isNewCourse ? 'Course Baru' : 'Pembaruan Course'}
                    </Badge>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                      {diff.course.stableId}
                    </span>
                  </div>
                  <h4 style={{ fontSize: '1rem', fontWeight: 700 }}>{diff.course.title}</h4>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {fileName} ({(fileSize / 1024).toFixed(1)} KB)
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
                <div style={{ padding: '10px 12px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-emerald)' }}>
                    +{diff.summary.totalNew}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Baru</div>
                </div>
                <div style={{ padding: '10px 12px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>
                    {diff.summary.totalUpdated}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Diperbarui</div>
                </div>
                <div style={{ padding: '10px 12px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                    {diff.summary.totalUnchanged}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Tetap</div>
                </div>
                {diff.summary.totalMissingFromSource > 0 && (
                  <div style={{ padding: '10px 12px', background: 'var(--accent-amber-subtle)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-amber-text)' }}>
                      {diff.summary.totalMissingFromSource}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent-amber-text)' }}>Hilang di file</div>
                  </div>
                )}
              </div>

              <div style={{
                maxHeight: 240,
                overflowY: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
              }}>
                {diff.lessons.newItems.map((item) => (
                  <div key={item.stableId} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>{item.order}. {item.title}</span>
                    <Badge variant="emerald">Baru</Badge>
                  </div>
                ))}
                {diff.lessons.updatedItems.map((item) => (
                  <div key={item.stableId} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>{item.order}. {item.title}</span>
                      {item.oldTitle && item.oldTitle !== item.title && (
                        <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                          Sebelumnya: {item.oldTitle}
                        </span>
                      )}
                    </div>
                    <Badge variant="primary">Diperbarui</Badge>
                  </div>
                ))}
                {diff.lessons.unchangedItems.map((item) => (
                  <div key={item.stableId} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, color: 'var(--text-secondary)' }}>
                    <span style={{ fontSize: '0.84rem' }}>{item.order}. {item.title}</span>
                    <Badge variant="subtle">Tetap</Badge>
                  </div>
                ))}
                {diff.lessons.missingFromSourceItems.map((item) => (
                  <div key={item.stableId} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: 'var(--accent-amber-subtle)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AlertTriangle size={14} style={{ color: 'var(--accent-amber-text)', flexShrink: 0 }} aria-hidden="true" />
                      <div>
                        <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--accent-amber-text)' }}>
                          {item.order}. {item.title}
                        </span>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--accent-amber-text)' }}>
                          Tetap disimpan di database meski tidak ada di file baru
                        </span>
                      </div>
                    </div>
                    <Badge variant="amber">Tinjau</Badge>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
                {onBackToSource && initialRoadmapData ? (
                  <button type="button" onClick={onBackToSource} className="vlt-btn vlt-btn-secondary">
                    <ArrowLeft size={15} aria-hidden="true" />
                    <span>Kembali ke Revisi AI</span>
                  </button>
                ) : (
                  <button type="button" onClick={() => setStep('SELECT_FILE')} className="vlt-btn vlt-btn-secondary">
                    Ganti File
                  </button>
                )}
                <button type="button" onClick={handleConfirmMerge} className="vlt-btn vlt-btn-primary">
                  Terapkan Perubahan
                </button>
              </div>
            </div>
          )}

          {step === 'SUBMITTING' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '52px 20px', gap: 12 }}>
              <div className="vlt-loading-ring" aria-hidden="true" />
              <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Menyimpan roadmap...</span>
            </div>
          )}

          {step === 'SUCCESS' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px 20px', gap: 12, textAlign: 'center' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--accent-emerald-subtle)', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
                <CheckCircle2 size={28} />
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Roadmap berhasil diterapkan</h4>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Status belajar lesson sebelumnya tetap terjaga.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
