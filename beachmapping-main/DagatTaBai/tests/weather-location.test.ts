import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';

import { resolveWeatherPlace } from '../lib/validation/weather-location';
import { GET } from '../app/api/weather/route';

test('trimmed, case-insensitive Binongkalan resolves to the existing weather coordinates', () => {
  assert.deepEqual(resolveWeatherPlace('  bINONGKALAN  '), {
    latitude: 10.6865,
    longitude: 124.0152,
  });
});

test('Danao is unsupported', () => {
  assert.equal(resolveWeatherPlace('Danao'), null);
});

test('Danao returns 422 and does not call upstream weather before validation', async () => {
  let upstreamCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    upstreamCalls += 1;
    throw new Error('upstream should not be called');
  }) as typeof fetch;

  try {
    const response = await GET(
      new NextRequest('http://localhost/api/weather?place=Danao')
    );

    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), {
      error: 'Unsupported place.',
    });
    assert.equal(upstreamCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an explicitly empty place returns 400', async () => {
  const response = await GET(
    new NextRequest('http://localhost/api/weather?place=%20%20')
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: 'Place is required.',
  });
});
