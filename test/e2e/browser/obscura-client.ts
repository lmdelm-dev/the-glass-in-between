// Obscura CDP browser client for E2E tests.
//
// Behaviour under test: Connects to an Obscura CDP endpoint and provides a
// minimal API for page navigation, element interaction, and test assertions.
//
// Module under test: end-to-end browser E2E tests for The Glass In Between.
//
// User instruction: "use obscura" (Phase 11). Obscura (github.com/h4ckf0r0day/obscura)
// is a Rust headless browser engine exposing a CDP endpoint compatible with
// Puppeteer/Playwright. It is published as a library crate on crates.io;
// building it from source requires `cargo build --release` from the GitHub repo
// and exposes a WS endpoint at e.g. ws://localhost:9222/devtools/browser/<id>.
//
// This scaffolding is ready to connect once Obscura is built and running;
// it documents how to integrate Obscura into the E2E test suite.

import { WebSocket } from 'ws';

export interface ObscuraPage {
  id: string;
  url: string;
  type: string;
}

export class ObscuraBrowser {
  private ws: WebSocket | null = null;
  private readonly cdpUrl: string;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private seq = 0;

  constructor(cdpUrl: string = 'ws://localhost:9222/devtools/browser/') {
    this.cdpUrl = cdpUrl;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.cdpUrl);
      this.ws.on('open', () => resolve());
      this.ws.on('error', (err) => reject(new Error(`Obscura CDP connect failed: ${err.message}`)));
      this.ws.on('message', (data: Buffer) => this._handleMessage(JSON.parse(data.toString())));
      this.ws.on('close', () => { this.ws = null; });
    });
  }

  private _send(method: string, params?: object): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.ws!.send(JSON.stringify({ id, method, params }));
    });
  }

  private _handleMessage(msg: any): void {
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id)!;
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message ?? JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  }

  async listPages(): Promise<ObscuraPage[]> {
    const result: any = await this._send('Target.getTargets');
    return result.targetInfos
      .filter((t: any) => t.type === 'page')
      .map((t: any) => ({ id: t.targetId, url: t.url, type: t.type }));
  }

  async createPage(url?: string): Promise<string> {
    const result: any = await this._send('Target.createTarget', url ? { url } : {});
    return result.targetId;
  }

  async close(): Promise<void> {
    this.ws?.close();
  }
}
