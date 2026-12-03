import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveProfileRole } from './auth-role.ts';

test('preserves supported roles from the profile', () => {
  const roles = ['user', 'beach_owner', 'beach_manager', 'admin'] as const;
  assert.deepEqual(roles.map(resolveProfileRole), roles);
});

test('defaults missing or unknown profile roles to user', () => {
  assert.deepEqual(
    [undefined, null, 'superadmin'].map(resolveProfileRole),
    ['user', 'user', 'user']
  );
});
