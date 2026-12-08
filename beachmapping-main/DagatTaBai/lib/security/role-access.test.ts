import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessPortal,
  getProtectedPortal,
  matchesConfiguredAdminBootstrapPin,
  resolveTrustedProfileRole,
} from './role-access';

test('portal access follows the user-owner-admin hierarchy', () => {
  const roles = ['user', 'beach_owner', 'beach_manager', 'admin'] as const;
  const access = roles.map((role) => ({
    role,
    user: canAccessPortal(role, 'user'),
    owner: canAccessPortal(role, 'owner'),
    admin: canAccessPortal(role, 'admin'),
  }));

  assert.deepEqual(access, [
    { role: 'user', user: true, owner: false, admin: false },
    { role: 'beach_owner', user: true, owner: true, admin: false },
    { role: 'beach_manager', user: true, owner: true, admin: false },
    { role: 'admin', user: true, owner: true, admin: true },
  ]);
});

test('all nested owner and admin URLs are classified, excluding their login pages', () => {
  assert.equal(getProtectedPortal('/owner/dashboard/beaches'), 'owner');
  assert.equal(getProtectedPortal('/admin/users/123'), 'admin');
  assert.equal(getProtectedPortal('/owner/login'), null);
  assert.equal(getProtectedPortal('/admin/login'), null);
  assert.equal(getProtectedPortal('/home'), null);
});

test('admin bootstrap PIN is rejected unless a valid PIN is explicitly configured', () => {
  assert.equal(matchesConfiguredAdminBootstrapPin('123456', undefined), false);
  assert.equal(matchesConfiguredAdminBootstrapPin('123456', ''), false);
  assert.equal(matchesConfiguredAdminBootstrapPin('123456', 'not-six-digits'), false);
  assert.equal(matchesConfiguredAdminBootstrapPin('123456', '654321'), false);
  assert.equal(matchesConfiguredAdminBootstrapPin('654321', '654321'), true);
});

test('authorization roles come only from a recognized database profile role', () => {
  assert.equal(resolveTrustedProfileRole('admin'), 'admin');
  assert.equal(resolveTrustedProfileRole('beach_owner'), 'beach_owner');
  assert.equal(resolveTrustedProfileRole('admin-from-user-metadata'), null);
  assert.equal(resolveTrustedProfileRole(undefined), null);
});
