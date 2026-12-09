import { NextResponse } from 'next/server';
import { ADMIN_MESSAGES } from '@/lib/validation/admin-messages';

export function getAllowedSameOriginSet(request: Request): Set<string> {
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // Ignore malformed request URL
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  if (host) {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const proto = forwardedProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
    try {
      allowed.add(new URL(`${proto}://${host}`).origin);
    } catch {
      // Ignore malformed host header
    }
  }

  const configuredOrigin = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configuredOrigin) {
    try {
      allowed.add(new URL(configuredOrigin).origin);
    } catch {
      // Ignore malformed configured site URL
    }
  }

  return allowed;
}

export function validateAdminMutationRequest(request: Request): NextResponse | null {
  const allowedOrigins = getAllowedSameOriginSet(request);
  const origin = request.headers.get('origin');

  if (!origin || !allowedOrigins.has(origin) || !['POST', 'PATCH', 'DELETE'].includes(request.method)) {
    return NextResponse.json({ error: ADMIN_MESSAGES.notAllowed }, { status: 403 });
  }
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: ADMIN_MESSAGES.notAllowed }, { status: 415 });
  }
  return null;
}

export function noStoreHeaders() {
  return { 'Cache-Control': 'private, no-store, max-age=0' };
}

export function isAdministratorAccount(profile: { role?: string | null; email?: string | null }): boolean {
  if (profile.role === 'admin') return true;
  const allowedEmails = (process.env.ADMIN_ALLOWED_EMAILS || 'official.dagattabai@gmail.com,admin@dagattabai.ph')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(profile.email && allowedEmails.includes(profile.email.trim().toLowerCase()));
}
