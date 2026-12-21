import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Request } from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runAgent: vi.fn(),
  getSession: vi.fn(),
  createSession: vi.fn(),
}));
vi.mock('../agent/agent.js', () => ({ runAgent: mocks.runAgent }));
vi.mock('../agent/memory.js', () => ({
  getSession: mocks.getSession,
  createSession: mocks.createSession,
}));

const { createApp } = await import('../app.js');
const { clientKey } = await import('./chat.js');

let server: Server;
let url: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/chat`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.resetAllMocks();
  mocks.createSession.mockResolvedValue({ id: 's1', messages: [] });
});
afterEach(() => vi.unstubAllEnvs());

const post = (body: unknown) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('POST /api/chat', () => {
  it('answers 503 instead of crashing when the session store is down', async () => {
    mocks.createSession.mockRejectedValue(new Error('ECONNREFUSED'));
    const response = await post({ message: 'hi' });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('ECONNREFUSED');
  });

  it('streams events and hides internal errors', async () => {
    mocks.runAgent.mockImplementation(async ({ onStream }) => {
      onStream({ type: 'token', data: 'Hello' });
      throw new Error('secret detail');
    });
    const text = await (await post({ message: 'hi' })).text();
    expect(text).toContain('"Hello"');
    expect(text).toContain('"type":"error"');
    expect(text).not.toContain('secret detail');
  });

  it('ignores an unknown timezone', async () => {
    await (await post({ message: 'hi', timezone: 'Mars/Base' })).text();
    expect(mocks.runAgent.mock.calls[0][0].timezone).toBeUndefined();
    await (await post({ message: 'hi', timezone: 'Asia/Tokyo' })).text();
    expect(mocks.runAgent.mock.calls[1][0].timezone).toBe('Asia/Tokyo');
  });

  it.each([{}, { message: '   ' }, { message: 'x'.repeat(2001) }])(
    'rejects an invalid message',
    async (body) => expect((await post(body)).status).toBe(400),
  );
});

describe('clientKey', () => {
  const request = (flyIp?: string) => ({ ip: '10.0.0.1', get: () => flyIp }) as unknown as Request;

  it('tells visitors apart behind Fly, and ignores the header elsewhere', () => {
    expect(clientKey(request('1.1.1.1'))).toBe('10.0.0.1');
    vi.stubEnv('FLY_APP_NAME', 'app');
    expect(clientKey(request('1.1.1.1'))).toBe('1.1.1.1');
    expect(clientKey(request('2.2.2.2'))).toBe('2.2.2.2');
  });
});
