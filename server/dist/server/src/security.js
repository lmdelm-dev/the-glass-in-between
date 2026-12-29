"use strict";
// Server-side security hardening for the Express + Socket.io server of
// "The Glass In Between".
//
// Wire-up in server/src/index.ts:
//
//   import { applySecurity } from './security';
//   ...
//   const app = express();
//   const serverHttp = http.createServer(app);
//   const io = new Server(serverHttp, { cors: ..., ... });
//
//   // Call this once after `io` and `app` exist, and BEFORE
//   // `io.on('connection', ...)` and `serverHttp.listen()`:
//   applySecurity(io, app);
//
//   // Inside the `phase:advance` handler, gate advancement before calling
//   // advanceGamePhase:
//   const gate = gatePhaseAdvance(socket, roomId, {
//     getRoom,
//     minIntervalMs: 1000,
//   });
//   if (!gate.allowed) {
//     socket.emit('error', gate.reason ?? 'phase_advance_blocked', 'Phase advance not allowed.');
//     return;
//   }
//
//   // Inside `chat:send`, validate and sanitize content before storing it:
//   if (!validateMessageLength(content)) { socket.emit('error', 'invalid_message', ...); return; }
//   const safeContent = sanitizeChatContent(content);   // also applies to voice:confession logs
//
//   // Inside `player:join`, validate the name strictly (1-24 chars, no
//   // control chars, no HTML tags):
//   if (!validatePlayerName(name)) { callback(false, null); socket.emit('error', ...); return; }
//
// Optional: set REQUIRE_JOIN_TOKEN=true and JOIN_TOKEN=<secret> to require a
// handshake token (sent as `auth: { token }` when the client connects).
// Without those, connections are accepted and name validation at `player:join`
// is the access control.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_RATE_LIMITS = void 0;
exports.rateLimitMiddleware = rateLimitMiddleware;
exports.validateMessageLength = validateMessageLength;
exports.sanitizeChatContent = sanitizeChatContent;
exports.validatePlayerName = validatePlayerName;
exports.authenticateJoin = authenticateJoin;
exports.gatePhaseAdvance = gatePhaseAdvance;
exports.csrfTokenMiddleware = csrfTokenMiddleware;
exports.applySecurity = applySecurity;
const crypto_1 = __importDefault(require("crypto"));
exports.DEFAULT_RATE_LIMITS = {
    'chat:send': { maxTokens: 20, refillPerSec: 20 / 60 },
    'task:action': { maxTokens: 30, refillPerSec: 30 / 60 },
    'phase:advance': { maxTokens: 8, refillPerSec: 8 / 60 },
};
// Keyed by the socket instance, so buckets are garbage-collected when a
// socket disconnects.
const socketBuckets = new WeakMap();
function getBucket(socket, event, rule) {
    let byEvent = socketBuckets.get(socket);
    if (!byEvent) {
        byEvent = new Map();
        socketBuckets.set(socket, byEvent);
    }
    let bucket = byEvent.get(event);
    if (!bucket) {
        bucket = { tokens: rule.maxTokens, lastRefill: Date.now() };
        byEvent.set(event, bucket);
    }
    return bucket;
}
/** Consume one token; returns true when the request is allowed. */
function consumeToken(socket, event, rule) {
    const bucket = getBucket(socket, event, rule);
    const now = Date.now();
    const elapsed = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(rule.maxTokens, bucket.tokens + elapsed * rule.refillPerSec);
    bucket.lastRefill = now;
    if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return true;
    }
    return false;
}
const RATE_LIMITED_EVENTS = new Set(['chat:send', 'task:action', 'phase:advance']);
function rateLimitMiddleware(socket, next) {
    // A rejected packet emits a reserved 'error'; keep a listener so an
    // unhandled 'error' cannot crash the process.
    socket.on('error', () => undefined);
    socket.use((packet, next) => {
        const event = packet[0];
        if (!RATE_LIMITED_EVENTS.has(event)) {
            return next();
        }
        const rule = exports.DEFAULT_RATE_LIMITS[event];
        if (!rule || consumeToken(socket, event, rule)) {
            return next();
        }
        socket.emit('error', 'rate_limited', `Too many ${event} requests. Please slow down.`);
        return next(new Error(`rate_limited:${event}`));
    });
    next();
}
// ---------------------------------------------------------------------------
// Message / name validation
// ---------------------------------------------------------------------------
/** True when content is 1-500 characters and contains no null bytes. */
function validateMessageLength(content) {
    if (typeof content !== 'string')
        return false;
    if (content.length < 1 || content.length > 500)
        return false;
    return !content.includes('\u0000');
}
/** Strip control characters (incl. null bytes) and trim whitespace. */
function sanitizeChatContent(content) {
    if (typeof content !== 'string')
        return '';
    return content.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}
const CONTROL_CHAR = /[\u0000-\u001F\u007F]/;
const HTML_TAG = /<[/!]?[a-zA-Z][a-zA-Z0-9]*(?:\s[^>]*)?>/i;
/**
 * Strict name validation used by `player:join`: 1-24 characters, no control
 * characters, no HTML tags. Returns a type guard so the caller can narrow
 * `name` to `string`.
 */
function validatePlayerName(name) {
    if (typeof name !== 'string')
        return false;
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 24)
        return false;
    if (CONTROL_CHAR.test(trimmed))
        return false;
    if (HTML_TAG.test(trimmed))
        return false;
    return true;
}
// ---------------------------------------------------------------------------
// Authentication — joining handshake token
// ---------------------------------------------------------------------------
function authenticateJoin(socket, next) {
    const token = socket.handshake.auth?.token ??
        socket.handshake.query?.token;
    const enforce = process.env.REQUIRE_JOIN_TOKEN === 'true';
    const expected = process.env.JOIN_TOKEN || undefined;
    if (!enforce && !expected) {
        // Token auth is opt-in. Without it, `validatePlayerName` at `player:join`
        // is the access control for the joining handshake.
        socket.data.authenticated = false;
        return next();
    }
    if (typeof token !== 'string' || token.length === 0) {
        socket.data.authenticated = false;
        return next(new Error('authentication_required: a join token is required'));
    }
    if (expected !== undefined && token !== expected) {
        socket.data.authenticated = false;
        return next(new Error('authentication_required: invalid join token'));
    }
    socket.data.authenticated = true;
    next();
}
const DEFAULT_PHASE_ADVANCE_INTERVAL_MS = 1000;
function gatePhaseAdvance(socket, roomId, opts = {}) {
    const minInterval = opts.minIntervalMs ?? DEFAULT_PHASE_ADVANCE_INTERVAL_MS;
    const playerId = socket.data.playerId ?? null;
    if (!playerId) {
        return { allowed: false, reason: 'not_joined' };
    }
    const room = opts.getRoom?.(roomId);
    if (!room) {
        return { allowed: false, reason: 'no_room' };
    }
    const player = room.state.players.get(playerId);
    if (!player) {
        return { allowed: false, reason: 'no_player' };
    }
    if (player.eliminated) {
        return { allowed: false, reason: 'eliminated' };
    }
    const now = Date.now();
    const lastAdvance = socket.data.lastPhaseAdvanceAt ?? 0;
    if (minInterval > 0 && now - lastAdvance < minInterval) {
        return {
            allowed: false,
            reason: 'phase_advance_cooldown',
            retryAfterMs: minInterval - (now - lastAdvance),
        };
    }
    socket.data.lastPhaseAdvanceAt = now;
    return { allowed: true };
}
// ---------------------------------------------------------------------------
// CSRF protection for Express routes
// ---------------------------------------------------------------------------
const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_COOKIE = 'csrf_token';
const CSRF_HEADER = 'x-csrf-token';
function readCookie(req, name) {
    const header = req.headers.cookie;
    if (!header)
        return undefined;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = String(header).match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
    return match ? match[1] : undefined;
}
function secureEqual(a, b) {
    if (a.length !== b.length)
        return false;
    try {
        return crypto_1.default.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
    }
    catch {
        return false;
    }
}
function csrfTokenMiddleware(req, res, next) {
    if (STATE_CHANGING.has(req.method)) {
        const cookieToken = readCookie(req, CSRF_COOKIE);
        const header = req.headers[CSRF_HEADER];
        const headerToken = typeof header === 'string' ? header : Array.isArray(header) ? header[0] : undefined;
        if (!cookieToken || !headerToken || !secureEqual(cookieToken, headerToken)) {
            res.status(403).json({ error: 'csrf_invalid', message: 'CSRF token required.' });
            return;
        }
    }
    // Double-submit cookie: issue one when absent so state-changing requests
    // must echo it back through the X-CSRF-Token header.
    if (!readCookie(req, CSRF_COOKIE)) {
        const token = crypto_1.default.randomBytes(16).toString('hex');
        const secure = process.env.NODE_ENV === 'production';
        res.setHeader('Set-Cookie', `csrf_token=${token}; Path=/; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`);
    }
    next();
}
// ---------------------------------------------------------------------------
// Top-level wiring
// ---------------------------------------------------------------------------
/**
 * Wire all security middleware into the Express app and Socket.io server:
 *
 *   - `csrfTokenMiddleware` on all Express routes (state-changing requests
 *     require a valid X-CSRF-Token matching the csrf_token cookie).
 *   - `authenticateJoin` on every Socket.io connection (handshake token when
 *     REQUIRE_JOIN_TOKEN / JOIN_TOKEN are configured).
 *   - `rateLimitMiddleware` per socket, token-bucket throttling for
 *     `chat:send`, `task:action` and `phase:advance`.
 *
 * Call once after `io` and `app` exist, before `io.on('connection', ...)` and
 * `serverHttp.listen()`.
 */
function applySecurity(io, app) {
    app.use(csrfTokenMiddleware);
    io.use(authenticateJoin);
    io.use(rateLimitMiddleware);
}
//# sourceMappingURL=security.js.map