'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  X,
  ArrowUp,
  Trash2,
  History,
  SquarePen,
  MessageSquare,
  GripHorizontal,
  ChevronLeft,
} from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import {
  BAI_SUGGESTED_QUESTIONS,
  getContextualBranchQuestions,
  matchBaiInstantAnswer,
  getBaiApologyFallback,
} from '@/lib/services/baiknowledge';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  createdat: string;
  updatedat: string;
}

type ConfirmAction =
  | { type: 'end_chat' }
  | { type: 'delete_all' }
  | { type: 'delete_one'; conversationId: string; title: string }
  | null;

const LINK_TOKEN_REGEX =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*)|((?<![a-zA-Z0-9:/._-])\/(?:beaches|map|weather|login|register|apply|profile|faq|contact|feedback|about|owner-requirements|community-guidelines|privacy|terms)(?:\/[a-zA-Z0-9\-_%]+)*(?:\?[^\s),.!?;:]*)?)/g;

function normalizeInternalOrExternalUrl(rawUrl: string): { href: string; isInternal: boolean } {
  const trimmed = rawUrl.trim().replace(/[.,!?;:]+$/, '');
  const dagatDomainMatch = trimmed.match(/^https?:\/\/(?:www\.)?dagattabai\.com(\/.*)?$/i);
  if (dagatDomainMatch) {
    return { href: dagatDomainMatch[1] || '/', isInternal: true };
  }
  if (trimmed.startsWith('/')) {
    return { href: trimmed, isInternal: true };
  }
  return { href: trimmed, isInternal: false };
}

function renderInlineLinks(text: string, isUser: boolean, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(LINK_TOKEN_REGEX.source, 'g');
  const linkClass = isUser
    ? 'underline underline-offset-2 font-semibold !text-white hover:opacity-90 break-words'
    : 'underline underline-offset-2 font-semibold text-[#1F3F74] dark:text-[#60A5FA] hover:opacity-80 break-words';

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index).replace(/\*/g, ''));
    }

    const mdLabel = match[1];
    const mdUrl = match[2];
    const bareExternal = match[3];
    const bareInternal = match[4];

    if (mdLabel && mdUrl) {
      const { href, isInternal } = normalizeInternalOrExternalUrl(mdUrl);
      nodes.push(
        isInternal ? (
          <Link key={`${keyPrefix}-${match.index}`} href={href} className={linkClass}>
            {mdLabel.replace(/\*/g, '')}
          </Link>
        ) : (
          <a
            key={`${keyPrefix}-${match.index}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {mdLabel.replace(/\*/g, '')}
          </a>
        )
      );
    } else if (bareExternal) {
      const cleanExternal = bareExternal.replace(/[.,!?;:)]+$/, '');
      const trailing = bareExternal.slice(cleanExternal.length);
      const { href, isInternal } = normalizeInternalOrExternalUrl(cleanExternal);
      nodes.push(
        isInternal ? (
          <Link key={`${keyPrefix}-${match.index}`} href={href} className={linkClass}>
            {href}
          </Link>
        ) : (
          <a
            key={`${keyPrefix}-${match.index}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {cleanExternal}
          </a>
        )
      );
      if (trailing) nodes.push(trailing);
    } else if (bareInternal) {
      nodes.push(
        <Link key={`${keyPrefix}-${match.index}`} href={bareInternal} className={linkClass}>
          {bareInternal}
        </Link>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex).replace(/\*/g, ''));
  }

  return nodes;
}

function convertMarkdownTablesToBullets(text: string): string {
  const lines = text.split('\n');
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const isTableRow = /^\|.+\|$/.test(line);
    const isSeparatorRow = /^\|[\s:-]+(?:\|[\s:-]+)+\|?$/.test(line);

    if (isSeparatorRow) {
      continue;
    }

    if (isTableRow) {
      const nextLine = (lines[i + 1] || '').trim();
      if (/^\|[\s:-]+(?:\|[\s:-]+)+\|?$/.test(nextLine)) {
        continue;
      }

      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);

      if (cells.length >= 2) {
        const first = cells[0].startsWith('**') ? cells[0] : `**${cells[0]}**`;
        out.push(`• ${first}: ${cells.slice(1).join(' — ')}`);
      } else if (cells.length === 1) {
        out.push(`• ${cells[0]}`);
      }
      continue;
    }

    out.push(lines[i]);
  }

  return out.join('\n');
}

function renderFormattedText(text: string, isUser = false) {
  const cleaned = convertMarkdownTablesToBullets(text)
    .replace(/^#{1,6}\s+(.+)$/gm, '**$1**')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/`([^`]+)`/g, '$1');
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      return (
        <strong
          key={idx}
          className={`font-bold ${isUser ? '!text-white' : ''}`}
          style={isUser ? { color: '#ffffff' } : undefined}
        >
          {renderInlineLinks(inner, isUser, `b-${idx}`)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{renderInlineLinks(part, isUser, `t-${idx}`)}</React.Fragment>;
  });
}

function formatConversationDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function AiChatWidget() {
  const pathname = usePathname();
  const router = useRouter();
  const isPortal =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/owner') ||
    pathname?.startsWith('/staff') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password';
  const isMap = pathname === '/map' || pathname?.startsWith('/map');

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Saved conversation history state
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Draggable position offset (x, y relative to bottom-right anchor, i.e., translate / offset from bottom-right)
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });
  const widgetRef = useRef<HTMLDivElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const historyLoadedRef = useRef(false);
  const msgSeqRef = useRef(0);

  // Clamp drag offset so widget stays inside viewport
  const clampOffset = useCallback((nextX: number, nextY: number) => {
    if (typeof window === 'undefined') return { x: nextX, y: nextY };
    const el = widgetRef.current;
    const width = el?.offsetWidth || (isOpen ? 360 : 64);
    const height = el?.offsetHeight || (isOpen ? 520 : 64);
    const margin = 8;
    const minX = -(window.innerWidth - width - margin * 2);
    const maxX = 0;
    const minY = -(window.innerHeight - height - margin * 2);
    const maxY = 0;
    return {
      x: Math.min(maxX, Math.max(minX, nextX)),
      y: Math.min(maxY, Math.max(minY, nextY)),
    };
  }, [isOpen]);

  useEffect(() => {
    const handleResize = () => {
      setOffset((prev) => clampOffset(prev.x, prev.y));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [clampOffset]);

  // Re-clamp when opening/closing changes widget dimensions
  useEffect(() => {
    const t = window.setTimeout(() => {
      setOffset((prev) => clampOffset(prev.x, prev.y));
    }, 20);
    return () => window.clearTimeout(t);
  }, [isOpen, clampOffset]);

  const handleDragPointerDown = (e: React.PointerEvent) => {
    // Ignore right clicks or clicks on interactive buttons inside header
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input')) return;

    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleTriggerPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleDragPointerMove = (e: React.PointerEvent) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStateRef.current.moved = true;
    }
    setOffset(clampOffset(dragStateRef.current.originX + dx, dragStateRef.current.originY + dy));
  };

  const handleDragPointerUp = (e: React.PointerEvent, isTrigger = false) => {
    if (!dragStateRef.current.dragging) return;
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.dragging = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    if (isTrigger && !wasMoved) {
      setIsOpen(true);
    }
  };

  // Check auth session on mount and listen to auth events
  useEffect(() => {
    const checkAuth = () => {
      fetch('/api/auth/session', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          setSignedIn(Boolean(data?.user));
        })
        .catch(() => setSignedIn(false));
    };

    checkAuth();
    window.addEventListener('dtb_login_completed', checkAuth);
    return () => window.removeEventListener('dtb_login_completed', checkAuth);
  }, []);

  const loadConversationHistory = useCallback(async (conversationId?: string | null) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const url = conversationId
        ? `/api/assistant/history?conversationId=${encodeURIComponent(conversationId)}`
        : '/api/assistant/history';
      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load chat history.');
      setSignedIn(Boolean(data.signedIn));
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
      setActiveConversationId(data.activeConversationId || null);
      if (Array.isArray(data.messages)) {
        setMessages(
          data.messages.map((message: { id: string; role: 'user' | 'assistant'; content: string; createdat: string }) => ({
            id: message.id,
            sender: message.role,
            text: message.content,
            timestamp: new Date(message.createdat).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }))
        );
      } else {
        setMessages([]);
      }
    } catch (err: unknown) {
      setHistoryError(err instanceof Error ? err.message : 'Could not load chat history.');
      historyLoadedRef.current = false;
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Lazy-load history when widget is opened
  useEffect(() => {
    if (isPortal || isMap || !isOpen || historyLoadedRef.current) return;
    historyLoadedRef.current = true;
    void loadConversationHistory(null);
  }, [isPortal, isMap, isOpen, loadConversationHistory]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen && !historyOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, loading, historyOpen]);

  // Support opening chat from anywhere via custom event
  useEffect(() => {
    const handleOpenChat = (e: Event) => {
      const customEvent = e as CustomEvent<{ prompt?: string }>;
      setIsOpen(true);
      if (customEvent.detail?.prompt) {
        setInput(customEvent.detail.prompt);
      }
    };

    window.addEventListener('open-bai-chat', handleOpenChat);
    return () => window.removeEventListener('open-bai-chat', handleOpenChat);
  }, []);

  const handleStartNewChat = async () => {
    if (!signedIn) return;
    setActionBusy(true);
    try {
      const response = await fetch('/api/assistant/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New chat' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start new chat.');
      const created: ConversationSummary | undefined = data.conversation;
      if (created) {
        setConversations((prev) => [created, ...prev]);
        setActiveConversationId(created.id);
      } else {
        setActiveConversationId(null);
      }
      setMessages([]);
      setHistoryOpen(false);
      setConfirmAction(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not start new chat.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelectConversation = async (convId: string) => {
    setHistoryOpen(false);
    await loadConversationHistory(convId);
  };

  const handleDeleteAllHistory = async () => {
    setActionBusy(true);
    try {
      const response = await fetch('/api/assistant/history', { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete history.');
      setMessages([]);
      setConversations([]);
      setActiveConversationId(null);
      setHistoryOpen(false);
      setConfirmAction(null);
      showToast('All chat history deleted.', 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not delete chat history.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteOneConversation = async (convId: string) => {
    setActionBusy(true);
    try {
      const response = await fetch(
        `/api/assistant/history?conversationId=${encodeURIComponent(convId)}`,
        { method: 'DELETE' }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete conversation.');
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      setConfirmAction(null);
      showToast('Conversation deleted.', 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not delete conversation.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const submitQuestion = async (questionText: string) => {
    if (!signedIn) {
      showToast('Please sign in to chat with Bai.', 'error');
      router.push('/login');
      return;
    }
    if (!questionText.trim() || loading) return;

    const recentHistory = messages
      .filter((m) => m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({ role: m.sender, text: m.text }));

    msgSeqRef.current += 1;
    const userMsgId = `local-u-${msgSeqRef.current}`;
    msgSeqRef.current += 1;
    const assistantMsgId = `local-a-${msgSeqRef.current}`;
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userMsg: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: questionText.trim(),
      timestamp: nowLabel,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setHistoryOpen(false);

    setMessages((prev) => [
      ...prev,
      {
        id: assistantMsgId,
        sender: 'assistant',
        text: '',
        timestamp: nowLabel,
      },
    ]);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.text,
          conversationId: activeConversationId,
          history: recentHistory,
        }),
      });

      const serverConvId = res.headers.get('X-Conversation-Id');
      if (serverConvId && serverConvId !== activeConversationId) {
        setActiveConversationId(serverConvId);
      }

      if (res.status === 429) {
        const rateLimitMsg =
          (await res.text()) ||
          'Sorry, you are sending messages too quickly. Please wait a moment and try again.';
        setMessages((prev) =>
          prev.map((msg) => (msg.id === assistantMsgId ? { ...msg, text: rateLimitMsg } : msg))
        );
        return;
      }

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || 'Assistant request failed.');
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      const chunks: string[] = [];

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          chunks.push(chunk);
          const nextText = chunks.join('');

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId ? { ...msg, text: nextText } : msg
            )
          );
        }
      }

      // Refresh conversation list metadata (title & updatedat order) silently
      fetch('/api/assistant/history', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.conversations)) {
            setConversations(d.conversations);
            if (!activeConversationId && serverConvId) {
              setActiveConversationId(serverConvId);
            }
          }
        })
        .catch(() => {});
    } catch {
      const localFallback =
        matchBaiInstantAnswer(userMsg.text, null, recentHistory) ||
        getBaiApologyFallback(userMsg.text, null);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId ? { ...msg, text: localFallback } : msg
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuestion(input);
  };

  if (isPortal || isMap) return null;

  const visibleMessages = messages.filter(
    (msg) => msg.sender === 'user' || (msg.sender === 'assistant' && msg.text.trim().length > 0)
  );
  const hasUserMessages = visibleMessages.some((msg) => msg.sender === 'user');

  const isThinking =
    loading &&
    (!messages.length ||
      messages[messages.length - 1].sender === 'user' ||
      !messages[messages.length - 1].text.trim());

  let branchQuestions: { label: string; question: string }[] = [];
  if (!loading && visibleMessages.length >= 2) {
    const lastMsg = visibleMessages[visibleMessages.length - 1];
    const prevUserMsg = [...visibleMessages].reverse().find((m) => m.sender === 'user');
    if (lastMsg.sender === 'assistant' && prevUserMsg) {
      branchQuestions = getContextualBranchQuestions(prevUserMsg.text, lastMsg.text);
    }
  }

  return (
    <div
      ref={widgetRef}
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      className="fixed z-[60] bottom-3 right-3 sm:bottom-5 sm:right-5"
    >
      {/* ── DRAGGABLE FLOATING TRIGGER BUTTON ── */}
      {!isOpen && (
        <div
          onPointerDown={handleTriggerPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={(e) => handleDragPointerUp(e, true)}
          title="Drag to move or tap to chat with Bai"
          className="relative group touch-none cursor-grab active:cursor-grabbing select-none"
        >
          <button
            type="button"
            className="group relative w-14 h-14 sm:w-16 sm:h-16 bg-transparent border-0 p-0 outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 shadow-none pointer-events-none transition-transform duration-300 group-hover:scale-105 animate-float-slow flex items-center justify-center"
            aria-label="Open Bai AI Guide (drag to move)"
          >
            <Image
              src="/images/bai.png"
              alt="Bai AI Guide"
              width={64}
              height={64}
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_14px_rgba(31,63,116,0.3)] dark:drop-shadow-[0_6px_16px_rgba(0,0,0,0.55)]"
            />
            <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 ring-2 ring-white dark:ring-black" />
            </span>
          </button>
        </div>
      )}

      {/* ── ENHANCED MOVABLE CHAT PANEL ── */}
      {isOpen && (
        <section
          aria-label="Chat with Bai"
          className="relative flex h-[min(550px,calc(100dvh-5rem))] max-h-[calc(100dvh-2rem)] w-[min(370px,calc(100vw-1.5rem))] sm:w-[380px] sm:max-h-[80vh] flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white font-display shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)] animate-in fade-in zoom-in-95 duration-200 dark:border-neutral-800 dark:bg-brand-navy-900"
        >
          {/* Draggable Branded Header with Wavy Bottom Curve */}
          <div
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={(e) => handleDragPointerUp(e, false)}
            title="Drag header to move chat window"
            className="relative shrink-0 bg-gradient-to-r from-[#1F3F74] to-[#285296] px-4 pt-3 pb-5 text-white touch-none cursor-grab active:cursor-grabbing select-none dark:from-[#0e203d] dark:to-[#16315c]"
          >
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative shrink-0">
                  <Image
                    src="/images/bai.png"
                    alt="Bai"
                    width={36}
                    height={36}
                    className="w-9 h-9 object-contain"
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#1F3F74] ${
                      loading ? 'animate-ping bg-amber-300' : 'bg-emerald-400'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-sm font-bold leading-tight text-white">Bai</h3>
                    <GripHorizontal className="w-3.5 h-3.5 text-white/50" />
                  </div>
                  {loading && (
                    <p className="text-[10px] font-medium text-sky-100/90 truncate">Thinking...</p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
              {signedIn && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryOpen((prev) => !prev);
                      if (!historyOpen) void loadConversationHistory(activeConversationId);
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      historyOpen ? 'bg-white/25 text-white' : 'text-white/80 hover:bg-white/15 hover:text-white'
                    }`}
                    aria-label="Chat history"
                    title="Chat history"
                  >
                    <History size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasUserMessages) {
                        setConfirmAction({ type: 'end_chat' });
                      } else {
                        void handleStartNewChat();
                      }
                    }}
                    disabled={loading}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-40 cursor-pointer"
                    aria-label="End chat and start new chat"
                    title="New chat"
                  >
                    <SquarePen size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'delete_all' })}
                    disabled={loading || (!conversations.length && !hasUserMessages)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-rose-500/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    aria-label="Delete all saved chat history"
                    title="Delete all chat history"
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="Close Chat"
              >
                <X size={16} />
              </button>
              </div>
            </div>

            {/* Wavy bottom curve */}
            <svg
              viewBox="0 0 400 24"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-3.5 w-full"
              aria-hidden="true"
            >
              <path
                d="M0,12 Q100,26 200,12 T400,12 L400,24 L0,24 Z"
                className="fill-[#E0F2FE] dark:fill-[#0B192C]"
                opacity="0.35"
              />
              <path
                d="M0,16 Q100,2 200,16 T400,14 L400,24 L0,24 Z"
                className="fill-white/95 dark:fill-brand-navy-900"
              />
            </svg>
          </div>

          {/* ── CHAT HISTORY DRAWER VIEW ── */}
          {historyOpen && signedIn ? (
            <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-brand-navy-900">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F3F74] dark:text-sky-300 hover:underline cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Back to chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (hasUserMessages) {
                      setConfirmAction({ type: 'end_chat' });
                    } else {
                      void handleStartNewChat();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4BF3E] hover:bg-[#eab12a] text-black text-xs font-semibold shadow-2xs cursor-pointer"
                >
                  <SquarePen size={12} />
                  <span>New chat</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {historyLoading ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                    <div className="w-6 h-6 border-2 border-[#1F3F74] border-t-transparent rounded-full animate-spin" />
                    <span>Loading your conversations...</span>
                  </div>
                ) : historyError ? (
                  <div className="py-10 px-4 text-center space-y-2">
                    <p className="text-xs text-rose-600 dark:text-rose-400">{historyError}</p>
                    <button
                      type="button"
                      onClick={() => void loadConversationHistory(activeConversationId)}
                      className="px-4 py-1.5 rounded-full bg-[#1F3F74] text-white text-xs font-semibold cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      No saved conversations yet
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Ask Bai a question to start your first saved chat.
                    </p>
                  </div>
                ) : (
                  conversations.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    return (
                      <div
                        key={conv.id}
                        className={`group flex items-center gap-2 rounded-2xl border px-3 py-2.5 transition-all ${
                          isActive
                            ? 'bg-[#1F3F74]/10 border-[#1F3F74]/30 dark:bg-sky-900/30 dark:border-sky-700'
                            : 'bg-white border-slate-200/80 hover:border-[#1F3F74]/30 dark:bg-neutral-950 dark:border-neutral-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleSelectConversation(conv.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {conv.title || 'Previous chat'}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {formatConversationDate(conv.updatedat || conv.createdat)}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'delete_one',
                              conversationId: conv.id,
                              title: conv.title || 'this chat',
                            })
                          }
                          className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          aria-label={`Delete ${conv.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {conversations.length > 0 && (
                <div className="p-3 border-t border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'delete_all' })}
                    className="w-full py-2 rounded-full border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Delete all history
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* ── CONVERSATION STREAM ── */}
              <div className="relative flex-1 overflow-hidden bg-slate-50/70 dark:bg-brand-navy-900">
                <div
                  role="log"
                  aria-live="polite"
                  aria-relevant="additions text"
                  className="relative z-10 h-full space-y-3 overflow-y-auto px-3.5 py-3.5 text-xs"
                >
                {!signedIn && visibleMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full space-y-5 text-center px-4">
                    <Image
                      src="/images/bai.png"
                      alt="Bai AI Guide"
                      width={96}
                      height={96}
                      className="w-24 h-24 object-contain"
                    />
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Sign in to talk with Bai
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-[230px]">
                        Get answers about beaches, directions, and local tips, with your chats saved automatically.
                      </p>
                      <Link
                        href="/login"
                        className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#F4BF3E] hover:bg-[#e2af35] text-black text-xs font-semibold shadow-md transition-all hover:scale-105 cursor-pointer"
                      >
                        Sign In
                      </Link>
                    </div>
                  </div>
                ) : historyLoading && visibleMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                    <div className="w-6 h-6 border-2 border-[#1F3F74] border-t-transparent rounded-full animate-spin" />
                    <span>Loading messages...</span>
                  </div>
                ) : (
                  visibleMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex min-w-0 items-end gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      {msg.sender === 'assistant' && (
                        <Image
                          src="/images/bai.png"
                          alt=""
                          width={36}
                          height={36}
                          className="mb-3 w-9 h-9 shrink-0 object-contain drop-shadow-xs"
                        />
                      )}
                      <div
                        style={msg.sender === 'user' ? { backgroundColor: '#1F3F74', color: '#ffffff' } : undefined}
                        className={`max-w-[84%] min-w-0 space-y-1 px-3.5 py-2.5 shadow-2xs ${
                          msg.sender === 'user'
                            ? 'rounded-2xl rounded-br-sm bg-[#1F3F74] !text-white'
                            : 'rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white text-slate-800 dark:border-slate-800 dark:bg-brand-navy-800 dark:text-slate-100'
                        }`}
                      >
                        <p
                          style={msg.sender === 'user' ? { color: '#ffffff' } : undefined}
                          className={`break-words whitespace-pre-line leading-relaxed [overflow-wrap:anywhere] text-xs ${
                            msg.sender === 'user' ? '!text-white' : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {renderFormattedText(msg.text, msg.sender === 'user')}
                        </p>
                        <span
                          style={msg.sender === 'user' ? { color: 'rgba(255, 255, 255, 0.8)' } : undefined}
                          className={`block text-right text-[9px] font-medium ${
                            msg.sender === 'user' ? '!text-white/80' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                {signedIn && !hasUserMessages && !loading && !historyLoading && (
                  <div className="space-y-4 pt-2">
                    <div className="flex items-end gap-2">
                      <Image
                        src="/images/bai.png"
                        alt="Bai"
                        width={40}
                        height={40}
                        className="mb-1 w-10 h-10 shrink-0 object-contain drop-shadow-xs"
                      />
                      <div className="max-w-[84%] rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white/95 text-slate-800 dark:border-slate-800 dark:bg-brand-navy-800/95 dark:text-slate-100 px-3.5 py-2.5 shadow-xs backdrop-blur-xs">
                        <p className="text-xs leading-relaxed">
                          <span className="font-bold">Kumusta!</span> Ako si Bai, your guide. Ask me anything about beaches, directions, or local tips.
                        </p>
                      </div>
                    </div>

                    <div className="pl-12">
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        Quick questions
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {BAI_SUGGESTED_QUESTIONS.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => void submitQuestion(item.question)}
                            className="border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-[#1F3F74] rounded-full transition-colors hover:border-[#F4BF3E] hover:bg-[#FFF9E6] dark:border-slate-700 dark:bg-brand-navy-800 dark:text-slate-200 dark:hover:border-[#4987BA] dark:hover:bg-brand-navy-700 cursor-pointer"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {branchQuestions.length > 0 && (
                  <div className="pl-8 space-y-1.5 pt-1">
                    <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Keep exploring
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {branchQuestions.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={loading}
                          onClick={() => void submitQuestion(item.question)}
                          className="rounded-full border border-[#1F3F74]/20 bg-white px-3 py-1 text-[10px] font-medium text-[#1F3F74] transition-colors hover:bg-[#1F3F74] hover:text-white dark:border-slate-700 dark:bg-brand-navy-800 dark:text-slate-200 cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isThinking && (
                  <div className="flex items-end gap-2 justify-start" aria-label="Bai is generating an answer">
                    <Image
                      src="/images/bai.png"
                      alt=""
                      width={36}
                      height={36}
                      className="mb-1 h-9 w-9 shrink-0 object-contain"
                    />
                    <div className="inline-flex flex-col gap-1 rounded-2xl rounded-bl-sm border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-brand-navy-800/95">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1F3F74] dark:bg-sky-400" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1F3F74] [animation-delay:0.2s] dark:bg-sky-400" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1F3F74] [animation-delay:0.4s] dark:bg-sky-400" />
                        </div>
                        <span className="text-[11px] font-semibold text-[#1F3F74] dark:text-blue-200">
                          Thinking...
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Message Composer — Single Clean Pill Border (no double outline) */}
              {signedIn && (
                <form
                  onSubmit={handleSend}
                  className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#0c1424]"
                >
                  <div className="relative flex flex-1 items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 transition-colors dark:border-slate-800 dark:bg-[#132035]">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      disabled={loading}
                      placeholder={loading ? 'Bai is replying...' : 'Ask Bai anything...'}
                      aria-label="Message Bai"
                      style={{ outline: 'none', boxShadow: 'none' }}
                      className="w-full bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 py-1.5 pr-9 text-xs text-slate-900 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={loading || !input.trim()}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center bg-[#F4BF3E] text-black rounded-full shadow-sm transition hover:bg-[#e2af35] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                      aria-label="Send message"
                    >
                      <ArrowUp size={14} />
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {/* ── CONFIRMATION POPUP MODAL (No icon, centered text & buttons) ── */}
          {confirmAction && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-[300px] rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 p-5 shadow-2xl text-center space-y-4">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {confirmAction.type === 'end_chat'
                      ? 'End current chat?'
                      : confirmAction.type === 'delete_one'
                        ? 'Delete this chat?'
                        : 'Delete all chat history?'}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {confirmAction.type === 'end_chat'
                      ? 'Your current messages stay saved in History, and you will start a fresh chat.'
                      : confirmAction.type === 'delete_one'
                        ? `This will permanently delete "${confirmAction.title}".`
                        : 'This will permanently delete all your saved conversations. You cannot undo this.'}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => setConfirmAction(null)}
                    className="px-4 py-2 rounded-full border border-slate-200 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => {
                      if (confirmAction.type === 'end_chat') {
                        void handleStartNewChat();
                      } else if (confirmAction.type === 'delete_one') {
                        void handleDeleteOneConversation(confirmAction.conversationId);
                      } else {
                        void handleDeleteAllHistory();
                      }
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                      confirmAction.type === 'end_chat'
                        ? 'bg-[#1F3F74] hover:bg-[#17315c]'
                        : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {actionBusy
                      ? 'Please wait...'
                      : confirmAction.type === 'end_chat'
                        ? 'Start New Chat'
                        : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
