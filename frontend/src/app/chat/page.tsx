'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  FileText,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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
import {
  Badge,
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  InlineAlert,
} from '@/components/ui';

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

  // Track sending & errors per conversation to isolate switching while in flight
  const [sendingConvIds, setSendingConvIds] = useState<Record<number, boolean>>({});
  const [isInitializingConv, setIsInitializingConv] = useState(false);
  const [sendingElapsedSec, setSendingElapsedSec] = useState(0);
  const [errorByConvKey, setErrorByConvKey] = useState<Record<string, string | null>>({});
  const [failedPromptByConvKey, setFailedPromptByConvKey] = useState<
    Record<string, string | null>
  >({});

  const [inputContent, setInputContent] = useState('');
  const [isDesktopHistoryOpen, setIsDesktopHistoryOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [isDocDrawerOpen, setIsDocDrawerOpen] = useState(false);
  const [activeDocument, setActiveDocument] = useState<DocumentItem | null>(null);

  // Rename & Delete dialogs
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [pendingDeleteConv, setPendingDeleteConv] = useState<Conversation | null>(null);
  const [isDeletingConv, setIsDeletingConv] = useState(false);

  // Scroll tracking (never interrupt reading older messages)
  const [isNearBottom, setIsNearBottom] = useState(true);
  const isNearBottomRef = useRef(true);
  const forceScrollNextRef = useRef(false);

  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeDetailRef = useRef<ConversationDetail | null>(null);
  const activeIdRef = useRef<number | null>(null);
  const detailFetchSeqRef = useRef(0);
  const cancelRenameRef = useRef(false);

  const activeErrorKey = activeId !== null ? String(activeId) : 'new';
  const activeErrorBanner = errorByConvKey[activeErrorKey] ?? null;
  const activeFailedPrompt = failedPromptByConvKey[activeErrorKey] ?? null;
  const isActiveSending = isInitializingConv || Boolean(activeId && sendingConvIds[activeId]);

  const setConvError = (convKey: string, msg: string | null) => {
    setErrorByConvKey((prev) => ({ ...prev, [convKey]: msg }));
  };

  const setConvFailedPrompt = (convKey: string, prompt: string | null) => {
    setFailedPromptByConvKey((prev) => ({ ...prev, [convKey]: prompt }));
  };

  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [inputContent, adjustTextareaHeight]);

  useEffect(() => {
    activeDetailRef.current = activeDetail;
  }, [activeDetail]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (!isActiveSending) {
      queueMicrotask(() => setSendingElapsedSec(0));
      return;
    }
    const timer = window.setInterval(() => {
      setSendingElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActiveSending]);

  const timelineItems = useMemo(
    () => buildChatTimeline(activeDetail?.messages || [], proposals),
    [activeDetail?.messages, proposals]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = messagesScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setIsNearBottom(true);
  }, []);

  const handleThreadScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setIsNearBottom(nearBottom);
  };

  // Auto-scroll only when the user just sent a prompt/switched threads or was already near the bottom
  useEffect(() => {
    if (forceScrollNextRef.current || isNearBottomRef.current) {
      forceScrollNextRef.current = false;
      requestAnimationFrame(() => scrollToBottom('smooth'));
    }
  }, [timelineItems.length, isActiveSending, scrollToBottom]);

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
          } else {
            // Collapse empty history drawer automatically so the welcome canvas stays clean
            setIsDesktopHistoryOpen(false);
          }
        }
      } catch (err) {
        if (isMounted) {
          setConvError('new', getErrorMessage(err, 'Failed to load conversations.'));
        }
      } finally {
        if (isMounted) {
          setIsLoadingList(false);
        }
      }
    }
    void fetchList();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const fetchSeq = ++detailFetchSeqRef.current;
    let isMounted = true;

    async function fetchDetail() {
      if (!activeId) {
        queueMicrotask(() => {
          if (isMounted && detailFetchSeqRef.current === fetchSeq) {
            activeDetailRef.current = null;
            setActiveDetail(null);
            setProposals([]);
          }
        });
        return;
      }

      if (activeDetailRef.current && activeDetailRef.current.id === activeId) {
        return;
      }

      try {
        setIsLoadingDetail(true);
        setProposals([]);
        const [detail, fetchedProposals] = await Promise.all([
          conversationService.getConversation(activeId),
          actionService.listProposals(activeId).catch(() => []),
        ]);
        if (
          isMounted &&
          detailFetchSeqRef.current === fetchSeq &&
          activeIdRef.current === activeId
        ) {
          activeDetailRef.current = detail;
          setActiveDetail(detail);
          setProposals(fetchedProposals);
          forceScrollNextRef.current = true;
        }
      } catch (err) {
        if (
          isMounted &&
          detailFetchSeqRef.current === fetchSeq &&
          activeIdRef.current === activeId
        ) {
          setConvError(
            String(activeId),
            getErrorMessage(err, 'Failed to load conversation history.')
          );
        }
      } finally {
        if (isMounted && detailFetchSeqRef.current === fetchSeq) {
          setIsLoadingDetail(false);
        }
      }
    }

    void fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [activeId]);

  const selectConversation = (convId: number) => {
    if (renamingId !== null || convId === activeId) {
      setMobileHistoryOpen(false);
      return;
    }
    activeIdRef.current = convId;
    setIsEditingHeaderTitle(false);
    setActiveId(convId);
    setMobileHistoryOpen(false);
    forceScrollNextRef.current = true;
  };

  const handleNewChat = async () => {
    try {
      setConvError(activeErrorKey, null);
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
      setMobileHistoryOpen(false);
      setTimeout(() => textareaRef.current?.focus(), 80);
    } catch (err) {
      setConvError(activeErrorKey, getErrorMessage(err, 'Failed to create conversation.'));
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
      setConvError(String(convId), null);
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
      setConvError(String(convId), getErrorMessage(err, 'Failed to rename conversation.'));
    } finally {
      setIsSavingTitle(false);
    }
  };

  const executeDeleteConversation = async () => {
    if (!pendingDeleteConv) return;
    const targetId = pendingDeleteConv.id;
    setIsDeletingConv(true);
    try {
      await conversationService.deleteConversation(targetId);
      const remaining = conversations.filter((c) => c.id !== targetId);
      setConversations(remaining);
      setPendingDeleteConv(null);
      if (activeIdRef.current === targetId) {
        if (remaining.length > 0) {
          activeIdRef.current = remaining[0].id;
          setActiveId(remaining[0].id);
        } else {
          activeIdRef.current = null;
          activeDetailRef.current = null;
          setActiveId(null);
          setActiveDetail(null);
          setProposals([]);
        }
      }
    } catch (err) {
      setConvError(activeErrorKey, getErrorMessage(err, 'Failed to delete conversation.'));
    } finally {
      setIsDeletingConv(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? inputContent).trim();
    if (!content || isActiveSending) return;

    let currentConvId = activeIdRef.current;
    let targetConv = activeDetailRef.current;

    if (!currentConvId || !targetConv) {
      try {
        setIsInitializingConv(true);
        setConvError('new', null);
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
        setIsDesktopHistoryOpen(true);
      } catch (err) {
        setConvError('new', getErrorMessage(err, 'Failed to initialize conversation.'));
        setConvFailedPrompt('new', content);
        if (!textToSend) setInputContent(content);
        setIsInitializingConv(false);
        return;
      } finally {
        setIsInitializingConv(false);
      }
    }

    const convKey = String(currentConvId);
    setConvError(convKey, null);
    setConvFailedPrompt(convKey, null);
    if (!textToSend) {
      setInputContent('');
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
    if (activeIdRef.current === currentConvId) {
      activeDetailRef.current = optimisticDetail;
      setActiveDetail(optimisticDetail);
      forceScrollNextRef.current = true;
    }

    setSendingConvIds((prev) => ({ ...prev, [currentConvId!]: true }));

    try {
      const result = await conversationService.sendMessage(currentConvId, {
        content,
        document_id: activeDocument?.id || null,
      });

      const resolvedTitle = result.conversation_title || targetConv.title;

      // Only mutate visible thread state if user is still viewing this exact conversation
      if (activeIdRef.current === currentConvId) {
        setActiveDetail((prev) => {
          const base = prev && prev.id === currentConvId ? prev : targetConv!;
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
      setConvError(convKey, getErrorMessage(err, 'Failed to get a response from AI Mentor.'));
      setConvFailedPrompt(convKey, content);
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
        if (!textToSend) {
          setInputContent(content);
        }
      }
    } finally {
      setSendingConvIds((prev) => {
        const next = { ...prev };
        delete next[currentConvId!];
        return next;
      });
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  const handleApproveProposal = async (proposalId: number) => {
    const targetConvId = activeIdRef.current;
    if (!targetConvId) return;
    try {
      setConvError(String(targetConvId), null);
      const response = await actionService.approveProposal(targetConvId, proposalId);
      if (activeIdRef.current === targetConvId) {
        setProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? response.proposal : p))
        );
      }
    } catch (err) {
      setConvError(
        String(targetConvId),
        getErrorMessage(err, 'Failed to approve action proposal.')
      );
    }
  };

  const handleRejectProposal = async (proposalId: number) => {
    const targetConvId = activeIdRef.current;
    if (!targetConvId) return;
    try {
      setConvError(String(targetConvId), null);
      const updated = await actionService.rejectProposal(targetConvId, proposalId);
      if (activeIdRef.current === targetConvId) {
        setProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? updated : p))
        );
      }
    } catch (err) {
      setConvError(
        String(targetConvId),
        getErrorMessage(err, 'Failed to reject action proposal.')
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const renderConversationRow = (conv: Conversation) => {
    const isActive = conv.id === activeId;
    const isRenaming = renamingId === conv.id;
    const isSendingHere = Boolean(sendingConvIds[conv.id]);

    return (
      <div
        key={conv.id}
        onClick={() => selectConversation(conv.id)}
        className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-md)] cursor-pointer border transition-colors text-[13px] ${
          isActive
            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] border-[var(--brand-border)] font-medium'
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
                void handleRenameConversation(conv.id, renameDraft);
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
              void handleRenameConversation(conv.id, renameDraft);
            }}
            aria-label="Conversation title"
            className="w-full min-w-0 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-main)] font-medium focus:outline-none"
          />
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate leading-snug">{conv.title}</p>
              <p className="text-[11px] font-normal text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                <span>{formatRelativeTime(conv.updated_at)}</span>
                {isSendingHere && (
                  <span className="text-[var(--brand-text)] font-medium">· Reply pending</span>
                )}
              </p>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
            >
              <DropdownMenu
                align="right"
                label={`Actions for ${conv.title}`}
                trigger={
                  <IconButton label={`Options for ${conv.title}`}>
                    <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  </IconButton>
                }
              >
                <DropdownMenuItem
                  icon={<Pencil className="w-3.5 h-3.5" />}
                  onClick={() => {
                    cancelRenameRef.current = false;
                    setRenamingId(conv.id);
                    setRenameDraft(conv.title);
                  }}
                >
                  Rename
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  danger
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => setPendingDeleteConv(conv)}
                >
                  Delete conversation
                </DropdownMenuItem>
              </DropdownMenu>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex-1 flex h-full min-h-0 overflow-hidden bg-[var(--bg-page)]">
      {/* Mobile History Overlay */}
      {mobileHistoryOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileHistoryOpen(false)}
        />
      )}

      {/* Collapsible Conversation History Rail */}
      <aside
        aria-label="Conversation history"
        className={`w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col h-full min-h-0 ${
          mobileHistoryOpen
            ? 'fixed inset-y-0 left-0 z-40 shadow-[var(--shadow-popover)] lg:static lg:shadow-none'
            : isDesktopHistoryOpen
              ? 'hidden lg:flex'
              : 'hidden'
        }`}
      >
        <div className="h-14 shrink-0 px-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
            Conversations
          </span>
          <div className="flex items-center gap-1">
            <Button variant="primary" size="sm" onClick={() => void handleNewChat()}>
              <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>New</span>
            </Button>
            <IconButton
              label="Close conversation history"
              onClick={() => setMobileHistoryOpen(false)}
              className="lg:hidden"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </IconButton>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {isLoadingList ? (
            <div className="p-4 text-center text-[12px] text-[var(--text-muted)]">
              Loading conversations...
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-center text-[12px] text-[var(--text-muted)] space-y-1">
              <p>No conversations yet.</p>
              <p>Start typing below to begin planning or studying.</p>
            </div>
          ) : (
            conversations.map(renderConversationRow)
          )}
        </div>
      </aside>

      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 bg-[var(--bg-surface)] relative">
        {/* Compact Conversation Header */}
        <header className="h-14 shrink-0 px-4 sm:px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <IconButton
              label={
                isDesktopHistoryOpen
                  ? 'Collapse conversation history'
                  : 'Show conversation history'
              }
              onClick={() => setIsDesktopHistoryOpen((prev) => !prev)}
              className="hidden lg:inline-flex"
            >
              {isDesktopHistoryOpen ? (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </IconButton>

            <IconButton
              label="Open conversation history"
              onClick={() => setMobileHistoryOpen(true)}
              className="lg:hidden"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>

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
                      void handleRenameConversation(activeDetail.id, headerTitleDraft);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setIsEditingHeaderTitle(false);
                    }
                  }}
                  aria-label="Edit active conversation title"
                  className="w-full min-w-0 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-page)] text-[13px] font-medium text-[var(--text-main)] focus:outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isSavingTitle}
                  onClick={() => void handleRenameConversation(activeDetail.id, headerTitleDraft)}
                >
                  Save
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isSavingTitle}
                  onClick={() => setIsEditingHeaderTitle(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-[14px] font-semibold text-[var(--text-main)] truncate">
                  {activeDetail?.title || 'AI Mentor'}
                </h1>
                {activeDetail && (
                  <IconButton
                    label="Rename active conversation"
                    onClick={() => {
                      setHeaderTitleDraft(activeDetail.title);
                      setIsEditingHeaderTitle(true);
                    }}
                    className="shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isDesktopHistoryOpen && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleNewChat()}
                className="hidden lg:inline-flex"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>New chat</span>
              </Button>
            )}

            <Button
              variant={activeDocument ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setIsDocDrawerOpen(true)}
              className={
                activeDocument ? 'border-[var(--brand-border)] text-[var(--brand-text)]' : ''
              }
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{activeDocument ? '1 Document' : 'Documents'}</span>
            </Button>

            {activeDetail && (
              <DropdownMenu
                align="right"
                label="Conversation options"
                trigger={
                  <IconButton label="Conversation options">
                    <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                  </IconButton>
                }
              >
                <DropdownMenuItem
                  icon={<Pencil className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setHeaderTitleDraft(activeDetail.title);
                    setIsEditingHeaderTitle(true);
                  }}
                >
                  Rename conversation
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  danger
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => setPendingDeleteConv(activeDetail)}
                >
                  Delete conversation
                </DropdownMenuItem>
              </DropdownMenu>
            )}
          </div>
        </header>

        {/* Error Alert */}
        {activeErrorBanner && (
          <div className="shrink-0 px-4 sm:px-6 pt-3 max-w-[808px] w-full mx-auto">
            <InlineAlert
              variant="error"
              message={activeErrorBanner}
              action={
                activeFailedPrompt && !isActiveSending ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleSendMessage(activeFailedPrompt)}
                  >
                    Retry
                  </Button>
                ) : undefined
              }
              onDismiss={() => {
                setConvError(activeErrorKey, null);
                setConvFailedPrompt(activeErrorKey, null);
              }}
            />
          </div>
        )}

        {/* Independently Scrollable Thread */}
        <div
          ref={messagesScrollRef}
          onScroll={handleThreadScroll}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6"
        >
          {isLoadingDetail ? (
            <div className="flex items-center justify-center h-full text-[13px] text-[var(--text-muted)]">
              Loading conversation...
            </div>
          ) : !activeDetail || timelineItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[55vh] text-center max-w-[660px] mx-auto space-y-6">
              <div className="w-11 h-11 rounded-[var(--radius-lg)] bg-[var(--brand-soft)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-text)]">
                <Sparkles className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--text-main)]">
                  How can I help with your learning?
                </h2>
                <p className="text-[14px] text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                  Plan a roadmap grounded in your verified profile, analyze an attached document, or study a complex concept.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                {PROMPT_SUGGESTIONS.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isActiveSending}
                    onClick={() => void handleSendMessage(item.prompt)}
                    className="p-3.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)]/60 hover:bg-[var(--bg-subtle)]/60 hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors text-left cursor-pointer space-y-1"
                  >
                    <h3 className="text-[13px] font-semibold text-[var(--text-main)]">
                      {item.title}
                    </h3>
                    <p className="text-[12px] text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-[760px] mx-auto space-y-6">
              {timelineItems.map((item) => {
                if (item.kind === 'proposal') {
                  return (
                    <div key={item.key}>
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

                if (isUser) {
                  return (
                    <div key={item.key} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-[var(--radius-lg)] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-4 py-2.5 text-[14px] text-[var(--text-main)] leading-relaxed space-y-1">
                        <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                        {timeLabel && (
                          <div className="text-[11px] text-[var(--text-muted)] text-right font-mono">
                            {timeLabel}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.key} className="space-y-3">
                    {/* Open Readable Assistant Prose */}
                    <article className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 text-[12px]">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)] shrink-0">
                          <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <span className="font-semibold text-[var(--text-main)]">Masar AI</span>
                        {timeLabel && (
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            {timeLabel}
                          </span>
                        )}
                      </div>

                      <div className="pl-0 sm:pl-8 min-w-0 overflow-hidden">
                        <MarkdownRenderer content={msg.content} />
                      </div>
                    </article>

                    {quiz && !isQuizSubmitted && (
                      <div className="pl-0 sm:pl-8">
                        <PlanningQuizCard
                          questionnaire={quiz}
                          disabled={isActiveSending}
                          onSubmit={(formattedAnswers) => {
                            setSubmittedQuizMsgIds((prev) => ({ ...prev, [msg.id]: true }));
                            void handleSendMessage(formattedAnswers);
                          }}
                        />
                      </div>
                    )}

                    {quiz && isQuizSubmitted && (
                      <div className="pl-0 sm:pl-8">
                        <Badge variant="success" dot>
                          Submitted {quiz.questions.length} planning{' '}
                          {quiz.questions.length === 1 ? 'answer' : 'answers'}
                        </Badge>
                      </div>
                    )}
                  </div>
                );
              })}

              {activeDetail.messages.length > 0 && !isActiveSending && (
                <div className="flex flex-wrap items-center gap-2 pt-1 pl-0 sm:pl-8">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void handleSendMessage(
                        'What are the key trade-offs and edge cases to consider?'
                      )
                    }
                  >
                    Explore trade-offs
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void handleSendMessage('Give me 3 hands-on exercises for this topic.')
                    }
                  >
                    Hands-on exercises
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void handleSendMessage(
                        'Propose this as a structured learning journey with phases and topics in Masar.'
                      )
                    }
                  >
                    Create roadmap proposal
                  </Button>
                </div>
              )}

              {isActiveSending && (
                <div className="flex items-center gap-2.5 text-[13px] text-[var(--text-muted)] pl-0 sm:pl-8 py-2">
                  <span className="inline-flex gap-1" aria-hidden="true">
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
              )}
            </div>
          )}
        </div>

        {/* Floating Jump-to-Latest Pill when scrolled up */}
        {!isNearBottom && timelineItems.length > 0 && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => scrollToBottom('smooth')}
              className="pointer-events-auto shadow-[var(--shadow-popover)] rounded-full"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Latest messages</span>
            </Button>
          </div>
        )}

        {/* Pinned Bottom Composer */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="max-w-[760px] mx-auto space-y-2">
            {activeDocument && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[var(--radius-md)] bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[12px] text-[var(--brand-text)]">
                <span className="inline-flex items-center gap-1.5 font-medium truncate">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Context: {activeDocument.filename}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDocument(null)}
                  aria-label="Detach document"
                  className="text-[12px] font-medium hover:underline shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 bg-[var(--bg-page)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] focus-within:border-[var(--brand-accent)] focus-within:ring-2 focus-within:ring-[var(--brand-accent)]/20 transition-all p-2">
              <IconButton
                label="Attach document context"
                disabled={isActiveSending}
                onClick={() => setIsDocDrawerOpen(true)}
                className="shrink-0"
              >
                <Paperclip className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </IconButton>

              <textarea
                ref={textareaRef}
                value={inputContent}
                onChange={(e) => setInputContent(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask AI Mentor about your learning goals, roadmap, or attached documents..."
                rows={1}
                disabled={isActiveSending}
                className="flex-1 bg-transparent text-[var(--text-main)] placeholder:text-[var(--text-muted)] text-[14px] resize-none focus:outline-none px-1.5 py-1.5 max-h-40 overflow-y-auto leading-relaxed"
              />

              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleSendMessage()}
                disabled={!inputContent.trim() || isActiveSending}
                isLoading={isActiveSending}
                className="shrink-0"
              >
                {!isActiveSending && <Send className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{isActiveSending ? 'Thinking' : 'Send'}</span>
              </Button>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
              <span>Enter to send · Shift + Enter for new line</span>
              {activeDocument && (
                <button
                  type="button"
                  onClick={() => setIsDocDrawerOpen(true)}
                  className="text-[var(--brand-text)] hover:underline cursor-pointer"
                >
                  Change attached document
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Document Context Drawer */}
      <DocumentManagerModal
        isOpen={isDocDrawerOpen}
        onClose={() => setIsDocDrawerOpen(false)}
        activeDocumentId={activeDocument?.id || null}
        onSelectDocument={(doc) => setActiveDocument(doc)}
        onAttachAndPlan={(doc) => {
          setActiveDocument(doc);
          const prompt = `I have attached '${doc.filename}'. Please analyze its goals, phases, durations, topics, projects, and schedules first, and generate a complete structured learning roadmap in Masar preserving what is already specified.`;
          setInputContent(prompt);
          setTimeout(() => textareaRef.current?.focus(), 50);
        }}
      />

      {/* Delete Conversation Confirmation */}
      <ConfirmDialog
        open={pendingDeleteConv !== null}
        onClose={() => setPendingDeleteConv(null)}
        onConfirm={executeDeleteConversation}
        title="Delete conversation"
        description={
          pendingDeleteConv
            ? `Delete "${pendingDeleteConv.title}" and its chat history? Any roadmaps or profile changes you already approved remain saved.`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
        isLoading={isDeletingConv}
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
