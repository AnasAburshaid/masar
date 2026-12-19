'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { conversationService } from '@/services/api/conversations';
import { actionService } from '@/services/api/actions';
import {
  Conversation,
  ConversationDetail,
  ConversationMessage,
  PlanningQuestionnaire,
} from '@/types/conversation';
import { ActionProposal } from '@/types/action';
import { ActionProposalCard } from '@/components/chat/ActionProposalCard';
import { DocumentManagerModal } from '@/components/chat/DocumentManagerModal';
import { PlanningQuizCard } from '@/components/chat/PlanningQuizCard';
import { DocumentItem } from '@/types/document';
import { MarkdownRenderer } from '@/components/chat/MarkdownRenderer';
import { ApiError } from '@/services/api/errors';
import { buildChatTimeline } from '@/lib/chatTimeline';

const PROMPT_SUGGESTIONS = [
  {
    title: 'Plan a learning roadmap',
    description: 'Create a structured path based on your goals and weekly hours',
    prompt:
      'Help me plan a personalized learning roadmap. Ask me a few quick questions about my goals, current experience, and how many hours per week I can study.',
  },
  {
    title: 'Analyze resume or syllabus',
    description: 'Extract skills and spot gaps from an uploaded document',
    prompt:
      'Analyze my attached document (resume, syllabus, or spec) and propose an optimal, structured learning roadmap in Masar.',
  },
  {
    title: 'Refine existing journeys',
    description: 'Suggest new sections, topics, or hands-on projects',
    prompt:
      'Review my existing learning roadmaps in Masar and propose the next logical section and practical exercises to advance my skills.',
  },
  {
    title: 'Clarify a technical concept',
    description: 'Break down a system design or language topic step by step',
    prompt:
      'Explain how PostgreSQL implements Multi-Version Concurrency Control (MVCC) and how snapshot isolation prevents dirty reads.',
  },
];

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.detail || err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return fallback;
}

function formatRelativeTime(rawIso: string): string {
  const ts = Date.parse(rawIso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatMessageTime(rawIso: string): string {
  const ts = Date.parse(rawIso);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sortConversationsByActivity(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    const diff = Date.parse(b.updated_at) - Date.parse(a.updated_at);
    return Number.isNaN(diff) ? b.id - a.id : diff;
  });
}

function ChatWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [activeDetail, setActiveDetail] = useState<ConversationDetail | null>(null);
  const [proposals, setProposals] = useState<ActionProposal[]>([]);
  const [questionnairesByMsgId, setQuestionnairesByMsgId] = useState<
    Record<number, PlanningQuestionnaire>
  >({});
  const [submittedQuizMsgIds, setSubmittedQuizMsgIds] = useState<Record<number, boolean>>({});
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendingElapsedSec, setSendingElapsedSec] = useState(0);
  const [inputContent, setInputContent] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [activeDocument, setActiveDocument] = useState<DocumentItem | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);

  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeDetailRef = useRef<ConversationDetail | null>(null);
  const activeIdRef = useRef<number | null>(null);
  const cancelRenameRef = useRef(false);

  useEffect(() => {
    activeDetailRef.current = activeDetail;
  }, [activeDetail]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (!isSending) {
      queueMicrotask(() => setSendingElapsedSec(0));
      return;
    }
    const timer = window.setInterval(() => {
      setSendingElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isSending]);

  const timelineItems = useMemo(
    () => buildChatTimeline(activeDetail?.messages || [], proposals),
    [activeDetail?.messages, proposals]
  );

  // Scroll only the message thread container without scrolling outer layout chrome
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [timelineItems.length, isSending]);

  useEffect(() => {
    let isMounted = true;
    async function fetchList() {
      try {
        setIsLoadingList(true);
        const list = sortConversationsByActivity(
          await conversationService.listConversations()
        );
        if (isMounted) {
          setConversations(list);
          if (list.length > 0) {
            activeIdRef.current = list[0].id;
            setActiveId(list[0].id);
          }
        }
      } catch (err) {
        if (isMounted) {
          setErrorBanner(getErrorMessage(err, 'Failed to load conversations.'));
        }
      } finally {
        if (isMounted) {
          setIsLoadingList(false);
        }
      }
    }
    fetchList();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function fetchDetail() {
      if (!activeId) {
        queueMicrotask(() => {
          if (isMounted) {
            activeDetailRef.current = null;
            setActiveDetail(null);
          }
        });
        return;
      }
      if (activeDetailRef.current && activeDetailRef.current.id === activeId) {
        return;
      }
      try {
        setIsLoadingDetail(true);
        setErrorBanner(null);
        const [detail, fetchedProposals] = await Promise.all([
          conversationService.getConversation(activeId),
          actionService.listProposals(activeId).catch(() => []),
        ]);
        if (isMounted) {
          activeDetailRef.current = detail;
          setActiveDetail(detail);
          setProposals(fetchedProposals);
        }
      } catch (err) {
        if (isMounted) {
          setErrorBanner(getErrorMessage(err, 'Failed to load conversation history.'));
        }
      } finally {
        if (isMounted) {
          setIsLoadingDetail(false);
        }
      }
    }
    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [activeId]);

  const handleNewChat = async () => {
    try {
      setErrorBanner(null);
      setLastFailedPrompt(null);
      setIsEditingHeaderTitle(false);
      setRenamingId(null);
      const newConv = await conversationService.createConversation({ title: 'New Chat' });
      const newDetail: ConversationDetail = {
        ...newConv,
        messages: [],
      };
      activeIdRef.current = newConv.id;
      activeDetailRef.current = newDetail;
      setConversations((prev) => [newConv, ...prev.filter((c) => c.id !== newConv.id)]);
      setActiveId(newConv.id);
      setActiveDetail(newDetail);
      setProposals([]);
      setHistoryOpen(false);
      setTimeout(() => textareaRef.current?.focus(), 100);
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to create conversation.'));
    }
  };

  const handleRenameConversation = async (convId: number, rawTitle: string) => {
    const trimmed = rawTitle.trim();
    const existing = conversations.find((c) => c.id === convId);
    if (!trimmed || (existing && existing.title === trimmed)) {
      setRenamingId(null);
      setIsEditingHeaderTitle(false);
      return;
    }

    try {
      setIsSavingTitle(true);
      setErrorBanner(null);
      const updated = await conversationService.updateConversation(convId, {
        title: trimmed,
      });
      setConversations((prev) =>
        sortConversationsByActivity(
          prev.map((c) => (c.id === convId ? updated : c))
        )
      );
      if (activeIdRef.current === convId) {
        setActiveDetail((prev) => {
          if (!prev || prev.id !== convId) return prev;
          const next = { ...prev, title: updated.title, updated_at: updated.updated_at };
          activeDetailRef.current = next;
          return next;
        });
      }
      setRenamingId(null);
      setIsEditingHeaderTitle(false);
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to rename conversation.'));
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleDeleteConversation = async (convId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this conversation?')) return;
    try {
      await conversationService.deleteConversation(convId);
      const remaining = conversations.filter((c) => c.id !== convId);
      setConversations(remaining);
      if (activeId === convId) {
        if (remaining.length > 0) {
          setActiveId(remaining[0].id);
        } else {
          setActiveId(null);
          activeDetailRef.current = null;
          setActiveDetail(null);
        }
      }
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to delete conversation.'));
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? inputContent).trim();
    if (!content || isSending) return;

    setErrorBanner(null);
    setLastFailedPrompt(null);
    setInputContent('');

    let currentConvId = activeId;
    let targetConv = activeDetailRef.current;

    if (!currentConvId || !targetConv) {
      try {
        const newConv = await conversationService.createConversation({
          title: 'New Chat',
        });
        currentConvId = newConv.id;
        targetConv = { ...newConv, messages: [] };
        activeIdRef.current = newConv.id;
        activeDetailRef.current = targetConv;
        setConversations((prev) => [newConv, ...prev.filter((c) => c.id !== newConv.id)]);
        setActiveId(newConv.id);
        setActiveDetail(targetConv);
      } catch (err) {
        setErrorBanner(getErrorMessage(err, 'Failed to initialize conversation.'));
        setInputContent(content);
        setLastFailedPrompt(content);
        return;
      }
    }

    const tempUserMsg: ConversationMessage = {
      id: -Date.now(),
      conversation_id: currentConvId,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };

    const optimisticDetail: ConversationDetail = {
      ...targetConv,
      messages: [...targetConv.messages.filter((m) => m.id >= 0), tempUserMsg],
    };
    activeDetailRef.current = optimisticDetail;
    setActiveDetail(optimisticDetail);
    setIsSending(true);

    try {
      const result = await conversationService.sendMessage(currentConvId, {
        content,
        document_id: activeDocument?.id || null,
      });

      const resolvedTitle = result.conversation_title || targetConv.title;

      // Only mutate active thread state if the user is still viewing this conversation
      if (activeIdRef.current === currentConvId) {
        setActiveDetail((prev) => {
          const base = prev && prev.id === currentConvId ? prev : targetConv;
          const filtered = base.messages.filter((m) => m.id !== tempUserMsg.id);
          const updated: ConversationDetail = {
            ...base,
            title: resolvedTitle,
            updated_at: result.assistant_message.created_at,
            messages: [...filtered, result.user_message, result.assistant_message],
          };
          activeDetailRef.current = updated;
          return updated;
        });

        if (result.action_proposal) {
          setProposals((prev) => [
            ...prev.filter((p) => p.id !== result.action_proposal!.id),
            result.action_proposal!,
          ]);
        }

        if (result.planning_questions) {
          setQuestionnairesByMsgId((prev) => ({
            ...prev,
            [result.assistant_message.id]: result.planning_questions!,
          }));
        }
      }

      const updatedList = sortConversationsByActivity(
        await conversationService.listConversations()
      );
      setConversations(updatedList);
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to get a response from AI Mentor.'));
      setLastFailedPrompt(content);
      if (activeIdRef.current === currentConvId) {
        setActiveDetail((prev) => {
          if (!prev || prev.id !== currentConvId) return prev;
          const cleaned: ConversationDetail = {
            ...prev,
            messages: prev.messages.filter((m) => m.id !== tempUserMsg.id),
          };
          activeDetailRef.current = cleaned;
          return cleaned;
        });
      }
      if (!textToSend) {
        setInputContent(content);
      }
    } finally {
      setIsSending(false);
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  const handleApproveProposal = async (proposalId: number) => {
    if (!activeId) return;
    try {
      setErrorBanner(null);
      const response = await actionService.approveProposal(activeId, proposalId);
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? response.proposal : p))
      );
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to approve action proposal.'));
    }
  };

  const handleRejectProposal = async (proposalId: number) => {
    if (!activeId) return;
    try {
      setErrorBanner(null);
      const updated = await actionService.rejectProposal(activeId, proposalId);
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? updated : p))
      );
    } catch (err) {
      setErrorBanner(getErrorMessage(err, 'Failed to reject action proposal.'));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="relative flex-1 flex h-full min-h-0 overflow-hidden bg-[var(--bg-page)]">
      {/* Mobile History Drawer Backdrop */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-30 bg-zinc-950/40 backdrop-blur-xs lg:hidden"
          onClick={() => setHistoryOpen(false)}
        />
      )}

      {/* Conversations Column (Header pinned at top; only list scrolls) */}
      <aside
        className={`w-72 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col h-full min-h-0 ${
          historyOpen
            ? 'fixed inset-y-0 right-0 z-40 shadow-2xl lg:static lg:shadow-none'
            : 'hidden lg:flex'
        }`}
      >
        <div className="h-14 shrink-0 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-[var(--text-main)]">Chats</h2>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleNewChat}
              type="button"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
              </svg>
              <span>New chat</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              aria-label="Close chats panel"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] lg:hidden cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1">
          {isLoadingList ? (
            <div className="p-4 text-center text-xs text-[var(--text-muted)]">
              Loading chats...
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-5 text-center text-xs text-[var(--text-muted)] space-y-1">
              <p>No conversations yet.</p>
              <p>Start a new chat to plan your next milestone.</p>
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeId;
              const isRenaming = renamingId === conv.id;
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    if (isRenaming) return;
                    activeIdRef.current = conv.id;
                    setIsEditingHeaderTitle(false);
                    setActiveId(conv.id);
                    setHistoryOpen(false);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer border transition-colors text-xs ${
                    isActive
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] border-[var(--brand-border)] font-semibold'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]/60'
                  }`}
                >
                  {isRenaming ? (
                    <input
                      type="text"
                      value={renameDraft}
                      autoFocus
                      maxLength={150}
                      disabled={isSavingTitle}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          cancelRenameRef.current = false;
                          handleRenameConversation(conv.id, renameDraft);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelRenameRef.current = true;
                          setRenamingId(null);
                        }
                      }}
                      onBlur={() => {
                        if (cancelRenameRef.current) {
                          cancelRenameRef.current = false;
                          return;
                        }
                        handleRenameConversation(conv.id, renameDraft);
                      }}
                      aria-label="Conversation title"
                      className="w-full min-w-0 px-2 py-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] text-xs text-[var(--text-main)] font-medium focus:outline-none"
                    />
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate leading-snug">{conv.title}</p>
                        <p className="text-[10px] font-normal text-[var(--text-muted)] mt-0.5">
                          {formatRelativeTime(conv.updated_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cancelRenameRef.current = false;
                            setRenamingId(conv.id);
                            setRenameDraft(conv.title);
                          }}
                          aria-label="Rename conversation"
                          title="Rename conversation"
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteConversation(conv.id, e)}
                          aria-label="Delete conversation"
                          title="Delete conversation"
                          className="p-1 rounded text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Column (Pinned Header + Independent Scroll + Pinned Composer) */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 bg-[var(--bg-surface)]">
        {/* Pinned Chat Header */}
        <div className="h-14 shrink-0 px-4 sm:px-6 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-2 h-2 rounded-full bg-[var(--brand-highlight)] shrink-0" />
            {activeDetail && isEditingHeaderTitle ? (
              <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-md">
                <input
                  type="text"
                  value={headerTitleDraft}
                  autoFocus
                  maxLength={150}
                  disabled={isSavingTitle}
                  onChange={(e) => setHeaderTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRenameConversation(activeDetail.id, headerTitleDraft);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setIsEditingHeaderTitle(false);
                    }
                  }}
                  aria-label="Edit active conversation title"
                  className="w-full min-w-0 px-2.5 py-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-page)] text-sm font-medium text-[var(--text-main)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isSavingTitle}
                  onClick={() => handleRenameConversation(activeDetail.id, headerTitleDraft)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-medium shrink-0 cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  disabled={isSavingTitle}
                  onClick={() => setIsEditingHeaderTitle(false)}
                  className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-sm font-semibold text-[var(--text-main)] truncate">
                  {activeDetail?.title || 'AI Mentor'}
                </h1>
                {activeDetail && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderTitleDraft(activeDetail.title);
                      setIsEditingHeaderTitle(true);
                    }}
                    aria-label="Rename active conversation"
                    title="Rename conversation"
                    className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDocModalOpen(true)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeDocument
                  ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)]'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Documents</span>
              {activeDocument && <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)]" />}
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="lg:hidden px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-main)] cursor-pointer"
            >
              Chats
            </button>
          </div>
        </div>

        {/* Optional Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="shrink-0 mx-4 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3"
          >
            <span className="min-w-0 flex-1">{errorBanner}</span>
            <div className="flex items-center gap-2 shrink-0">
              {lastFailedPrompt && !isSending && (
                <button
                  type="button"
                  onClick={() => handleSendMessage(lastFailedPrompt)}
                  className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-colors cursor-pointer"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setErrorBanner(null);
                  setLastFailedPrompt(null);
                }}
                aria-label="Dismiss error"
                className="font-semibold hover:opacity-75 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Independently Scrollable Message Thread */}
        <div
          ref={messagesScrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
        >
          {isLoadingDetail ? (
            <div className="flex items-center justify-center h-full text-xs text-[var(--text-muted)]">
              Loading conversation...
            </div>
          ) : !activeDetail || timelineItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[55vh] text-center max-w-xl mx-auto space-y-6">
              <div className="w-11 h-11 rounded-2xl bg-[var(--brand-navy)] dark:bg-[var(--bg-subtle)] border border-[var(--brand-border)] flex items-center justify-center text-white">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--text-main)]">
                  How can I help with your learning?
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Plan a roadmap, analyze a document, or review difficult concepts.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {PROMPT_SUGGESTIONS.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleSendMessage(item.prompt)}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors text-left cursor-pointer"
                  >
                    <h3 className="text-xs font-semibold text-[var(--text-main)]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {timelineItems.map((item) => {
                if (item.kind === 'proposal') {
                  return (
                    <div key={item.key} className="pl-0 sm:pl-10">
                      <ActionProposalCard
                        proposal={item.proposal}
                        onApprove={handleApproveProposal}
                        onReject={handleRejectProposal}
                        onRequestEdit={(suggestion) => {
                          setInputContent(suggestion);
                          setTimeout(() => textareaRef.current?.focus(), 50);
                        }}
                      />
                    </div>
                  );
                }

                const msg = item.message;
                const isUser = msg.role === 'user';
                const quiz = !isUser ? questionnairesByMsgId[msg.id] : undefined;
                const isQuizSubmitted = Boolean(submittedQuizMsgIds[msg.id]);
                const timeLabel = formatMessageTime(msg.created_at);
                return (
                  <div key={item.key} className="space-y-2">
                    <div
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-7 h-7 rounded-lg bg-[var(--brand-navy)] dark:bg-[var(--bg-subtle)] border border-[var(--brand-border)] text-white flex-shrink-0 flex items-center justify-center text-[11px] font-bold mt-0.5">
                          AI
                        </div>
                      )}

                      <div
                        className={`min-w-0 rounded-2xl px-4 py-3 text-sm leading-relaxed max-w-[88%] sm:max-w-[84%] ${
                          isUser
                            ? 'bg-[var(--brand-accent)] text-[var(--brand-on-accent)]'
                            : 'bg-[var(--bg-page)] text-[var(--text-main)] border border-[var(--border-subtle)]'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-4 mb-1 text-[10px] font-medium ${
                            isUser
                              ? 'text-[var(--brand-on-accent)] opacity-85'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <span>{isUser ? 'You' : 'Masar AI'}</span>
                          {timeLabel && <span>{timeLabel}</span>}
                        </div>

                        {isUser ? (
                          <div className="whitespace-pre-wrap break-words text-xs sm:text-sm leading-relaxed">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="text-xs sm:text-sm min-w-0 overflow-hidden">
                            <MarkdownRenderer content={msg.content} />
                          </div>
                        )}
                      </div>
                    </div>

                    {quiz && !isQuizSubmitted && (
                      <div className="pl-10">
                        <PlanningQuizCard
                          questionnaire={quiz}
                          disabled={isSending}
                          onSubmit={(formattedAnswers) => {
                            setSubmittedQuizMsgIds((prev) => ({ ...prev, [msg.id]: true }));
                            handleSendMessage(formattedAnswers);
                          }}
                        />
                      </div>
                    )}

                    {quiz && isQuizSubmitted && (
                      <div className="pl-10">
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--text-muted)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--brand-highlight)]" />
                          <span>
                            Submitted {quiz.questions.length} planning{' '}
                            {quiz.questions.length === 1 ? 'answer' : 'answers'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {activeDetail.messages.length > 0 && !isSending && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        'What are the key trade-offs and edge cases to consider?'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                  >
                    Explore trade-offs
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        'Give me 3 hands-on exercises for this topic.'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                  >
                    Hands-on exercises
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        'Propose this as a structured learning journey with sections and topics in Masar.'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                  >
                    Create roadmap proposal
                  </button>
                </div>
              )}

              {isSending && (
                <div className="flex gap-3 justify-start">
                  <div className="w-7 h-7 rounded-lg bg-[var(--brand-navy)] dark:bg-[var(--bg-subtle)] border border-[var(--brand-border)] text-white flex-shrink-0 flex items-center justify-center text-[11px] font-bold">
                    AI
                  </div>
                  <div className="rounded-2xl px-4 py-3 bg-[var(--bg-page)] text-[var(--text-muted)] border border-[var(--border-subtle)] text-xs flex items-center gap-2.5">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] animate-pulse" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] animate-pulse [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-highlight)] animate-pulse [animation-delay:300ms]" />
                    </span>
                    <span>
                      {sendingElapsedSec >= 8
                        ? `Generating detailed response (${sendingElapsedSec}s)...`
                        : 'Masar AI is thinking...'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned Bottom Composer */}
        <div className="shrink-0 px-4 sm:px-6 lg:px-8 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="max-w-3xl mx-auto space-y-2">
            {activeDocument && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] text-xs text-[var(--brand-text)]">
                <span className="font-medium truncate max-w-xs">
                  Attached: {activeDocument.filename}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDocument(null)}
                  aria-label="Detach document"
                  className="ml-auto text-xs font-semibold hover:opacity-75 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 bg-[var(--bg-page)] rounded-xl border border-[var(--border-subtle)] focus-within:border-[var(--brand-accent)]  transition-colors p-2">
              <button
                type="button"
                onClick={() => setIsDocModalOpen(true)}
                disabled={isSending}
                title="Attach document"
                aria-label="Attach document"
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors flex-shrink-0 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </button>

              <textarea
                ref={textareaRef}
                value={inputContent}
                onChange={(e) => setInputContent(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask AI Mentor about your learning goals..."
                rows={1}
                disabled={isSending}
                className="flex-1 bg-transparent text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-sm resize-none focus:outline-none px-2 py-1.5 max-h-32"
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={!inputContent.trim() || isSending}
                type="button"
                className="px-4 py-2 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] disabled:opacity-40 text-white dark:text-white font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <span>{isSending ? 'Sending...' : 'Send'}</span>
              </button>
            </div>

            <p className="text-[11px] text-[var(--text-muted)] px-1">
              Enter to send · Shift + Enter for new line
            </p>
          </div>
        </div>
      </div>

      <DocumentManagerModal
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        activeDocumentId={activeDocument?.id || null}
        onSelectDocument={(doc) => setActiveDocument(doc)}
        onAttachAndPlan={(doc) => {
          setActiveDocument(doc);
          const prompt = `I have attached '${doc.filename}'. Please analyze its goals, phases, durations, topics, projects, and schedules first, and generate a complete structured learning roadmap in Masar preserving what is already specified.`;
          setInputContent(prompt);
          setTimeout(() => textareaRef.current?.focus(), 50);
        }}
      />
    </div>
  );
}

export default function ChatPage() {
  return (
    <ProtectedRoute>
      <AppLayout fullBleed>
        <ChatWorkspace />
      </AppLayout>
    </ProtectedRoute>
  );
}
