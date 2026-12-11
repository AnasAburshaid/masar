'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { conversationService } from '@/services/api/conversations';
import { ApiError } from '@/services/api/errors';

interface QuickMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface QuickAiWidgetProps {
  isOpen?: boolean;
  onToggle?: (open: boolean) => void;
}

export function QuickAiWidget({ isOpen: controlledOpen, onToggle }: QuickAiWidgetProps) {
  const pathname = usePathname();
  const [internalOpen, setInternalOpen] = useState(false);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<QuickMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = (next: boolean) => {
    setInternalOpen(next);
    if (onToggle) {
      onToggle(next);
    }
  };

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
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Quick AI Mentor"
          className="w-[330px] sm:w-[380px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_24px_60px_-15px_rgba(9,9,11,0.18)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-[var(--text-main)]">
                Quick AI Mentor
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/chat"
                className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Open full view
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Quick AI Mentor"
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-page)] transition-colors cursor-pointer"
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
                Ask a quick question about any topic, or open the full AI Mentor page for roadmaps and document analysis.
              </p>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'ml-8 bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950'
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
              <div className="rounded-xl px-3 py-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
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
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything..."
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 dark:focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send message"
              className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Icon */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? 'Close Quick AI Mentor' : 'Open Quick AI Mentor'}
        title="Quick AI Mentor"
        className="h-12 px-4 rounded-2xl bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 shadow-[0_12px_30px_-8px_rgba(9,9,11,0.35)] flex items-center gap-2 active:scale-[0.96] transition-all cursor-pointer"
      >
        {isOpen ? (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
            <span className="text-xs font-semibold">AI Mentor</span>
          </>
        )}
      </button>
    </div>
  );
}
