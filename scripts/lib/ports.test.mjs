import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { findFreePort, isPortFree } from './ports.mjs';

function occupy(port) {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(port, () => resolve(s));
  });
}

test('returns the next port when the requested one is taken', async () => {
  const start = await findFreePort(47000);
  const blocker = await occupy(start);
  try {
    assert.equal(await isPortFree(start), false);
    const next = await findFreePort(start);
    assert.notEqual(next, start);
    assert.ok(next > start);
  } finally {
    await new Promise((r) => blocker.close(r));
  }
});

test('returns the requested port when it is free', async () => {
  const start = await findFreePort(47100);
  assert.equal(await findFreePort(start), start);
});
