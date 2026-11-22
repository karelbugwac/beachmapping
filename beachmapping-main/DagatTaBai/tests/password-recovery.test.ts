import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { passwordRecoverySchema } from '../lib/validation/auth';

test('normalizes valid password recovery emails', () => {
  assert.deepEqual(passwordRecoverySchema.parse({ email: '  User@Example.com  ' }), {
    email: 'user@example.com',
  });
});

test('rejects invalid email addresses and unexpected fields', () => {
  assert.equal(passwordRecoverySchema.safeParse({ email: 'not-an-email' }).success, false);
  assert.equal(passwordRecoverySchema.safeParse({ email: 'user@example.com', redirectTo: '/admin' }).success, false);
});

test('only requests a reset for a matching account and keeps public responses generic', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase-mock.example';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

  const requests: Array<{ url: URL; method: string; body: string }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method || (input instanceof Request ? input.method : 'GET');
    const body = typeof init?.body === 'string' ? init.body : '';
    requests.push({ url, method, body });

    if (url.pathname.endsWith('/auth/v1/admin/users')) {
      const users = [{ email: 'registered@example.com' }];
      return Response.json({ users: url.searchParams.get('page') === '1' ? users : [] });
    }

    if (url.pathname.endsWith('/auth/v1/recover')) {
      return Response.json({});
    }

    throw new Error(`Unexpected Supabase request: ${method} ${url.pathname}`);
  };

  try {
    const { POST } = await import('../app/api/auth/forgot-password/route');
    const send = (email: string, ip: string) => POST(new NextRequest('http://localhost/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ email }),
    }));

    const registeredResponse = await send('Registered@Example.com', '192.0.2.10');
    const registeredBody = await registeredResponse.json();
    const missingResponse = await send('missing@example.com', '192.0.2.11');
    const missingBody = await missingResponse.json();

    assert.equal(registeredResponse.status, 200);
    assert.equal(missingResponse.status, 200);
    assert.deepEqual(registeredBody, missingBody);
    assert.equal(JSON.stringify(missingBody).includes('missing@example.com'), false);
    assert.equal(requests.filter(({ url }) => url.pathname.endsWith('/auth/v1/admin/users')).length, 2);

    const recoveryRequests = requests.filter(({ url }) => url.pathname.endsWith('/auth/v1/recover'));
    assert.equal(recoveryRequests.length, 1);
    assert.equal(recoveryRequests[0].method, 'POST');
    assert.equal(JSON.parse(recoveryRequests[0].body).email, 'registered@example.com');
    assert.equal(recoveryRequests[0].url.searchParams.get('redirect_to'), 'http://localhost/reset-password');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects invalid API emails without contacting Supabase and reports delivery failures', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase-mock.example';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

  const requests: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push(url.pathname);

    if (url.pathname.endsWith('/auth/v1/admin/users')) {
      return Response.json({ users: [{ email: 'registered@example.com' }] });
    }
    if (url.pathname.endsWith('/auth/v1/recover')) {
      return Response.json({ message: 'Email provider unavailable' }, { status: 500 });
    }

    throw new Error(`Unexpected Supabase request: ${init?.method || 'GET'} ${url.pathname}`);
  };

  try {
    const { POST } = await import('../app/api/auth/forgot-password/route');
    const send = (email: string, ip: string) => POST(new NextRequest('http://localhost/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ email }),
    }));

    const invalidResponse = await send('not-an-email', '192.0.2.20');
    assert.equal(invalidResponse.status, 400);
    assert.equal(requests.length, 0);

    const deliveryResponse = await send('registered@example.com', '192.0.2.21');
    assert.equal(deliveryResponse.status, 200);
    assert.deepEqual(await deliveryResponse.json(), {
      message: 'If an account exists for this email address, you will receive password reset instructions shortly.',
    });
    assert.deepEqual(requests, ['/auth/v1/admin/users', '/auth/v1/recover']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
