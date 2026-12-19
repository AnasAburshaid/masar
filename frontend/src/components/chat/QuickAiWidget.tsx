'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Send } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { Button, Input, InlineAlert } from '@/components/ui';
import { conversationService } from '@/services/api/conversations';
import { ApiError } from '@/services/api/errors';

interface QuickMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface QuickAiWidgetProps {
  open: boolean;
  onClose: () => void;
}

export function QuickAiWidget({ open, onClose }: QuickAiWidgetProps) {
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<QuickMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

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
    <Drawer
      open={open}
      onClose={onClose}
      title="Quick Ask"
      subtitle="Fast context-aware answers"
      side="right"
      headerActions={
        <Link
          href={conversationId ? `/chat?conversation=${conversationId}` : '/chat'}
          onClick={onClose}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[12px] font-medium text-[var(--brand-text)] hover:bg-[var(--brand-soft)] transition-colors"
        >
          <span>Full Mentor</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[var(--bg-page)]">
        {messages.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <p className="text-[13px] font-medium text-[var(--text-main)]">
              Fast technical clarification
            </p>
            <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
              Ask a quick question about any topic, or switch to the full AI Mentor for roadmap generation and document review.
            </p>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-[var(--radius-md)] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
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
          <div className="mr-4 rounded-[var(--radius-md)] px-3.5 py-2.5 text-[13px] text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            Thinking...
          </div>
        )}

        {errorText && (
          <InlineAlert
            variant="error"
            message={errorText}
            onDismiss={() => setErrorText(null)}
          />
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="shrink-0 p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
      >
        <Input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a quick question..."
          aria-label="Quick question input"
          className="flex-1"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!input.trim() || isSending}
          isLoading={isSending}
          aria-label="Send message"
        >
          {!isSending && <Send className="w-4 h-4" aria-hidden="true" />}
        </Button>
      </form>
    </Drawer>
  );
}
