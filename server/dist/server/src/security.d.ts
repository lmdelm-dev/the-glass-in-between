import type { Application, NextFunction, Request, Response } from 'express';
import type { Server, Socket } from 'socket.io';
import type { PlayerId, RoomId, SocketData } from 'shared/types/game';
export interface SecuritySocketData extends SocketData {
    /** Set by `authenticateJoin` when a valid handshake token was presented. */
    authenticated?: boolean;
    /** Timestamp (ms) of the last permitted `phase:advance` on this socket. */
    lastPhaseAdvanceAt?: number;
}
export type SecureSocket = Socket & {
    data: SecuritySocketData;
};
/** next callback accepted by socket.io middleware (`socket.use` / `io.use`). */
type SocketNext = (err?: any) => void;
export interface RateLimitRule {
    /** Maximum tokens the bucket can hold (burst allowance). */
    maxTokens: number;
    /** Tokens added per second. */
    refillPerSec: number;
}
export interface RateLimitConfig {
    'chat:send'?: RateLimitRule;
    'task:action'?: RateLimitRule;
    'phase:advance'?: RateLimitRule;
}
export declare const DEFAULT_RATE_LIMITS: Required<RateLimitConfig>;
export declare function rateLimitMiddleware(socket: SecureSocket, next: SocketNext): void;
/** True when content is 1-500 characters and contains no null bytes. */
export declare function validateMessageLength(content: string): boolean;
/** Strip control characters (incl. null bytes) and trim whitespace. */
export declare function sanitizeChatContent(content: string): string;
/**
 * Strict name validation used by `player:join`: 1-24 characters, no control
 * characters, no HTML tags. Returns a type guard so the caller can narrow
 * `name` to `string`.
 */
export declare function validatePlayerName(name: unknown): name is string;
export declare function authenticateJoin(socket: SecureSocket, next: SocketNext): void;
export interface PhaseGateOptions {
    /** Resolve a room by id — needed to check whether the player is eliminated. */
    getRoom?: (roomId: RoomId) => {
        state: {
            players: Map<PlayerId, {
                eliminated: boolean;
            }>;
        };
    } | undefined;
    /** Minimum ms between two permitted `phase:advance` requests on this socket. */
    minIntervalMs?: number;
}
export interface PhaseGateResult {
    allowed: boolean;
    reason?: 'not_joined' | 'no_room' | 'no_player' | 'eliminated' | 'phase_advance_cooldown';
    retryAfterMs?: number;
}
export declare function gatePhaseAdvance(socket: SecureSocket, roomId: RoomId, opts?: PhaseGateOptions): PhaseGateResult;
export declare function csrfTokenMiddleware(req: Request, res: Response, next: NextFunction): void;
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
export declare function applySecurity(io: Server, app: Application): void;
export {};
