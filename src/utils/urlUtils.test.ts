import test from 'node:test';
import assert from 'node:assert/strict';
import { getSafeHostname, normalizeHostHeader } from './urlUtils';

test('getSafeHostname parses full URLs and bare hostnames safely', () => {
  assert.equal(getSafeHostname('https://yogendrach.vercel.app/work'), 'yogendrach.vercel.app');
  assert.equal(getSafeHostname('yogendrach.vercel.app'), 'yogendrach.vercel.app');
  assert.equal(getSafeHostname('   '), 'yogendrach.vercel.app');
  assert.equal(getSafeHostname('http://[invalid', 'fallback.example'), 'fallback.example');
});

test('normalizeHostHeader strips default ports and lowercases hosts', () => {
  assert.equal(normalizeHostHeader('Example.Run.App:443'), 'example.run.app');
  assert.equal(normalizeHostHeader('localhost:3000'), 'localhost:3000');
  assert.equal(normalizeHostHeader('example.com:80'), 'example.com');
  assert.equal(normalizeHostHeader(null), '');
});
