// E2E test helper: starts/stops the Glass In Between Socket.io server as a
// child process.
//
// startServer() spawns the real server (the tsx CLI running server/src/index.ts)
// on a configurable port and resolves once the server logs its "listening on
// port" line. stop() terminates the server process and waits for exit. The
// returned handle exposes the port and URL E2E clients should connect to.
//
// Example:
//   const server = await startServer({ port: 31337 });
//   try { ... } finally { await server.stop(); }

import { spawn, execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../server');
const DEFAULT_PORT = 3000;
const READY_LINE = 'The Glass In Between server listening on port';
const START_TIMEOUT_MS = 20000;
const STOP_GRACE_MS = 5000;

// npx and .bin/*.cmd are extensionless/script shims that Node cannot spawn
// directly on Windows; run the tsx CLI JS through node instead.
const TSX_CLI = path.join(SERVER_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');

export interface ServerHandle {
  readonly port: number;
  readonly url: string;
  readonly isRunning: () => boolean;
  stop(): Promise<void>;
}

/**
 * Spawn the real server as a child process.
 *
 * Resolves when the server is ready to accept connections. Rejects if the
 * process exits before becoming ready or if the startup timeout elapses.
 * The returned handle's stop() must be called to tear the server down.
 */
export async function startServer(options: { port?: number } = {}): Promise<ServerHandle> {
  const port = options.port ?? DEFAULT_PORT;
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test' };

  const proc = spawn(process.execPath, [TSX_CLI, 'src/index.ts'], {
    cwd: SERVER_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let log = '';
  const append = (chunk: Buffer) => {
    log += chunk.toString('utf8');
  };
  proc.stdout.on('data', append);
  proc.stderr.on('data', append);

  // Tracked separately from proc.exitCode: on Windows, exitCode is null when
  // a process is killed by signal, so it cannot be used to test liveness.
  let exited = false;
  proc.once('exit', () => {
    exited = true;
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            `E2E server did not become ready on port ${port} within ${START_TIMEOUT_MS}ms\n-- server log --\n${log}`,
          ),
        ),
      START_TIMEOUT_MS,
    );

    const checkReady = () => {
      if (log.includes(READY_LINE)) {
        clearTimeout(timer);
        resolve();
      }
    };

    proc.stdout.on('data', checkReady);
    proc.stderr.on('data', checkReady);
    checkReady(); // output may have arrived between spawn and listener attachment

    proc.once('exit', (code: number | null) => {
      clearTimeout(timer);
      reject(
        new Error(
          `E2E server process exited with code ${code} before becoming ready on port ${port}\n-- server log --\n${log}`,
        ),
      );
    });
  });

  const stop = async (): Promise<void> => {
    if (exited) return;

    // Hard total teardown budget so stop() always returns regardless of whether
    // the (possibly orphaned) child process exits. Without this, stop() can
    // hang indefinitely on Windows where proc.kill() does not tear down the
    // tsx/node process tree.
    const TOTAL_STOP_BUDGET_MS = 8000;
    const deadline = Date.now() + TOTAL_STOP_BUDGET_MS;

    const waitForExit = (): Promise<void> =>
      new Promise<void>((resolve) => {
        proc.once('exit', () => resolve());
      });

    // Ask nicely first.
    try {
      proc.kill();
    } catch {
      // ignore
    }
    await Promise.race([waitForExit(), new Promise((resolve) => setTimeout(resolve, STOP_GRACE_MS))]);

    if (!exited) {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      const remaining = Math.max(0, deadline - Date.now());
      if (remaining > 0) {
        await Promise.race([waitForExit(), new Promise((resolve) => setTimeout(resolve, remaining))]);
      }
    }

    // Ultimate fallback on Windows: kill the whole process tree synchronously.
    if (!exited && process.platform === 'win32') {
      try {
        execSync(`taskkill /T /F /PID ${proc.pid}`, { stdio: 'ignore' });
      } catch {
        // ignore
      }
      const remaining = Math.max(0, deadline - Date.now());
      if (remaining > 0) {
        await Promise.race([waitForExit(), new Promise((resolve) => setTimeout(resolve, remaining))]);
      }
    }
  };

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    isRunning: () => !exited,
    stop,
  };
}
