import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretStudioGoogleAuthResponse } from './studioServerService';

test('treats static host HTML/404/405 responses as serverUnavailable for Firebase fallback', () => {
  const htmlRewrite = interpretStudioGoogleAuthResponse(200, 'text/html; charset=utf-8', null);
  assert.equal(htmlRewrite.success, false);
  assert.equal(htmlRewrite.serverUnavailable, true);
  assert.equal(htmlRewrite.unauthorized, undefined);

  const methodNotAllowed = interpretStudioGoogleAuthResponse(405, 'text/plain', null);
  assert.equal(methodNotAllowed.success, false);
  assert.equal(methodNotAllowed.serverUnavailable, true);
});

test('marks 403 email rejection as unauthorized without marking proxy header 403 unauthorized', () => {
  const deniedEmail = interpretStudioGoogleAuthResponse(403, 'application/json', {
    error: 'This Google account is not authorized to access the studio.'
  });
  assert.equal(deniedEmail.success, false);
  assert.equal(deniedEmail.unauthorized, true);

  const proxyReject = interpretStudioGoogleAuthResponse(403, 'application/json', {
    error: 'Forbidden cross-origin request.'
  });
  assert.equal(proxyReject.success, false);
  assert.equal(proxyReject.unauthorized, false);
});

test('returns token and email on valid JSON response', () => {
  const ok = interpretStudioGoogleAuthResponse(200, 'application/json; charset=utf-8', {
    token: 'signed-token',
    email: 'zanewick123@gmail.com'
  });
  assert.deepEqual(ok, {
    success: true,
    token: 'signed-token',
    email: 'zanewick123@gmail.com'
  });
});
