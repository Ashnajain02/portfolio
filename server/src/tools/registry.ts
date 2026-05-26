import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ToolDefinition, ToolResult } from '../types/index.js';
import { getErrorMessage } from '../utils/errors.js';

/**
 * Central tool registry. Tools self-describe with a zod input schema, which
 * the registry uses for both (a) runtime validation before invoking execute
 * and (b) generating the JSON Schema that OpenAI's function-calling API
 * consumes. One source of truth instead of two.
 */
export class ToolRegistry {
  private tools = new Map<string, ToolDefinition<z.ZodTypeAny>>();

  register<T extends z.ZodTypeAny>(tool: ToolDefinition<T>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`);
    }
    this.tools.set(tool.name, tool as unknown as ToolDefinition<z.ZodTypeAny>);
  }

  get(name: string): ToolDefinition<z.ZodTypeAny> | undefined {
    return this.tools.get(name);
  }

  async execute(name: string, args: unknown): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, data: null, source: 'general', error: `Unknown tool: ${name}` };
    }

    const parsed = tool.inputSchema.safeParse(args);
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
      return await tool.execute(parsed.data);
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
        parameters: zodToJsonSchema(tool.inputSchema, { target: 'openAi' }) as Record<
          string,
          unknown
        >,
      },
    }));
  }
}

export const toolRegistry = new ToolRegistry();
