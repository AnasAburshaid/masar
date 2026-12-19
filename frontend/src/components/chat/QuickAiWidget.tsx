'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { conversationService } from '@/services/api/conversations';
import { ApiError } from '@/services/api/errors';

interface QuickMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function QuickAiWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<QuickMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (pathname.startsWith('/chat')) {
    return null;
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    setErrorText(null);
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setIsSending(true);

    try {
      let activeConvId = conversationId;
      if (activeConvId === null) {
        const created = await conversationService.createConversation({
          title: trimmed.slice(0, 48),
        });
        activeConvId = created.id;
        setConversationId(created.id);
      }

      const response = await conversationService.sendMessage(activeConvId, {
        content: trimmed,
      });

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.assistant_message.content },
      ]);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.userMessage
          : 'Could not reach AI Mentor right now.';
      setErrorText(msg);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Quick AI Assistant"
          className="origin-bottom-right w-[calc(100vw-2rem)] max-w-[380px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--brand-highlight)]" aria-hidden="true" />
              <span className="text-xs font-semibold text-[var(--text-main)]">
                Quick Ask
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/chat"
                className="text-[11px] font-semibold text-[var(--brand-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] rounded"
              >
                Open AI Mentor
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Quick Ask"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] transition-colors duration-150 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="p-4 max-h-72 overflow-y-auto space-y-3 bg-[var(--bg-page)]">
            {messages.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Ask a quick question about any topic, or open the full AI Mentor workspace for roadmaps and document analysis.
              </p>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'ml-8 bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                      : 'mr-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-main)]'
                  }`}
                >
                  {m.content}
                </div>
              ))
            )}

            {isSending && (
              <div className="mr-4 rounded-xl px-3 py-2 text-xs text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                Thinking...
              </div>
            )}

            {errorText && (
              <div
                role="alert"
                className="rounded-xl px-3 py-2 text-xs text-[var(--status-danger-text)] bg-[var(--status-danger-bg)] border border-[var(--border-subtle)]"
              >
                {errorText}
              </div>
            )}
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a quick question..."
              aria-label="Quick question input"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/30 focus:border-[var(--brand-accent)]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send message"
              className="p-2 rounded-xl bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] disabled:opacity-40 transition-[background-color,opacity,transform] duration-150 active:scale-[0.97] cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </form>
        </div>
      )}

      {/* Compact Secondary Floating Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close Quick Ask' : 'Open Quick Ask assistant'}
        title="Quick Ask"
        className="h-11 px-3 sm:px-3.5 rounded-2xl bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] flex items-center gap-2 active:scale-[0.97] transition-[background-color,border-color,transform] duration-150 cursor-pointer"
      >
        {isOpen ? (
          <svg className="w-4 h-4 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <>
            <svg className="w-4 h-4 text-[var(--brand-highlight)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
            <span className="hidden sm:inline text-xs font-semibold">Quick Ask</span>
          </>
        )}
      </button>
    </div>
  );
}
