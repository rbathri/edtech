import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone } from '../lib/otp';
import { signSession, verifySession } from '../lib/token';

test('normalizePhone accepts Indian mobile formats', () => {
  assert.equal(normalizePhone('98765 43210'), '+919876543210');
  assert.equal(normalizePhone('09876543210'), '+919876543210');
  assert.equal(normalizePhone('919876543210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('+14155550100'), '+14155550100');
});

test('normalizePhone rejects bad numbers', () => {
  for (const s of ['12345', '5876543210', 'abcdefghij', '', '+0123']) assert.equal(normalizePhone(s), null, s);
});

test('session tokens round-trip and reject tampering', async () => {
  const t = await signSession('11111111-1111-1111-1111-111111111111');
  assert.equal(await verifySession(t), '11111111-1111-1111-1111-111111111111');
  assert.equal(await verifySession(t.slice(0, -2) + 'xx'), null);
  assert.equal(await verifySession(undefined), null);
  assert.equal(await verifySession('garbage'), null);
});
