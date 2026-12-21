import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { ToolRegistry } from './registry.js';
import type { ToolDefinition } from '../types/index.js';

const echoSchema = z
  .object({
    msg: z.string().min(1),
    count: z.number().int().min(1).optional(),
  })
  .strict();

const echoTool: ToolDefinition<typeof echoSchema> = {
  name: 'echo',
  description: 'Echo a message back',
  inputSchema: echoSchema,
  execute: async ({ msg, count = 1 }) => ({
    success: true,
    source: 'general',
    data: { echoed: msg.repeat(count) },
  }),
};

describe('ToolRegistry', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry();
    registry.register(echoTool);
  });

  it('throws when registering a duplicate tool name', () => {
    expect(() => registry.register(echoTool)).toThrow(/already registered/);
  });

  it('returns an error result for unknown tools', async () => {
    const result = await registry.execute('does-not-exist', {});
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Unknown tool/);
  });

  it('invokes the tool with parsed (typed) args on valid input', async () => {
    const result = await registry.execute('echo', { msg: 'hi', count: 3 });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ echoed: 'hihihi' });
  });

  it('rejects args that fail the zod schema with a structured error', async () => {
    const result = await registry.execute('echo', { msg: '' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Invalid arguments for "echo"/);
  });

  it('rejects args with wrong types', async () => {
    const result = await registry.execute('echo', { msg: 'ok', count: 'not a number' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/count/);
  });

  it('catches errors thrown by execute() and returns a structured failure', async () => {
    const explodingSchema = z.object({}).strict();
    const exploder: ToolDefinition<typeof explodingSchema> = {
      name: 'exploder',
      description: 'Always throws',
      inputSchema: explodingSchema,
      execute: async () => {
        throw new Error('boom');
      },
    };
    registry.register(exploder);

    const result = await registry.execute('exploder', {});
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/exploder.*failed.*boom/);
  });

  it('emits OpenAI-shaped function definitions derived from each schema', () => {
    const tools = registry.getOpenAITools();
    const echo = tools.find((t) => t.function.name === 'echo');
    expect(echo).toBeDefined();
    expect(echo!.type).toBe('function');
    expect(echo!.function.parameters).toMatchObject({
      type: 'object',
      properties: { msg: { type: 'string' }, count: { type: 'integer' } },
      required: ['msg'],
    });
  });

  it('treats null as "not given" for optional arguments', async () => {
    const result = await registry.execute('echo', { msg: 'hi', count: null });
    expect(result.data).toEqual({ echoed: 'hi' });
  });
});
