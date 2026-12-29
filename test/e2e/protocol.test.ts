// E2E protocol tests for The Glass In Between.
//
// Behaviour under test: Socket.IO protocol between real clients and the real
// Express + Socket.io server — joining rooms, chat, validation, rate limiting,
// and phase advancement.
//
// A single real server is started once (tsx) and all subtests run against it
// using distinct socket.io-client connections. Each subtest's pair of clients
// lands in the same room (server assigns the first room with space, MAX_PLAYERS
// = 12, and joins within a pair are sequential).
//
// Notes on the wire format:
//   - `state.players` is serialized as a plain object (Object.fromEntries), not
//     a Map, so callers must use Object.keys(players).length.
//   - `sanitizeChatContent` strips control characters but does NOT strip HTML
//     tags from chat content.
//   - `gatePhaseAdvance` enforces a 1s per-socket cooldown on phase:advance.
//
// Module under test: end-to-end game protocol + client/server integration.
//
// Runs via: NODE_PATH="<root>/client\node_modules" node --test test/e2e/protocol.test.ts
//
// User instruction: "proceed with E2E tests" (Roadmap Phase 11).

import { test } from 'node:test';
import assert from 'node:assert';
import { startServer } from './helpers/server.ts';
import { createClient, waitForMs } from './helpers/client.ts';

type State = { roomId?: string; players?: Record<string, unknown>; phase?: string; round?: number };

const PORT = 3300;
const URL = `http://127.0.0.1:${PORT}`;

async function joinPair(): Promise<{ a: ReturnType<typeof createClient>; b: ReturnType<typeof createClient> }> {
  const a = createClient();
  const b = createClient();
  await a.connect(URL);
  await b.connect(URL);
  const [okA, idA] = await a.request<[boolean, string | null]>('player:join', 'Alice', null);
  const [okB, idB] = await b.request<[boolean, string | null]>('player:join', 'Bob', null);
  assert.equal(okA, true, 'Alice should be accepted');
  assert.ok(typeof idA === 'string' && idA.length > 0);
  assert.equal(okB, true, 'Bob should be accepted');
  assert.ok(typeof idB === 'string' && idB.length > 0);

  // Trigger a state:update broadcast so both clients observe a shared room.
  const p1 = a.awaitEvent('state:update');
  const p2 = b.awaitEvent('state:update');
  const [stA] = await p1;
  const [stB] = await p2;
  assert.equal((stA as State).roomId, (stB as State).roomId, 'pair should share a room');

  return { a, b };
}

test('protocol suite', async (t) => {
  const server = await startServer({ port: PORT });
  try {
    await t.test('two players join and both receive state:update with both players', async () => {
      const { a, b } = await joinPair();
      // player:ready triggers a state:update broadcast both clients observe.
      const p1 = a.awaitEvent('state:update');
      const p2 = b.awaitEvent('state:update');
      a.emit('player:ready');
      const [stA] = await p1;
      const [stB] = await p2;
      const playersA = (stA as State).players ?? {};
      const playersB = (stB as State).players ?? {};
      assert.ok(Object.keys(playersA).length >= 2, 'room should contain both players');
      assert.ok(Object.keys(playersB).length >= 2, 'room should contain both players');
      a.disconnect();
      b.disconnect();
    });

    // Phase-sensitive tests run while the shared room is still fresh in `lobby`
    // (no prior subtest has advanced its phase).
    await t.test('phase:advance moves lobby -> broadcast', async () => {
      const { a, b } = await joinPair();
      a.emit('phase:advance');
      const [st] = await a.awaitEvent('state:update');
      const phase = (st as State).phase;
      assert.equal(phase, 'broadcast', `expected broadcast, got ${phase}`);
      a.disconnect();
      b.disconnect();
    });

    await t.test('phase:advance rapid repeat is cooldown-gated', async () => {
      const { a, b } = await joinPair();
      // Advance once to leave lobby, consuming the state:update.
      const p0 = a.awaitEvent('state:update');
      a.emit('phase:advance');
      await p0;
      // Immediate repeat: gatePhaseAdvance enforces a 1s per-socket cooldown.
      const pErr = a.awaitEvent('error');
      a.emit('phase:advance');
      const [code] = await pErr;
      assert.equal(code, 'phase_advance_cooldown', `expected phase_advance_cooldown, got ${code}`);
      a.disconnect();
      b.disconnect();
    });

    await t.test('player:join accepts a valid name and rejects an invalid name', async () => {
      const { a, b } = await joinPair();
      const [ok2] = await a.request<[boolean, string | null]>('player:join', '<img src=x onerror=1>', null);
      assert.equal(ok2, false, 'HTML name should be rejected');
      a.disconnect();
      b.disconnect();
    });

    await t.test('a room chat message is delivered to the other player', async () => {
      const { a, b } = await joinPair();
      const p = b.awaitEvent('chat:message');
      a.emit('chat:send', 'room', [], 'hello from Alice');
      const [msg] = await p;
      assert.equal((msg as { content?: string }).content, 'hello from Alice');
      a.disconnect();
      b.disconnect();
    });

    await t.test('control characters in chat are stripped before delivery', async () => {
      const { a, b } = await joinPair();
      const p = b.awaitEvent('chat:message');
      a.emit('chat:send', 'room', [], 'a\u0001b');
      const [msg] = await p;
      assert.equal((msg as { content?: string }).content, 'ab', 'control char should be stripped');
      a.disconnect();
      b.disconnect();
    });

    await t.test('an empty chat message is rejected with invalid_message', async () => {
      const { a, b } = await joinPair();
      a.emit('chat:send', 'room', [], '');
      const [code] = await a.awaitEvent('error');
      assert.equal(code, 'invalid_message');
      a.disconnect();
      b.disconnect();
    });

    await t.test('an oversized chat message is rejected with invalid_message', async () => {
      const { a, b } = await joinPair();
      a.emit('chat:send', 'room', [], 'x'.repeat(501));
      const [code] = await a.awaitEvent('error');
      assert.equal(code, 'invalid_message');
      a.disconnect();
      b.disconnect();
    });

    await t.test('rapid chat:send is rate limited', async () => {
      const { a, b } = await joinPair();
      let rateLimited = false;
      a.on('error', (code: string) => { if (code === 'rate_limited') rateLimited = true; });
      for (let i = 0; i < 25; i++) {
        a.emit('chat:send', 'room', [], `spam ${i}`);
      }
      await waitForMs(800);
      assert.ok(rateLimited, 'burst of chat:send should trigger rate_limited');
      a.disconnect();
      b.disconnect();
    });

    await t.test('the phase cycle progresses through a full round (lobby -> ledger)', async () => {
      const { a, b } = await joinPair();
      const phases: string[] = [];
      for (let i = 0; i < 6; i++) {
        a.emit('phase:advance');
        const [st] = await a.awaitEvent('state:update');
        phases.push((st as State).phase as string);
        if ((st as State).phase === 'match_end') break;
        // gatePhaseAdvance enforces a 1s per-socket cooldown between advances.
        if (i < 5) await waitForMs(1100);
      }
      assert.ok(phases.includes('broadcast'), 'should enter broadcast');
      assert.ok(phases.includes('glass_hour'), 'should enter glass_hour');
      assert.ok(phases.includes('task_one'), 'should enter task_one');
      assert.ok(phases.includes('task_two'), 'should enter task_two');
      assert.ok(phases.includes('ledger'), 'should reach ledger at end of round 1');
      a.disconnect();
      b.disconnect();
    });
  } finally {
    await server.stop();
  }
});
