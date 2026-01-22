/**
 * @m0rphic/jsx-render - Server Module
 *
 * Server-side APIs for AI-powered UI generation with streaming support.
 * This module provides utilities for Node.js backends to communicate with
 * Claude and generate UI components via JSONL streaming.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ContentBlock } from '@anthropic-ai/sdk/resources/messages';
import type { JSXElement, StyleTokenNamespace } from '../core/types';
import { generateUITool, generateStyleTool } from '../core/schema';

// ============================================================================
// Types
// ============================================================================

/**
 * Function type for building custom system prompts
 */
export type SystemPromptBuilder = (options: GenerateOptions) => string;

/**
 * Configuration for creating a UI generator
 */
export interface UIGeneratorConfig {
  /** Anthropic API key (defaults to ANTHROPIC_API_KEY env var) */
  apiKey?: string;

  /** Default model to use */
  defaultModel?: string;

  /** Default max tokens */
  defaultMaxTokens?: number;

  /** Custom Anthropic client instance */
  client?: Anthropic;

  /**
   * Custom system prompt (completely replaces the default)
   * Use this for full control over the system prompt
   */
  systemPrompt?: string;

  /**
   * Custom system prompt builder function
   * Receives GenerateOptions and returns the complete system prompt
   * Takes precedence over `systemPrompt` if both are provided
   */
  systemPromptBuilder?: SystemPromptBuilder;
}

/**
 * Options for UI generation
 */
export interface GenerateOptions {
  /** User prompt */
  prompt: string;

  /** Model to use */
  model?: string;

  /** Max tokens for response */
  maxTokens?: number;

  /** User behavior/preferences */
  userBehavior?: {
    colorScheme?: 'light' | 'dark';
    device?: 'mobile' | 'tablet' | 'desktop';
    locale?: string;
  };

  /** Style namespace for token-based generation */
  styleNamespace?: StyleTokenNamespace;

  /** Custom system prompt additions */
  systemPromptAdditions?: string;

  /** Available handler names for the AI to reference */
  availableHandlers?: string[];
}

/**
 * Result from complete UI generation
 */
export interface GenerateUIResult {
  /** Generated UI element */
  ui: JSXElement;

  /** Model used */
  model: string;

  /** Token usage */
  usage: {
    inputTokens: number;
    outputTokens: number;
  };

  /** Timing information */
  timing: {
    totalMs: number;
    totalSeconds: number;
  };
}

/**
 * Metadata returned with UI generation
 */
export interface UIMetadata {
  suggestedName?: string;
  description?: string;
  accessibility?: string[];
  responsiveness?: string[];
  /** Map of text content to suggested placeholder variable names */
  placeholders?: Record<string, string>;
}

/**
 * JSONL Patch operation types
 */
export type PatchOp =
  | { op: 'init'; value: JSXElement; metadata?: UIMetadata }
  | { op: 'set'; path: string; value: unknown }
  | { op: 'append'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'done'; usage?: { inputTokens: number; outputTokens: number }; metadata?: UIMetadata }
  | { op: 'error'; message: string };

/**
 * Stream event callback
 */
export type StreamCallback = (patch: PatchOp) => void;

/**
 * UI Generator instance
 */
export interface UIGenerator {
  /**
   * Generate UI completely (non-streaming)
   */
  generateUI(options: GenerateOptions): Promise<GenerateUIResult>;

  /**
   * Stream UI generation via JSONL patches
   * Returns a ReadableStream for HTTP streaming
   */
  streamUI(options: GenerateOptions): ReadableStream<Uint8Array>;

  /**
   * Stream UI generation with callback
   */
  streamUIWithCallback(
    options: GenerateOptions,
    callback: StreamCallback
  ): Promise<void>;

  /**
   * Generate style tokens
   */
  generateStyle(
    prompt: string,
    options?: { colorScheme?: 'light' | 'dark' | 'both'; model?: string }
  ): Promise<{ namespace: StyleTokenNamespace; usage: { inputTokens: number; outputTokens: number } }>;
}

// ============================================================================
// Constants
// ============================================================================

const DEFAULT_MODEL = 'claude-haiku-4-5-20251001';
const DEFAULT_MAX_TOKENS = 8192;

const DEFAULT_HANDLERS = [
  'handleSubmit',
  'handleClick',
  'handleSend',
  'handleReceive',
  'handleSwap',
  'handleChange',
  'handleClose',
  'handleOpen',
  'handleToggle',
  'handleSelect',
];

// ============================================================================
// System Prompt Builder
// ============================================================================

/**
 * Build the default system prompt for UI generation.
 * Export this so users can extend or reference it when creating custom prompts.
 *
 * @example
 * ```typescript
 * import { buildDefaultSystemPrompt, createUIGenerator } from '@m0rphic/jsx-render/server';
 *
 * // Extend the default prompt
 * const generator = createUIGenerator({
 *   apiKey: 'your-key',
 *   systemPromptBuilder: (options) => {
 *     const defaultPrompt = buildDefaultSystemPrompt(options);
 *     return defaultPrompt + '\n\nADDITIONAL RULES:\n- Always use dark mode colors';
 *   },
 * });
 *
 * // Or completely replace it
 * const generator = createUIGenerator({
 *   apiKey: 'your-key',
 *   systemPrompt: 'You are a minimalist designer. Generate simple UI.',
 * });
 * ```
 */
export function buildDefaultSystemPrompt(options: GenerateOptions): string {
  const { userBehavior, styleNamespace, availableHandlers = DEFAULT_HANDLERS } = options;

  let prompt = `You are an expert UI/UX designer. Generate beautiful, modern React UI using the generate_ui tool.

IMPORTANT GUIDELINES:
1. Use semantic HTML tags (div, section, header, footer, nav, main, article)
2. Apply Tailwind CSS for ALL styling - no inline styles
3. Create responsive designs with Tailwind prefixes (sm:, md:, lg:)
4. Use modern design patterns (cards, gradients, shadows, rounded corners)
5. Reference handlers by NAME (string), not functions: { "onClick": "handleClick" }

AVAILABLE HANDLERS (use these exact names):
${availableHandlers.map((h) => `- ${h}`).join('\n')}

COLOR PALETTE:
- Primary: blue-500, blue-600
- Accent: purple-500, purple-600
- Success: green-500
- Error: red-500
- Background: gray-50 (light), gray-900 (dark)
- Cards: white (light), gray-800 (dark)
`;

  if (userBehavior) {
    prompt += `
USER PREFERENCES:
- Color Scheme: ${userBehavior.colorScheme || 'light'}
- Device: ${userBehavior.device || 'desktop'}
${userBehavior.locale ? `- Locale: ${userBehavior.locale}` : ''}
`;
  }

  if (styleNamespace) {
    const tokensList = Object.keys(styleNamespace.tokens)
      .map(
        (name) =>
          `$${name}: ${styleNamespace.tokens[name].description || styleNamespace.tokens[name].classes.substring(0, 50) + '...'}`
      )
      .join('\n');

    prompt += `
AVAILABLE STYLE TOKENS (use $tokenName in className):
${tokensList}

EXAMPLE USAGE:
- className: "$card" - applies the card token styles
- className: "$buttonPrimary w-full" - token + additional classes

IMPORTANT: Prefer using style tokens over raw Tailwind classes for consistency.
`;
  }

  if (options.systemPromptAdditions) {
    prompt += `\n${options.systemPromptAdditions}`;
  }

  prompt += `

SCOPE MATCHING:
- If the user asks for a SINGLE element (button, input, card), generate ONLY that element
- If the user asks for a SECTION or COMPONENT, generate that component with appropriate children
- If the user asks for a PAGE or DASHBOARD, generate a complete page layout
- Match the complexity of your output to what the user actually requested
- Do NOT add extra sections, navigation, or containers unless specifically asked

METADATA REQUIREMENTS:
- ALWAYS include a suggestedName in metadata - this is REQUIRED
- The suggestedName should be a concise PascalCase name describing the component
- Examples: "LoginForm", "PricingCard", "HeroSection", "NavigationMenu", "UserProfileCard"
- Keep names descriptive but short (2-4 words max)

PLACEHOLDER MAPPING (for dynamic data binding):
- Include a "placeholders" object in metadata mapping text content to variable names
- For each significant text element, suggest a camelCase variable name
- Focus on text that users would likely want to make dynamic: titles, prices, descriptions, button labels
- Example: { "Professional Plan": "planName", "$99/month": "price", "Get Started": "ctaText" }
- Skip purely structural text (like bullet points, icons) that wouldn't be dynamic

Generate a visually appealing UI that matches the user's requested scope.`;

  return prompt;
}

// ============================================================================
// JSON Parser Helper
// ============================================================================

/**
 * Parse UI response from Claude (handles string or object)
 */
function parseUIResponse(ui: unknown): JSXElement {
  if (typeof ui === 'object' && ui !== null) {
    return ui as JSXElement;
  }

  if (typeof ui === 'string') {
    let cleanedString = ui.trim();

    // Find where the JSON object ends (matching braces)
    let braceCount = 0;
    let jsonEndIndex = -1;
    let inString = false;
    let escape = false;

    for (let i = 0; i < cleanedString.length; i++) {
      const char = cleanedString[i];

      if (escape) {
        escape = false;
        continue;
      }

      if (char === '\\' && inString) {
        escape = true;
        continue;
      }

      if (char === '"' && !escape) {
        inString = !inString;
        continue;
      }

      if (!inString) {
        if (char === '{') braceCount++;
        else if (char === '}') {
          braceCount--;
          if (braceCount === 0) {
            jsonEndIndex = i + 1;
            break;
          }
        }
      }
    }

    if (jsonEndIndex > 0 && jsonEndIndex < cleanedString.length) {
      cleanedString = cleanedString.slice(0, jsonEndIndex);
    }

    try {
      return JSON.parse(cleanedString) as JSXElement;
    } catch (parseError) {
      throw new Error(
        `Invalid UI JSON returned by Claude: ${parseError instanceof Error ? parseError.message : 'Parse error'}`
      );
    }
  }

  throw new Error('UI is neither object nor string: ' + typeof ui);
}

// ============================================================================
// JSONL Streaming Helpers
// ============================================================================

/**
 * Convert a patch operation to JSONL line
 */
function patchToJSONL(patch: PatchOp): string {
  return JSON.stringify(patch) + '\n';
}

/**
 * Create a text encoder for streaming
 */
const encoder = new TextEncoder();

// ============================================================================
// UI Generator Factory
// ============================================================================

/**
 * Creates a UI generator instance for server-side AI-powered UI generation
 *
 * @example
 * ```typescript
 * import { createUIGenerator } from '@m0rphic/jsx-render/server';
 *
 * const generator = createUIGenerator({
 *   apiKey: process.env.ANTHROPIC_API_KEY,
 * });
 *
 * // Complete generation
 * const result = await generator.generateUI({
 *   prompt: 'Create a login form',
 * });
 *
 * // Streaming generation (for HTTP response)
 * const stream = generator.streamUI({
 *   prompt: 'Create a dashboard',
 * });
 * return new Response(stream, {
 *   headers: { 'Content-Type': 'text/plain' },
 * });
 * ```
 */
export function createUIGenerator(config: UIGeneratorConfig = {}): UIGenerator {
  const {
    apiKey = process.env.ANTHROPIC_API_KEY,
    defaultModel = DEFAULT_MODEL,
    defaultMaxTokens = DEFAULT_MAX_TOKENS,
    client: providedClient,
    systemPrompt: customSystemPrompt,
    systemPromptBuilder: customSystemPromptBuilder,
  } = config;

  const client =
    providedClient ||
    new Anthropic({
      apiKey,
    });

  // Helper to get the system prompt based on config
  const getSystemPrompt = (options: GenerateOptions): string => {
    // Priority: systemPromptBuilder > systemPrompt > default
    if (customSystemPromptBuilder) {
      return customSystemPromptBuilder(options);
    }
    if (customSystemPrompt) {
      return customSystemPrompt;
    }
    return buildDefaultSystemPrompt(options);
  };

  return {
    /**
     * Generate UI completely (non-streaming)
     */
    async generateUI(options: GenerateOptions): Promise<GenerateUIResult> {
      const startTime = Date.now();
      const model = options.model || defaultModel;
      const maxTokens = options.maxTokens || defaultMaxTokens;

      const response = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system: getSystemPrompt(options),
        messages: [{ role: 'user', content: options.prompt }],
        tools: [generateUITool],
        tool_choice: { type: 'tool', name: 'generate_ui' },
      });

      if (response.stop_reason === 'max_tokens') {
        throw new Error('Response truncated - UI too complex. Try a simpler prompt.');
      }

      const toolUse = response.content.find((block: ContentBlock) => block.type === 'tool_use');

      if (!toolUse || toolUse.type !== 'tool_use') {
        throw new Error('No tool use in response');
      }

      const input = toolUse.input as { ui?: unknown };
      if (!input?.ui) {
        throw new Error('Tool use found but UI data is missing');
      }

      const uiData = parseUIResponse(input.ui);
      const elapsed = Date.now() - startTime;

      return {
        ui: uiData,
        model,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
        timing: {
          totalMs: elapsed,
          totalSeconds: elapsed / 1000,
        },
      };
    },

    /**
     * Stream UI generation via JSONL patches
     */
    streamUI(options: GenerateOptions): ReadableStream<Uint8Array> {
      const model = options.model || defaultModel;
      const maxTokens = options.maxTokens || defaultMaxTokens;
      const systemPrompt = getSystemPrompt(options);

      return new ReadableStream({
        async start(controller) {
          try {
            // Use streaming API
            const stream = client.messages.stream({
              model,
              max_tokens: maxTokens,
              system: systemPrompt,
              messages: [{ role: 'user', content: options.prompt }],
              tools: [generateUITool],
              tool_choice: { type: 'tool', name: 'generate_ui' },
            });

            let jsonBuffer = '';
            let isCollectingToolInput = false;
            let currentDepth = 0;
            let inString = false;
            let escape = false;

            stream.on('text', () => {
              // Text events are for non-tool responses, ignore
            });

            // Track last sent UI for comparison
            let lastSentJSON = '';
            let updateCount = 0;

            stream.on('inputJson', (json: string) => {
              // Accumulate the JSON being streamed
              jsonBuffer += json;
              isCollectingToolInput = true;

              // Track JSON depth
              for (const char of json) {
                if (escape) {
                  escape = false;
                  continue;
                }
                if (char === '\\' && inString) {
                  escape = true;
                  continue;
                }
                if (char === '"' && !escape) {
                  inString = !inString;
                  continue;
                }
                if (!inString) {
                  if (char === '{' || char === '[') currentDepth++;
                  if (char === '}' || char === ']') currentDepth--;
                }
              }

              // Try progressive parsing - attempt to complete partial JSON
              try {
                // Try to parse as-is first
                let parsed: { ui?: unknown } | null = null;

                try {
                  parsed = JSON.parse(jsonBuffer);
                } catch {
                  // Try to complete incomplete JSON by closing open structures
                  let fixedBuffer = jsonBuffer;
                  let tempInString = false;
                  let tempEscape = false;
                  const openBrackets: string[] = [];

                  for (const char of fixedBuffer) {
                    if (tempEscape) {
                      tempEscape = false;
                      continue;
                    }
                    if (char === '\\' && tempInString) {
                      tempEscape = true;
                      continue;
                    }
                    if (char === '"' && !tempEscape) {
                      tempInString = !tempInString;
                      continue;
                    }
                    if (!tempInString) {
                      if (char === '{') openBrackets.push('}');
                      else if (char === '[') openBrackets.push(']');
                      else if (char === '}' || char === ']') openBrackets.pop();
                    }
                  }

                  // Close any open strings and brackets
                  if (tempInString) fixedBuffer += '"';
                  while (openBrackets.length > 0) {
                    fixedBuffer += openBrackets.pop();
                  }

                  try {
                    parsed = JSON.parse(fixedBuffer);
                  } catch {
                    // Still can't parse, wait for more data
                  }
                }

                // If we have UI data and it's different from last sent, stream it
                if (parsed?.ui) {
                  const uiJSON = JSON.stringify(parsed.ui);
                  if (uiJSON !== lastSentJSON && uiJSON.length > lastSentJSON.length) {
                    const ui = typeof parsed.ui === 'object' ? parsed.ui as JSXElement : null;
                    if (ui && ui.tag) {
                      controller.enqueue(encoder.encode(patchToJSONL({ op: 'init', value: ui })));
                      lastSentJSON = uiJSON;
                      updateCount++;
                    }
                  }
                }
              } catch {
                // Still accumulating, not yet valid JSON
              }
            });

            // Wait for completion
            const finalMessage = await stream.finalMessage();

            // Parse the complete response
            const toolUse = finalMessage.content.find((block) => block.type === 'tool_use');
            let parseError: Error | null = null;
            let metadata: UIMetadata | undefined;

            if (toolUse && toolUse.type === 'tool_use') {
              const input = toolUse.input as { ui?: unknown; metadata?: UIMetadata };

              // Extract metadata if present
              if (input?.metadata) {
                metadata = input.metadata;
              }

              if (input?.ui) {
                try {
                  const ui = parseUIResponse(input.ui);
                  // Send complete UI with metadata
                  controller.enqueue(encoder.encode(patchToJSONL({ op: 'init', value: ui, metadata })));
                } catch (err) {
                  // Store error but continue to send done with partial info
                  parseError = err instanceof Error ? err : new Error('Parse error');
                  console.error('[streamUI] Parse error:', parseError.message);
                  // Try to extract partial valid JSON
                  if (typeof input.ui === 'string') {
                    try {
                      // Attempt to fix common JSON issues
                      const fixed = input.ui
                        .replace(/,\s*}/g, '}')  // Remove trailing commas before }
                        .replace(/,\s*]/g, ']'); // Remove trailing commas before ]
                      const ui = JSON.parse(fixed);
                      controller.enqueue(encoder.encode(patchToJSONL({ op: 'init', value: ui, metadata })));
                      parseError = null; // Fixed successfully
                    } catch {
                      // Could not fix, will report error
                    }
                  }
                }
              }
            }

            // Send done with usage info and metadata (even if parse had issues)
            controller.enqueue(
              encoder.encode(
                patchToJSONL({
                  op: 'done',
                  usage: {
                    inputTokens: finalMessage.usage.input_tokens,
                    outputTokens: finalMessage.usage.output_tokens,
                  },
                  metadata,
                })
              )
            );

            // If there was a parse error, also send error event
            if (parseError) {
              controller.enqueue(encoder.encode(patchToJSONL({ op: 'error', message: parseError.message })));
            }

            controller.close();
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            console.error('[streamUI] Error:', message);
            controller.enqueue(encoder.encode(patchToJSONL({ op: 'error', message })));
            controller.close();
          }
        },
      });
    },

    /**
     * Stream UI generation with callback
     */
    async streamUIWithCallback(
      options: GenerateOptions,
      callback: StreamCallback
    ): Promise<void> {
      const model = options.model || defaultModel;
      const maxTokens = options.maxTokens || defaultMaxTokens;
      const systemPrompt = getSystemPrompt(options);

      try {
        const stream = client.messages.stream({
          model,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages: [{ role: 'user', content: options.prompt }],
          tools: [generateUITool],
          tool_choice: { type: 'tool', name: 'generate_ui' },
        });

        const finalMessage = await stream.finalMessage();

        const toolUse = finalMessage.content.find((block) => block.type === 'tool_use');

        if (toolUse && toolUse.type === 'tool_use') {
          const input = toolUse.input as { ui?: unknown };
          if (input?.ui) {
            const ui = parseUIResponse(input.ui);
            callback({ op: 'init', value: ui });
          }
        }

        callback({
          op: 'done',
          usage: {
            inputTokens: finalMessage.usage.input_tokens,
            outputTokens: finalMessage.usage.output_tokens,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        callback({ op: 'error', message });
      }
    },

    /**
     * Generate style tokens
     */
    async generateStyle(
      prompt: string,
      options?: { colorScheme?: 'light' | 'dark' | 'both'; model?: string }
    ) {
      const model = options?.model || defaultModel;

      const systemPrompt = `You are an expert UI/UX designer specializing in design systems.
Generate comprehensive Tailwind CSS style tokens based on the user's description.

IMPORTANT:
1. Generate tokens for ALL common components (card, button, input, heading, text, etc.)
2. Each token should have complete Tailwind classes
3. Include hover:, focus:, and dark: variants where appropriate
4. Ensure visual consistency across all tokens
5. Follow the user's aesthetic description precisely

COLOR SCHEME: ${options?.colorScheme || 'both light and dark modes'}

Generate a cohesive design system that captures the described aesthetic.`;

      const response = await client.messages.create({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: 'user', content: `Create a style token system for: ${prompt}` }],
        tools: [generateStyleTool],
        tool_choice: { type: 'tool', name: 'generate_style' },
      });

      const toolUse = response.content.find((block: ContentBlock) => block.type === 'tool_use');

      if (!toolUse || toolUse.type !== 'tool_use') {
        throw new Error('No tool use in response');
      }

      const input = toolUse.input as { namespace?: StyleTokenNamespace };

      return {
        namespace: {
          ...input.namespace!,
          sourcePrompt: prompt,
          metadata: {
            generatedAt: new Date().toISOString(),
            model,
          },
        } as StyleTokenNamespace,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },
  };
}

// ============================================================================
// Express/Node.js Middleware Helpers
// ============================================================================

/**
 * Create an Express-compatible request handler for UI generation
 *
 * @example
 * ```typescript
 * import express from 'express';
 * import { createUIGenerator, createGenerateHandler } from '@m0rphic/jsx-render/server';
 *
 * const app = express();
 * const generator = createUIGenerator();
 *
 * app.post('/api/generate', createGenerateHandler(generator));
 * app.post('/api/generate-stream', createStreamHandler(generator));
 * ```
 */
export function createGenerateHandler(generator: UIGenerator) {
  return async (req: { body: GenerateOptions }, res: { json: (data: unknown) => void; status: (code: number) => { json: (data: unknown) => void } }) => {
    const startTime = Date.now();
    try {
      const result = await generator.generateUI(req.body);
      res.json({
        success: true,
        ...result,
      });
    } catch (error) {
      const elapsed = Date.now() - startTime;
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timing: {
          totalMs: elapsed,
          totalSeconds: elapsed / 1000,
        },
      });
    }
  };
}

/**
 * Create an Express-compatible request handler for streaming UI generation
 */
export function createStreamHandler(generator: UIGenerator) {
  return async (req: { body: GenerateOptions }, res: { setHeader: (name: string, value: string) => void; write: (data: string) => void; end: () => void }) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const stream = generator.streamUI(req.body);
    const reader = stream.getReader();
    const decoder = new TextDecoder();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(decoder.decode(value));
      }
    } finally {
      res.end();
    }
  };
}

// ============================================================================
// Re-exports
// ============================================================================

export { generateUITool, generateStyleTool } from '../core/schema';
export type { JSXElement, StyleTokenNamespace } from '../core/types';

// Export constants for custom prompt builders
export { DEFAULT_HANDLERS };
