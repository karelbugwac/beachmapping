import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/utils/rate-limit';
import { passwordRecoverySchema } from '@/lib/validation/auth';

const noStoreHeaders = { 'Cache-Control': 'no-store, max-age=0' };

export async function POST(request: NextRequest) {
  const rateLimit = checkRateLimit(request, {
    keyPrefix: 'password-recovery',
    maxRequests: 3,
    windowMs: 15 * 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit, 'Too many reset requests. Please try again later.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400, headers: noStoreHeaders });
  }

  const parsed = passwordRecoverySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const adminClient = createAdminClient();
    const email = parsed.data.email;
    const perPage = 1000;
    let page = 1;
    let accountExists = false;

    while (!accountExists) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
      if (error) throw error;

      accountExists = data.users.some((user) => user.email?.toLowerCase() === email);
      if (accountExists || data.users.length < perPage) break;
      page += 1;
    }

    if (!accountExists) {
      return NextResponse.json(
        { error: 'No account found with this email.' },
        { status: 404, headers: noStoreHeaders }
      );
    }

    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    const requestOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : request.nextUrl.origin;
    const siteUrl = requestOrigin || process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
    const redirectTo = new URL('/reset-password', siteUrl).toString();
    const { error } = await adminClient.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;

    return NextResponse.json({ message: 'Recovery email sent.' }, { headers: noStoreHeaders });
  } catch (error: unknown) {
    console.error('Password recovery request failed:', error);
    return NextResponse.json(
      { error: 'Could not send recovery email right now. Please try again.' },
      { status: 500, headers: noStoreHeaders }
    );
  }
}
