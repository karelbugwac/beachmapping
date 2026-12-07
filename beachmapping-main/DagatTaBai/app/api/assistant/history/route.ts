import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/db/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/utils/rate-limit';
import {
  ASSISTANT_RATE_LIMITS,
  evaluateAssistantRateLimit,
} from '@/lib/utils/assistant-rate-limit';

type UntypedTableClient = {
  from: (table: string) => ReturnType<ReturnType<typeof createAdminClient>['from']>;
};

function untypedFrom(client: ReturnType<typeof createAdminClient>, table: string) {
  return (client as unknown as UntypedTableClient).from(table) as unknown as {
    select: (cols: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    insert: (vals: unknown) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete: () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
}

export async function GET(req: NextRequest) {
  const rateLimit = checkRateLimit(req, {
    keyPrefix: 'api-assistant-history',
    maxRequests: 40,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit);
  }

  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json(
      { signedIn: false, conversations: [], activeConversationId: null, messages: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const adminClient = createAdminClient();
    const { searchParams } = new URL(req.url);
    const requestedConversationId = searchParams.get('conversationId');

    const dayAgoIso = new Date(Date.now() - ASSISTANT_RATE_LIMITS.dailyWindowMs).toISOString();

    const [{ data: convData, error: convError }, usageResult] = await Promise.all([
      untypedFrom(adminClient, 'chatconversations')
        .select('id, title, createdat, updatedat')
        .eq('userid', user.id)
        .order('updatedat', { ascending: false })
        .limit(50),
      untypedFrom(adminClient, 'chatmessages')
        .select('createdat')
        .eq('userid', user.id)
        .eq('role', 'user')
        .gte('createdat', dayAgoIso)
        .order('createdat', { ascending: true })
        .limit(ASSISTANT_RATE_LIMITS.dailyMax + 10),
    ]);

    const persistedTimestampsMs = Array.isArray(usageResult?.data)
      ? usageResult.data
          .map((row: { createdat?: unknown }) =>
            typeof row?.createdat === 'string' ? Date.parse(row.createdat) : NaN
          )
          .filter((ts: number) => Number.isFinite(ts))
      : [];
    const quotaStatus = evaluateAssistantRateLimit(`user:${user.id}`, persistedTimestampsMs);
    const rateLimitInfo = {
      limitHour: ASSISTANT_RATE_LIMITS.hourlyMax,
      remainingHour: quotaStatus.remainingHour,
      limitDay: ASSISTANT_RATE_LIMITS.dailyMax,
      remainingDay: quotaStatus.remainingDay,
      resetHourSeconds: quotaStatus.resetHourSeconds,
      resetDaySeconds: quotaStatus.resetDaySeconds,
    };

    if (convError) {
      console.warn('[AssistantHistory] Conversations query notice:', convError);
      return NextResponse.json(
        { signedIn: true, conversations: [], activeConversationId: null, messages: [], rateLimit: rateLimitInfo },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const conversations: Array<{ id: string; title: string; createdat: string; updatedat: string }> =
      convData || [];

    const targetConversationId = requestedConversationId || conversations[0]?.id || null;

    if (!targetConversationId) {
      return NextResponse.json(
        { signedIn: true, conversations, activeConversationId: null, messages: [], rateLimit: rateLimitInfo },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Verify ownership of requested conversation
    const ownsConversation = conversations.some((c) => c.id === targetConversationId);
    if (!ownsConversation) {
      return NextResponse.json(
        { error: 'Conversation not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { data: msgData, error: msgError } = await untypedFrom(adminClient, 'chatmessages')
      .select('id, conversationid, role, content, createdat')
      .eq('userid', user.id)
      .eq('conversationid', targetConversationId)
      .order('createdat', { ascending: true })
      .limit(200);

    if (msgError) {
      console.warn('[AssistantHistory] Messages query notice:', msgError);
      return NextResponse.json(
        { signedIn: true, conversations, activeConversationId: targetConversationId, messages: [], rateLimit: rateLimitInfo },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        signedIn: true,
        conversations,
        activeConversationId: targetConversationId,
        messages: msgData || [],
        rateLimit: rateLimitInfo,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load conversation history.';
    console.warn('[AssistantHistory] Safe fallback:', message);
    return NextResponse.json(
      { signedIn: true, error: message, conversations: [], activeConversationId: null, messages: [] },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json({ error: 'Sign in to start a new chat.' }, { status: 401 });
  }

  try {
    let title = 'New chat';
    try {
      const body = await req.json();
      if (typeof body?.title === 'string' && body.title.trim()) {
        title = body.title.trim().slice(0, 60);
      }
    } catch {
      // Empty body is fine
    }

    const adminClient = createAdminClient();
    const { data, error } = await untypedFrom(adminClient, 'chatconversations')
      .insert({ userid: user.id, title })
      .select('id, title, createdat, updatedat')
      .single();

    if (error) throw error;

    return NextResponse.json({ conversation: data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not create conversation.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentSession();
  if (!user) return NextResponse.json({ error: 'Sign in to manage saved chat history.' }, { status: 401 });

  try {
    const adminClient = createAdminClient();
    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get('conversationId');

    if (conversationId) {
      const { error: msgErr } = await untypedFrom(adminClient, 'chatmessages')
        .delete()
        .eq('userid', user.id)
        .eq('conversationid', conversationId);
      if (msgErr) throw msgErr;

      const { error: convErr } = await untypedFrom(adminClient, 'chatconversations')
        .delete()
        .eq('userid', user.id)
        .eq('id', conversationId);
      if (convErr) throw convErr;

      return NextResponse.json({ success: true, deletedConversationId: conversationId });
    }

    const { error: msgErr } = await untypedFrom(adminClient, 'chatmessages')
      .delete()
      .eq('userid', user.id);
    if (msgErr) throw msgErr;

    const { error: convErr } = await untypedFrom(adminClient, 'chatconversations')
      .delete()
      .eq('userid', user.id);
    if (convErr) throw convErr;

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not delete conversation history.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
