import { z } from 'zod';
import type { ToolContext, ToolDefinition, ToolResult } from '../types/index.js';
import { getErrorMessage } from '../utils/errors.js';

/** LLMs often send `null` for an optional argument they mean to leave out. */
function dropNulls(args: unknown): unknown {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return args;
  return Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null));
}

/**
 * Central tool registry. Tools self-describe with a zod input schema, which
 * the registry uses for both (a) runtime validation before invoking execute
 * and (b) generating the JSON Schema that OpenAI's function-calling API
 * consumes. One source of truth instead of two.
 */
export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>();

  register<T extends z.ZodTypeAny>(tool: ToolDefinition<T>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`);
    }
    this.tools.set(tool.name, tool as unknown as ToolDefinition);
  }

  async execute(name: string, args: unknown, context: ToolContext = {}): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, data: null, source: 'general', error: `Unknown tool: ${name}` };
    }

    const parsed = tool.inputSchema.safeParse(dropNulls(args));
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ');
      return {
        success: false,
        data: null,
        source: 'general',
        error: `Invalid arguments for "${name}": ${detail}`,
      };
    }

    try {
      return await tool.execute(parsed.data, context);
    } catch (err) {
      return {
        success: false,
        data: null,
        source: 'general',
        error: `Tool "${name}" failed: ${getErrorMessage(err)}`,
      };
    }
  }

  /** OpenAI-compatible function definitions, derived from each tool's zod schema. */
  getOpenAITools(): Array<{
    type: 'function';
    function: { name: string; description: string; parameters: Record<string, unknown> };
  }> {
    return Array.from(this.tools.values()).map((tool) => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: z.toJSONSchema(tool.inputSchema) as Record<string, unknown>,
      },
    }));
  }
}

export const toolRegistry = new ToolRegistry();
