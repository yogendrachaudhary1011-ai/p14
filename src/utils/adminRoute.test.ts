import test from 'node:test';
import assert from 'node:assert/strict';
import { isStudioRoute, STUDIO_PATH } from './adminRoute';

test('STUDIO_PATH resolves to /admin by default and excludes public routes', () => {
  assert.equal(STUDIO_PATH, '/admin');
  assert.equal(isStudioRoute('/'), false);
  assert.equal(isStudioRoute('/projects'), false);
  assert.equal(isStudioRoute('/thevedicsewa'), false);
  assert.equal(isStudioRoute('/login'), false);
});

test('isStudioRoute matches /admin, aliases, and sub-routes cleanly', () => {
  assert.equal(isStudioRoute('/admin'), true);
  assert.equal(isStudioRoute('/admin/'), true);
  assert.equal(isStudioRoute('/Admin'), true);
  assert.equal(isStudioRoute('/admin.html'), true);
  assert.equal(isStudioRoute('/admin/login'), true);
  assert.equal(isStudioRoute('/admin-panel'), true);
  assert.equal(isStudioRoute('/studio'), true);
  assert.equal(isStudioRoute('/studio-yc-8k4m9x2p'), true);
  assert.equal(isStudioRoute('/studio-yc-8k4m9x2p/'), true);
});
