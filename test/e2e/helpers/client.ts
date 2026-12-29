// E2E test helper: promise-based wrapper around socket.io-client.
//
// The raw client is event/callback oriented. This wrapper adds:
//   - connect(url)      : resolves on 'connect', rejects on 'connect_error' or timeout
//   - disconnect()      : closes the socket and drops the reference
//   - emit(ev, …args)   : fire-and-forget emit (no-op when not connected)
//   - request(ev, …args): emits with an acknowledgement callback; resolves with
//     the server's ack arguments as an array (rejects on timeout)
//   - awaitEvent(ev)    : resolves once with the args of the next matching
//     server-emitted event (e.g. 'state:update', 'chat:message', 'match:end')
//   - on / off / once   : pass-through listeners for server events
//
// Protocol notes for this server:
//   client.request('player:join', name, character)
//     -> resolves with [ok: boolean, playerId: string | null]
//   Most other client events are fire-and-forget (use emit()); observe their
//   results via awaitEvent()/on() on the server emissions the game produces.

import { io, type Socket } from 'socket.io-client';

export interface E2eClient {
  readonly socket: Socket | null;
  readonly isConnected: boolean;
  connect(url: string, options?: Record<string, unknown>): Promise<void>;
  disconnect(): void;
  emit(event: string, ...args: unknown[]): void;
  request<T = unknown>(event: string, ...args: unknown[]): Promise<T>;
  on(event: string, listener: (...args: unknown[]) => void): void;
  off(event: string, listener: (...args: unknown[]) => void): void;
  once(event: string, listener: (...args: unknown[]) => void): void;
  awaitEvent(event: string): Promise<unknown[]>;
}

export interface E2eClientOptions {
  timeoutMs?: number;
}

export function createClient(options: E2eClientOptions = {}): E2eClient {
  const timeoutMs = options.timeoutMs ?? 10000;
  let socket: Socket | null = null;

  const emitSocket = (): Socket | null => socket;

  const connect = (url: string, options?: Record<string, unknown>): Promise<void> => {
    disconnect();
    socket = io(url, { ...options, autoConnect: false, transports: ['polling', 'websocket'] } as never);
    return new Promise((resolve, reject) => {
      const sock = socket!;
      const timer = setTimeout(
        () => reject(new Error(`E2E client: connect to ${url} timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
      sock.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      sock.once('connect_error', (err: unknown) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(`connect_error: ${String(err)}`));
      });
      sock.connect();
    });
  };

  const disconnect = (): void => {
    socket?.disconnect();
    socket = null;
  };

  const emit = (event: string, ...args: unknown[]): void => {
    socket?.emit(event, ...args);
  };

  const request = <T = unknown>(event: string, ...args: unknown[]): Promise<T> => {
    const sock = socket;
    if (!sock) {
      return Promise.reject(new Error('E2E client: not connected'));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error(`E2E client: request "${event}" timed out after ${timeoutMs}ms (no acknowledgement)`),
          ),
        timeoutMs,
      );
      // socket.io acknowledgements pass the server's callback args individually;
      // resolve with all of them as an array so nothing is lost (e.g. player:join
      // acks with [ok, playerId]).
      (sock as unknown as { emit: (event: string, ...args: unknown[]) => void }).emit(
        event,
        ...args,
        (...response: unknown[]) => {
          clearTimeout(timer);
          resolve(response as unknown as T);
        },
      );
    });
  };

  const on = (event: string, listener: (...args: unknown[]) => void): void => {
    socket?.on(event as never, listener as never);
  };

  const off = (event: string, listener: (...args: unknown[]) => void): void => {
    socket?.off(event as never, listener as never);
  };

  const once = (event: string, listener: (...args: unknown[]) => void): void => {
    socket?.once(event as never, listener as never);
  };

  const awaitEvent = (event: string): Promise<unknown[]> => {
    const sock = socket;
    if (!sock) {
      return Promise.reject(new Error('E2E client: not connected'));
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`E2E client: awaitEvent "${event}" timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
      sock.once(event as never, (...args: unknown[]) => {
        clearTimeout(timer);
        resolve(args);
      });
    });
  };

  return {
    get socket() {
      return emitSocket();
    },
    get isConnected() {
      return socket?.connected ?? false;
    },
    connect,
    disconnect,
    emit,
    request,
    on,
    off,
    once,
    awaitEvent,
  };
}

/** Standalone helper to disconnect a client (kept for helper-compat). */
export function disconnect(client: E2eClient): void {
  client.disconnect();
}

/** Sleep helper used across E2E tests. */
export function waitForMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
