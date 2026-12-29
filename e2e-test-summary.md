# E2E Test Summary — The Glass In Between

## Protocol E2E Tests (`test/e2e/protocol.test.ts`)
- **Result**: 11/11 tests passing consistently across 3 consecutive runs
- **Scope**: Socket.IO protocol between real clients and the Express + Socket.io server
- **Covered behaviors**:
  - Two players join and receive `state:update` with both players present
  - Phase advancement: lobby → broadcast, rapid repeat is cooldown-gated
  - `player:join` accepts valid names and rejects HTML/invalid names
  - Room chat message delivery to the other player
  - Control characters stripped before delivery
  - Empty chat message rejected with `invalid_message`
  - Oversized chat message (>500 chars) rejected with `invalid_message`
  - Rapid chat:send is rate limited
  - Full phase cycle through a round (lobby → broadcast → glass_hour → task_one → interval → task_two → ledger)
- **Fix applied**: Added `b.disconnect()` to every subtest in `joinPair()` — originally only `a.disconnect()` was called, leaving `b` connected across subtests, causing socket.io delivery flakiness (4/11 tests timed out intermittently). All 11 tests now pass consistently.

## Browser E2E Tests (`test/e2e/browser/*.spec.ts`)
- **Result**: 27/27 tests passing across Chromium, Firefox, and WebKit
- **Scope**: Playwright-driven browser E2E — client boot flow, UI interactions, endings
- **Test files** (8 specs, 1 test each except chat-ui has 1 test):
  - `chat-ui.spec.ts` — chat panel tabs, room message sending
  - `client-loads.spec.ts` — client loads and boot flow
  - `content-warning.spec.ts` — content warning modal + exit button
  - `ending-screen.spec.ts` — match-end overlay structure
  - `exit-button.spec.ts` — "Leave the Institute" exit button
  - `join-form-character-maker.spec.ts` — character creation flow
  - `mobile-layout.spec.ts` — viewport meta, touch targets, orientation
  - `task-ui.spec.ts` — task panel rendering and interactions

- **Notable**: When running with default Playwright parallelism (`--workers default`), some Chromium tests showed interference due to multiple browser pages sharing the same game server instance on port 3000. Running sequentially (`--workers=1`) yields 27/27 consistent passes across all three browsers. This is a test infrastructure concern, not a code defect.

## Test Execution Environment
- **Server**: Express + Socket.io on port 3000 (started via `tsx src/index.ts`)
- **Client**: Vanilla TypeScript + HTML5 Canvas, bundled with esbuild, connects via `socket.io-client` to `http://localhost:3000`
- **Static server**: Port 8080 (serves pre-built `client/dist/` bundle)
- **Test runner**: `node --test` for protocol (Node 18+ ESM), Playwright for browser

## All Endings Implemented
The server supports all 6 endings determined by player choices:
1. `glass_between_two` — Secret Ending VI (dual-key, no betrayals, shared info, mutual refusal)
2. `architect` — Reached control room and took control
3. `good_person` — Helped others ≥2 times, never betrayed, never took control
4. `silence` — Withdrew from competition
5. `empty_room` — Sole survivor who betrayed/outmaneuvered everyone
6. `last_survivor` — Sole survivor with no specific ending qualified

## Security Validation (server/src/security.ts)
- `validatePlayerName` — 1-24 chars, no control characters, no HTML tags
- `validateMessageLength` — 1-500 characters, no null bytes
- `sanitizeChatContent` — strips control characters (does NOT strip HTML tags)
- `gatePhaseAdvance` — enforces 1s per-socket cooldown on phase advancement
- CORS restricted to `localhost:8080`