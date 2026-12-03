import { NextRequest } from 'next/server';
import { askGeminiAssistantStream } from '@/lib/services/gemini';
import { matchBaiInstantAnswer, getBaiApologyFallback } from '@/lib/services/baiknowledge';
import { getCurrentSession } from '@/lib/db/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/utils/rate-limit';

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
  const rateLimit = checkRateLimit(req, {
    keyPrefix: 'api-assistant',
    maxRequests: 20,
    windowMs: 10 * 60 * 1000, // 20 messages per 10 minutes per client
  });
  if (!rateLimit.allowed) {
    const minutesLeft = Math.max(1, Math.ceil(rateLimit.resetInSeconds / 60));
    return new Response(
      `Sorry, you have reached the limit of 20 messages per 10 minutes. Please wait about ${minutesLeft} minute${minutesLeft > 1 ? 's' : ''} before asking another question.`,
      {
        status: 429,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          ...rateLimit.headers,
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

    const user = await getCurrentSession().catch(() => null);
    const adminClient = user ? createAdminClient() : null;

    let activeConversationId: string | null = null;
    let currentConversationTitle = 'New chat';
    let history: { role: 'user' | 'assistant'; text: string }[] = [];

    if (user && adminClient) {
      if (requestedConversationId) {
        const { data: existingConv, error: convErr } = await untypedFrom(adminClient, 'chatconversations')
          .select('id, userid, title')
          .eq('id', requestedConversationId)
          .eq('userid', user.id)
          .maybeSingle();

        if (convErr || !existingConv) {
          return new Response(JSON.stringify({ error: 'Conversation not found or unauthorized.' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        activeConversationId = existingConv.id;
        currentConversationTitle = existingConv.title || 'New chat';

        // Load AI context ONLY for the selected conversation and authenticated user
        const { data: convMsgs } = await untypedFrom(adminClient, 'chatmessages')
          .select('role, content')
          .eq('userid', user.id)
          .eq('conversationid', activeConversationId)
          .order('createdat', { ascending: false })
          .limit(10);

        if (Array.isArray(convMsgs)) {
          history = convMsgs
            .reverse()
            .filter(
              (entry: { role?: unknown }) => entry.role === 'user' || entry.role === 'assistant'
            )
            .map((entry: { role: 'user' | 'assistant'; content?: unknown }) => ({
              role: entry.role,
              text: String(entry.content || '').slice(0, 500),
            }));
        }
      } else {
        // Create a new conversation owned by the authenticated user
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
    }

    const stream = await askGeminiAssistantStream(message, userLocation, history, null);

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
              matchBaiInstantAnswer(message, null, history) ||
              getBaiApologyFallback(message, null);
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
        'Transfer-Encoding': 'chunked',
        ...(activeConversationId ? { 'X-Conversation-Id': activeConversationId } : {}),
        ...rateLimit.headers,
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
