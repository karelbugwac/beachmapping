import { NextRequest } from 'next/server';
import { askGeminiAssistantStream } from '@/lib/services/gemini';
import { matchBaiInstantAnswer, getBaiApologyFallback } from '@/lib/services/baiknowledge';
import { scanLiveSystemSnapshot } from '@/lib/services/scanner';
import { getCurrentSession } from '@/lib/db/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIp } from '@/lib/utils/rate-limit';
import {
  ASSISTANT_RATE_LIMITS,
  evaluateAssistantRateLimit,
  recordAssistantMessageHit,
  formatAssistantRateLimitMessage,
} from '@/lib/utils/assistant-rate-limit';

type UntypedTableClient = {
  from: (table: string) => ReturnType<ReturnType<typeof createAdminClient>['from']>;
};

function untypedFrom(client: ReturnType<typeof createAdminClient>, table: string) {
  return (client as unknown as UntypedTableClient).from(table) as unknown as {
    select: (cols: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    insert: (vals: unknown) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    update: (vals: unknown) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
}

function formatConversationTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return 'New chat';
  return clean.length > 52 ? `${clean.slice(0, 49)}...` : clean;
}

export async function POST(req: NextRequest) {
  // Light IP-level flood shield before auth/DB queries (generous for shared campus/public Wi-Fi)
  const ipFloodGuard = checkRateLimit(req, {
    keyPrefix: 'api-assistant-ip-flood',
    maxRequests: 60,
    windowMs: 60 * 1000,
  });
  if (!ipFloodGuard.allowed) {
    return new Response(
      'Too many requests from this network right now. Please wait a moment and try again.',
      {
        status: 429,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          ...ipFloodGuard.headers,
        },
      }
    );
  }

  try {
    const body = await req.json();
    const message = body.message;
    const requestedConversationId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : null;
    const userLocation =
      body.userLocation &&
      typeof body.userLocation.lat === 'number' &&
      typeof body.userLocation.lng === 'number'
        ? { lat: body.userLocation.lat, lng: body.userLocation.lng }
        : undefined;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return new Response(JSON.stringify({ error: 'Message content is required.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Warm live system snapshot in parallel with auth session check
    void scanLiveSystemSnapshot().catch(() => null);
    const user = await getCurrentSession().catch(() => null);
    const adminClient = user ? createAdminClient() : null;
    const userName = user?.fullname || null;
    const rateLimitSubjectKey = user ? `user:${user.id}` : `ip:${getClientIp(req)}`;
    const dayAgoIso = new Date(Date.now() - ASSISTANT_RATE_LIMITS.dailyWindowMs).toISOString();

    let activeConversationId: string | null = null;
    let currentConversationTitle = 'New chat';
    let history: { role: 'user' | 'assistant'; text: string }[] = [];
    let persistedUserTimestampsMs: number[] = [];

    const fetchPersistedUsage = () =>
      adminClient && user
        ? untypedFrom(adminClient, 'chatmessages')
            .select('createdat')
            .eq('userid', user.id)
            .eq('role', 'user')
            .gte('createdat', dayAgoIso)
            .order('createdat', { ascending: true })
            .limit(ASSISTANT_RATE_LIMITS.dailyMax + 10)
        : Promise.resolve({ data: [] });

    if (user && adminClient && requestedConversationId) {
      // Verify ownership, load recent turns, and fetch 24-hour per-user usage in parallel
      const [convResult, msgsResult, usageResult] = await Promise.all([
        untypedFrom(adminClient, 'chatconversations')
          .select('id, userid, title')
          .eq('id', requestedConversationId)
          .eq('userid', user.id)
          .maybeSingle(),
        untypedFrom(adminClient, 'chatmessages')
          .select('role, content')
          .eq('userid', user.id)
          .eq('conversationid', requestedConversationId)
          .order('createdat', { ascending: false })
          .limit(16),
        fetchPersistedUsage(),
      ]);

      const { data: existingConv, error: convErr } = convResult;
      if (convErr || !existingConv) {
        return new Response(JSON.stringify({ error: 'Conversation not found or unauthorized.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      activeConversationId = existingConv.id;
      currentConversationTitle = existingConv.title || 'New chat';

      const convMsgs = msgsResult?.data;
      if (Array.isArray(convMsgs)) {
        history = convMsgs
          .reverse()
          .filter(
            (entry: { role?: unknown }) => entry.role === 'user' || entry.role === 'assistant'
          )
          .map((entry: { role: 'user' | 'assistant'; content?: unknown }) => ({
            role: entry.role,
            text: String(entry.content || '').slice(0, 1500),
          }));
      }

      if (Array.isArray(usageResult?.data)) {
        persistedUserTimestampsMs = usageResult.data
          .map((row: { createdat?: unknown }) =>
            typeof row?.createdat === 'string' ? Date.parse(row.createdat) : NaN
          )
          .filter((ts: number) => Number.isFinite(ts));
      }
    } else if (user && adminClient) {
      const usageResult = await fetchPersistedUsage();
      if (Array.isArray(usageResult?.data)) {
        persistedUserTimestampsMs = usageResult.data
          .map((row: { createdat?: unknown }) =>
            typeof row?.createdat === 'string' ? Date.parse(row.createdat) : NaN
          )
          .filter((ts: number) => Number.isFinite(ts));
      }
    }

    // Enforce per-user rate limits: 6/min burst, 30/hour, and 60/24 hours
    const limitCheck = evaluateAssistantRateLimit(rateLimitSubjectKey, persistedUserTimestampsMs);
    if (!limitCheck.allowed) {
      return new Response(formatAssistantRateLimitMessage(limitCheck, message), {
        status: 429,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          ...limitCheck.headers,
        },
      });
    }

    // Record accepted message hit before streaming
    const postSendLimit = recordAssistantMessageHit(rateLimitSubjectKey, persistedUserTimestampsMs);

    // Create a new conversation only after rate-limit check passes
    if (user && adminClient && !activeConversationId) {
      const newTitle = formatConversationTitle(message);
      const { data: createdConv, error: createErr } = await untypedFrom(adminClient, 'chatconversations')
        .insert({
          userid: user.id,
          title: newTitle,
        })
        .select('id, title')
        .single();

      if (!createErr && createdConv) {
        activeConversationId = createdConv.id;
        currentConversationTitle = createdConv.title || newTitle;
      }
    }

    // Fallback to sanitized client-provided recent history if DB history was empty
    if (history.length === 0 && Array.isArray(body.history)) {
      history = body.history
        .slice(-12)
        .filter(
          (entry: { role?: unknown; text?: unknown }) =>
            (entry?.role === 'user' || entry?.role === 'assistant') &&
            typeof entry?.text === 'string' &&
            entry.text.trim().length > 0
        )
        .map((entry: { role: 'user' | 'assistant'; text: string }) => ({
          role: entry.role,
          text: entry.text.trim().slice(0, 1500),
        }));
    }

    const stream = await askGeminiAssistantStream(message, userLocation, history, userName);

    // Collect the full response for saving to database
    let fullReply = '';
    const encoder = new TextEncoder();

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const text = chunk.text();
            fullReply += text;
            controller.enqueue(encoder.encode(text));
          }
        } catch {
          if (!fullReply) {
            const fallback =
              matchBaiInstantAnswer(message, userName, history) ||
              getBaiApologyFallback(message, userName);
            fullReply = fallback;
            controller.enqueue(encoder.encode(fallback));
          }
        } finally {
          controller.close();
          if (fullReply && user && adminClient && activeConversationId) {
            try {
              const nowIso = new Date().toISOString();
              await untypedFrom(adminClient, 'chatmessages').insert([
                {
                  userid: user.id,
                  conversationid: activeConversationId,
                  role: 'user',
                  content: message.trim().slice(0, 500),
                },
                {
                  userid: user.id,
                  conversationid: activeConversationId,
                  role: 'assistant',
                  content: fullReply.slice(0, 8000),
                },
              ]);

              const nextTitle =
                !currentConversationTitle || currentConversationTitle === 'New chat'
                  ? formatConversationTitle(message)
                  : currentConversationTitle;

              await untypedFrom(adminClient, 'chatconversations')
                .update({
                  title: nextTitle,
                  updatedat: nowIso,
                })
                .eq('id', activeConversationId)
                .eq('userid', user.id);
            } catch {
              // Non-blocking history save
            }
          }
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        ...(activeConversationId ? { 'X-Conversation-Id': activeConversationId } : {}),
        ...postSendLimit.headers,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Internal server error';
    console.error('API assistant error:', msg);
    return new Response(JSON.stringify({ error: 'Failed to process assistant request.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
