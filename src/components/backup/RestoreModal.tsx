import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  AlertCircle,
  CheckCircle2,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { validateBackupFile, generateRestorePreview, restoreUserBackup } from '../../lib/backup/service';
import type { VLTBackupFileV1, BackupRestorePreview } from '../../types/backup';

interface RestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onRestored: () => void;
}

export const RestoreModal: React.FC<RestoreModalProps> = ({
  isOpen,
  onClose,
  userId,
  onRestored,
}) => {
  const [fileName, setFileName] = useState<string>('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [validatedBackup, setValidatedBackup] = useState<VLTBackupFileV1 | null>(null);
  const [preview, setPreview] = useState<BackupRestorePreview | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [restoreSuccess, setRestoreSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRestoring) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isRestoring, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setValidationErrors([]);
    setValidatedBackup(null);
    setPreview(null);
    setRestoreSuccess(false);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const result = validateBackupFile(text);
      if (!result.isValid) {
        setValidationErrors(result.errors);
      } else {
        setValidatedBackup(result.data);
        setPreview(generateRestorePreview(result.data));
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!validatedBackup) return;
    setIsRestoring(true);
    setValidationErrors([]);

    try {
      const res = await restoreUserBackup(userId, validatedBackup);
      if (res.success) {
        setRestoreSuccess(true);
        setTimeout(() => {
          onRestored();
          onClose();
        }, 1400);
      } else {
        setValidationErrors([res.message]);
      }
    } catch (err: unknown) {
      setValidationErrors([err instanceof Error ? err.message : 'Gagal memulihkan data backup.']);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleReset = () => {
    setFileName('');
    setValidationErrors([]);
    setValidatedBackup(null);
    setPreview(null);
    setRestoreSuccess(false);
  };

  return (
    <div
      className="vlt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Pulihkan data backup"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRestoring) onClose();
      }}
    >
      <div className="vlt-modal-panel">
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Pulihkan Data Backup</h3>
          <button type="button" onClick={onClose} className="vlt-btn-icon" aria-label="Tutup modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {restoreSuccess ? (
            <div style={{ padding: '32px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--accent-emerald-subtle)', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
                <CheckCircle2 size={26} />
              </div>
              <h4 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Pemulihan Selesai</h4>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Data backup berhasil digabungkan ke akunmu.
              </p>
            </div>
          ) : (
            <>
              {!preview ? (
                <label
                  style={{
                    border: '1.5px dashed var(--border-medium)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '32px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    background: 'var(--bg-subtle)',
                    textAlign: 'center',
                  }}
                >
                  <Upload size={26} style={{ color: 'var(--primary)' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Pilih file backup VLT (.json)
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Data yang sudah ada tidak akan dihapus saat penggabungan.
                  </span>
                  <input type="file" accept=".json" onChange={handleFileChange} style={{ display: 'none' }} />
                </label>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <FileText size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} aria-hidden="true" />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {fileName}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                          Diekspor {new Date(preview.exportedAt).toLocaleDateString('id-ID')}
                        </div>
                      </div>
                    </div>
                    <button type="button" onClick={handleReset} className="vlt-btn vlt-btn-secondary vlt-btn-sm">
                      Ganti
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))', gap: 10 }}>
                    {[
                      { label: 'Course', value: preview.coursesCount },
                      { label: 'Lesson', value: preview.lessonsCount },
                      { label: 'Jadwal', value: preview.schedulesCount },
                      { label: 'Deadline', value: preview.deadlinesCount },
                      { label: 'Sesi Fokus', value: preview.studySessionsCount },
                    ].map((item) => (
                      <div key={item.label} style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', textAlign: 'center' }}>
                        <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {item.value}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{item.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--accent-rose-subtle)',
                    color: 'var(--accent-rose-text)',
                    fontSize: '0.8125rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>File backup tidak valid</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {validationErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {!restoreSuccess && (
          <div
            style={{
              padding: '14px 22px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button type="button" onClick={onClose} className="vlt-btn vlt-btn-secondary" disabled={isRestoring}>
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={!validatedBackup || isRestoring}
              className="vlt-btn vlt-btn-primary"
            >
              {isRestoring ? (
                <>
                  <RefreshCw size={14} className="vlt-spin" aria-hidden="true" />
                  <span>Memulihkan...</span>
                </>
              ) : (
                <span>Pulihkan Data</span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
