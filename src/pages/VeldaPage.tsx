import React, { useState, useEffect, useRef } from 'react';
import {
  RotateCcw,
  ArrowUp,
  AlertCircle,
  X,
  CalendarPlus,
  ListTree,
  Clock,
  CheckSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  loadVeldaSession,
  saveVeldaSession,
  clearVeldaSession,
  sendVeldaMessage,
  executeVeldaAction,
  findLatestPendingRoadmap,
} from '../lib/velda/service';
import { VeldaActionCard } from '../components/velda/VeldaActionCard';
import type { NavPage } from '../types';
import type { VeldaChatMessage, VeldaActionCardItem } from '../types/velda';
import './velda-page.css';

interface VeldaPageProps {
  onNavigate: (page: NavPage) => void;
  onOpenCourse: (courseId: string) => void;
}

const QUICK_STARTERS: Array<{
  label: string;
  template: string;
  icon: React.ElementType;
}> = [
  {
    label: 'Tugas & deadline',
    template: 'Aku punya tugas [nama tugas] dengan deadline [tanggal], jadwalkan aku kerjain [hari] jam [mulai] sampai [selesai]',
    icon: CalendarPlus,
  },
  {
    label: 'Susun course baru',
    template: 'Buatkan course belajar [topik] untuk level [pemula/menengah] sekitar [jumlah] lesson',
    icon: ListTree,
  },
  {
    label: 'Cek deadline & progres',
    template: 'Deadline terdekat, jadwal aktif, dan progres course-ku sekarang gimana?',
    icon: Clock,
  },
  {
    label: 'Update status lesson',
    template: 'Tandai lesson [judul/nomor lesson] pada course [nama course] menjadi selesai',
    icon: CheckSquare,
  },
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const VeldaPage: React.FC<VeldaPageProps> = ({ onNavigate, onOpenCourse }) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<VeldaChatMessage[]>([]);
  const [inputValue, setInputValue] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setMessages(loadVeldaSession(user.id));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    saveVeldaSession(user.id, messages);
  }, [user, messages]);

  useEffect(() => {
    if (messages.length > 0 || isSending) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending]);

  // Auto-fit textarea height up to 160px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputValue]);

  const handleSend = async (overrideText?: string) => {
    if (!user || isSending) return;
    const text = (overrideText ?? inputValue).trim();
    if (!text) return;

    const userMessage: VeldaChatMessage = {
      id: createId('usr'),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMessage];
    const activeDraftRoadmap = findLatestPendingRoadmap(messages);

    setMessages(nextHistory);
    setInputValue('');
    setErrorMessage(null);
    setIsSending(true);

    try {
      const response = await sendVeldaMessage({
        history: nextHistory,
        activeDraftRoadmap,
      });

      const actionCards: VeldaActionCardItem[] = response.proposedActions.map((act) => ({
        id: createId('act'),
        action: act,
        status: 'pending',
      }));

      const assistantMessage: VeldaChatMessage = {
        id: createId('vld'),
        role: 'assistant',
        content: response.reply,
        createdAt: new Date().toISOString(),
        ...(actionCards.length > 0 ? { actions: actionCards } : {}),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengirim pesan ke Velda AI.'
      );
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const updateCardById = (
    cardId: string,
    updater: (card: VeldaActionCardItem) => VeldaActionCardItem
  ) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (!msg.actions) return msg;
        const hasCard = msg.actions.some((c) => c.id === cardId);
        if (!hasCard) return msg;
        return {
          ...msg,
          actions: msg.actions.map((c) => (c.id === cardId ? updater(c) : c)),
        };
      })
    );
  };

  const handleConfirmCard = async (cardId: string) => {
    if (!user) return;
    let targetCard: VeldaActionCardItem | null = null;
    for (const msg of messages) {
      const found = msg.actions?.find((c) => c.id === cardId);
      if (found) {
        targetCard = found;
        break;
      }
    }
    if (!targetCard || targetCard.status === 'confirming' || targetCard.status === 'confirmed') {
      return;
    }

    updateCardById(cardId, (c) => ({
      ...c,
      status: 'confirming',
      errorMessage: undefined,
    }));

    try {
      const result = await executeVeldaAction(targetCard.action, user.id);
      updateCardById(cardId, (c) => ({
        ...c,
        status: 'confirmed',
        resultMessage: result.message,
        targetPage: result.targetPage,
        targetCourseId: result.targetCourseId,
      }));
    } catch (err) {
      updateCardById(cardId, (c) => ({
        ...c,
        status: 'error',
        errorMessage:
          err instanceof Error ? err.message : 'Gagal menyimpan aksi ke database VLT.',
      }));
    }
  };

  const handleCancelCard = (cardId: string) => {
    updateCardById(cardId, (c) => ({
      ...c,
      status: 'cancelled',
      errorMessage: undefined,
    }));
  };

  const handleResetSession = () => {
    if (!user || isSending || messages.length === 0) return;
    clearVeldaSession(user.id);
    setMessages([]);
    setErrorMessage(null);
    setInputValue('');
    inputRef.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  const handleFillTemplate = (template: string) => {
    setInputValue(template);
    setErrorMessage(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(template.length, template.length);
    });
  };

  const renderComposer = () => (
    <form className="velda-composer-card" onSubmit={handleFormSubmit}>
      <textarea
        ref={inputRef}
        id="velda-composer-input"
        aria-label="Pesan untuk Velda AI"
        className="velda-composer-textarea"
        rows={1}
        maxLength={6000}
        disabled={isSending}
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
          }
        }}
        placeholder="Tulis jadwal, deadline, ide course, atau tanyakan progresmu..."
      />

      <button
        type="submit"
        disabled={isSending || !inputValue.trim()}
        className="velda-send-circle"
        aria-label="Kirim pesan ke Velda AI"
        title="Kirim pesan"
      >
        <ArrowUp size={18} aria-hidden="true" />
      </button>
    </form>
  );

  const isEmpty = messages.length === 0;

  return (
    <section className="velda-canvas" aria-label="Velda AI">
      {isEmpty ? (
        <div className="velda-empty-stage">
          <div className="velda-empty-header">
            <h1 className="velda-empty-title">Mau atur apa, Velgryn?</h1>
          </div>

          {errorMessage && (
            <div className="velda-error-notice" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{errorMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Tutup pesan error"
                style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'inherit' }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          {renderComposer()}

          <div className="velda-quick-row" aria-label="Template perintah cepat">
            {QUICK_STARTERS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled={isSending}
                  onClick={() => handleFillTemplate(item.template)}
                  className="velda-quick-pill"
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Minimal Floating Session Header */}
          <div className="velda-session-bar">
            <div className="velda-session-identity">
              <span className="velda-monogram" aria-hidden="true">V</span>
              <h2 className="velda-session-name">Velda AI</h2>
            </div>

            <button
              type="button"
              onClick={handleResetSession}
              disabled={isSending}
              className="velda-new-chat-btn"
              title="Mulai sesi obrolan baru"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Obrolan Baru</span>
            </button>
          </div>

          {/* Editorial Scrollable Stream */}
          <div className="velda-stream">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="velda-turn-user">
                  <div className="velda-user-bubble">{msg.content}</div>
                </div>
              ) : (
                <div key={msg.id} className="velda-turn-assistant">
                  <span className="velda-avatar" aria-hidden="true">V</span>
                  <div className="velda-assistant-body">
                    <div className="velda-prose">{msg.content}</div>

                    {msg.actions && msg.actions.length > 0 && (
                      <div className="velda-actions-stack">
                        {msg.actions.map((card) => (
                          <VeldaActionCard
                            key={card.id}
                            card={card}
                            onConfirm={handleConfirmCard}
                            onCancel={handleCancelCard}
                            onNavigate={onNavigate}
                            onOpenCourse={onOpenCourse}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {isSending && (
              <div className="velda-turn-assistant" role="status" aria-live="polite">
                <span className="velda-avatar" aria-hidden="true">V</span>
                <div className="velda-loading-row">
                  <span className="velda-spinner" aria-hidden="true" />
                  <span>Velda sedang memproses...</span>
                </div>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {/* Bottom Floating Composer */}
          <div className="velda-composer-dock">
            {errorMessage && (
              <div className="velda-error-notice" role="alert">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{errorMessage}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  aria-label="Tutup pesan error"
                  style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'inherit' }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            )}

            {renderComposer()}
          </div>
        </>
      )}
    </section>
  );
};
