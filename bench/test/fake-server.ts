// A small WebSocket server for the bench's tests: it speaks Fidget's wire (text frames of JSON) on a free local port,
// answers hello with ready, and hands every message to the test's script, which sends events back. Started with
// `greets: false`, it leaves the answer to a hello to the script.

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import type { ClientMessage, ServerEvent } from '@fidget/shared';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export type Reply = (e: ServerEvent, afterMs?: number) => void;
export type Script = (m: ClientMessage, reply: Reply) => void;

function frame(text: string): Buffer {
  const body = Buffer.from(text, 'utf8');
  if (body.length < 126) return Buffer.concat([Buffer.from([0x81, body.length]), body]);
  if (body.length < 65_536) {
    const head = Buffer.from([0x81, 126, 0, 0]);
    head.writeUInt16BE(body.length, 2);
    return Buffer.concat([head, body]);
  }
  const head = Buffer.alloc(10);
  head[0] = 0x81;
  head[1] = 127;
  head.writeBigUInt64BE(BigInt(body.length), 2);
  return Buffer.concat([head, body]);
}

/** Reads whole client frames off the front of the buffer: [opcode, payload] each, and what is left over. */
function frames(buf: Buffer): { got: [number, Buffer][]; rest: Buffer } {
  const got: [number, Buffer][] = [];
  let at = 0;
  for (;;) {
    if (buf.length - at < 2) break;
    const op = buf[at] & 0x0f;
    const masked = (buf[at + 1] & 0x80) !== 0;
    let len = buf[at + 1] & 0x7f;
    let head = 2;
    if (len === 126) {
      if (buf.length - at < 4) break;
      len = buf.readUInt16BE(at + 2);
      head = 4;
    } else if (len === 127) {
      if (buf.length - at < 10) break;
      len = Number(buf.readBigUInt64BE(at + 2));
      head = 10;
    }
    const maskAt = at + head;
    const bodyAt = maskAt + (masked ? 4 : 0);
    if (buf.length < bodyAt + len) break;
    const body = Buffer.from(buf.subarray(bodyAt, bodyAt + len));
    if (masked) for (let i = 0; i < body.length; i += 1) body[i] ^= buf[maskAt + (i % 4)];
    got.push([op, body]);
    at = bodyAt + len;
  }
  return { got, rest: buf.subarray(at) };
}

export class FakeServer {
  readonly received: ClientMessage[] = [];
  private readonly sockets = new Set<Socket>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  private readonly http: Server;
  private readonly script: Script;
  private readonly greets: boolean;

  private constructor(http: Server, script: Script, greets: boolean) {
    this.http = http;
    this.script = script;
    this.greets = greets;
  }

  static async start(script: Script, o: { greets?: false } = {}): Promise<FakeServer> {
    const http = createServer((_req, res) => res.writeHead(426).end());
    const server = new FakeServer(http, script, o.greets !== false);
    http.on('upgrade', (req, socket: Socket) => server.accept(String(req.headers['sec-websocket-key'] ?? ''), socket));
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    return server;
  }

  get url(): string {
    return `ws://127.0.0.1:${(this.http.address() as AddressInfo).port}/session`;
  }

  async close(): Promise<void> {
    for (const t of this.timers) clearTimeout(t);
    for (const s of this.sockets) s.destroy();
    await new Promise<void>((resolve) => this.http.close(() => resolve()));
  }

  private accept(key: string, socket: Socket): void {
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    const accept = createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const reply: Reply = (e, afterMs = 0) => {
      const t = setTimeout(() => {
        this.timers.delete(t);
        if (!socket.destroyed) socket.write(frame(JSON.stringify(e)));
      }, afterMs);
      this.timers.add(t);
    };
    let pending: Buffer = Buffer.alloc(0);
    socket.on('data', (chunk: Buffer) => {
      const { got, rest } = frames(Buffer.concat([pending, chunk]));
      pending = rest;
      for (const [op, body] of got) {
        if (op === 0x8) {
          socket.end(Buffer.from([0x88, 0]));
          return;
        }
        if (op !== 0x1) continue;
        const m = JSON.parse(body.toString('utf8')) as ClientMessage;
        this.received.push(m);
        if (m.t === 'hello' && this.greets) reply({ t: 'ready', v: 1, mode: m.mode, listen: m.listen, voices: m.voices ?? 'all' });
        this.script(m, reply);
      }
    });
  }
}
