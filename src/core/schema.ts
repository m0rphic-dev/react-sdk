/**
 * @m0rphic/jsx-render - Tool Schema
 *
 * JSON Schema definitions for Claude Tool Use
 * These can be used with any Claude API client (Anthropic SDK, direct API calls, etc.)
 */

/**
 * Claude Tool definition type (compatible with Anthropic SDK)
 */
export interface ClaudeTool {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    $defs?: Record<string, unknown>;
  };
}

/**
 * JSON Schema for a single JSX element (recursive)
 */
const jsxElementSchema = {
  type: 'object',
  description: 'A JSX element that can be rendered to React',
  properties: {
    tag: {
      type: 'string',
      description: `HTML tag name (div, span, button, input, etc.) or custom component name.
Common tags: div, span, section, article, header, footer, nav, main,
h1-h6, p, a, button, input, textarea, select, form, label,
ul, ol, li, table, tr, td, th, img, svg, path`,
    },
    className: {
      type: 'string',
      description: `Tailwind CSS utility classes for styling. Use space-separated classes.
Examples:
- Layout: flex, grid, block, inline-flex, hidden
- Spacing: p-4, px-6, py-2, m-4, mx-auto, gap-4
- Sizing: w-full, h-screen, max-w-md, min-h-[200px]
- Colors: bg-blue-500, text-white, border-gray-200
- Typography: text-xl, font-bold, text-center, leading-relaxed
- Effects: shadow-lg, rounded-xl, opacity-50, blur-sm
- States: hover:bg-blue-600, focus:ring-2, dark:bg-gray-800
- Responsive: sm:flex, md:grid-cols-2, lg:text-xl`,
    },
    props: {
      type: 'object',
      description: `Additional HTML/React props. Common examples:
- input: type, placeholder, value, disabled, required, min, max
- a: href, target, rel
- img: src, alt, loading
- button: type, disabled
- form: action, method
- General: id, role, aria-label, data-*`,
      additionalProperties: true,
    },
    handlers: {
      type: 'object',
      description: `Event handler references. Use the handler NAME (string), not the function.
The handler must be registered in the application.`,
      properties: {
        onClick: {
          type: 'string',
          description: 'Handler name for click events',
        },
        onChange: {
          type: 'string',
          description: 'Handler name for change events (inputs, selects)',
        },
        onSubmit: {
          type: 'string',
          description: 'Handler name for form submission',
        },
        onFocus: {
          type: 'string',
          description: 'Handler name for focus events',
        },
        onBlur: {
          type: 'string',
          description: 'Handler name for blur events',
        },
        onKeyDown: {
          type: 'string',
          description: 'Handler name for keydown events',
        },
        onMouseEnter: {
          type: 'string',
          description: 'Handler name for mouse enter events',
        },
        onMouseLeave: {
          type: 'string',
          description: 'Handler name for mouse leave events',
        },
      },
      additionalProperties: {
        type: 'string',
      },
    },
    key: {
      type: 'string',
      description: 'Unique key for list rendering (required when in arrays)',
    },
    children: {
      description: 'Child content: text string, single element, or array of elements/text',
      oneOf: [
        {
          type: 'string',
          description: 'Text content',
        },
        {
          type: 'number',
          description: 'Numeric content',
        },
        {
          $ref: '#/$defs/element',
        },
        {
          type: 'array',
          items: {
            oneOf: [
              { type: 'string' },
              { type: 'number' },
              { $ref: '#/$defs/element' },
            ],
          },
        },
      ],
    },
  },
  required: ['tag'],
};

/**
 * Complete Tool definition for UI generation
 */
export const generateUITool: ClaudeTool = {
  name: 'generate_ui',
  description: `Generate a React UI component structure with Tailwind CSS styling.

IMPORTANT GUIDELINES:
1. Use semantic HTML tags appropriately (header, nav, main, section, article, footer)
2. Apply Tailwind CSS utilities for ALL styling - no inline styles
3. Ensure accessibility: use proper ARIA attributes, alt text for images
4. Create responsive designs using Tailwind's responsive prefixes (sm:, md:, lg:)
5. Reference handler names as strings - they will be bound by the application
6. Use consistent spacing and sizing from Tailwind's scale

OUTPUT FORMAT:
Return a single root element with nested children. The structure will be
safely converted to React elements by the application.`,
  input_schema: {
    type: 'object',
    properties: {
      ui: {
        $ref: '#/$defs/element',
        description: 'The root UI element to generate',
      },
      metadata: {
        type: 'object',
        description: 'Metadata about the generated UI (REQUIRED)',
        properties: {
          suggestedName: {
            type: 'string',
            description: 'A concise, descriptive name for this component (e.g., "LoginForm", "PricingCard", "UserAvatar"). Use PascalCase, 2-4 words max.',
          },
          description: {
            type: 'string',
            description: 'Brief description of the generated UI',
          },
          accessibility: {
            type: 'array',
            items: { type: 'string' },
            description: 'Accessibility features included',
          },
          responsiveness: {
            type: 'array',
            items: { type: 'string' },
            description: 'Responsive breakpoints considered',
          },
          placeholders: {
            type: 'object',
            description: 'Map of text content to suggested placeholder variable names. For each significant text in the UI, provide a camelCase variable name. Example: { "Professional Plan": "planName", "$99/month": "price", "Get Started": "ctaText" }',
            additionalProperties: { type: 'string' },
          },
        },
        required: ['suggestedName'],
      },
    },
    required: ['ui'],
    $defs: {
      element: jsxElementSchema,
    },
  },
};

/**
 * Tool for generating multiple UI variants
 */
export const generateUIVariantsTool: ClaudeTool = {
  name: 'generate_ui_variants',
  description: `Generate multiple UI variants for A/B testing or different user segments.
Each variant should be a complete, self-contained UI that can be rendered independently.`,
  input_schema: {
    type: 'object',
    properties: {
      variants: {
        type: 'array',
        description: 'Array of UI variants',
        items: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Unique identifier for this variant',
            },
            name: {
              type: 'string',
              description: 'Human-readable name for this variant',
            },
            description: {
              type: 'string',
              description: 'Description of what makes this variant unique',
            },
            targetSegment: {
              type: 'string',
              description: 'User segment this variant is optimized for',
            },
            ui: {
              $ref: '#/$defs/element',
            },
          },
          required: ['id', 'name', 'ui'],
        },
        minItems: 1,
        maxItems: 5,
      },
    },
    required: ['variants'],
    $defs: {
      element: jsxElementSchema,
    },
  },
};

/**
 * Tool for modifying existing UI elements
 */
export const modifyUITool: ClaudeTool = {
  name: 'modify_ui',
  description: `Modify an existing UI element structure. Use this to make targeted changes
to specific parts of a UI without regenerating the entire structure.`,
  input_schema: {
    type: 'object',
    properties: {
      modifications: {
        type: 'array',
        description: 'List of modifications to apply',
        items: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'JSON path to the element to modify (e.g., "children[0].children[1]")',
            },
            action: {
              type: 'string',
              enum: ['replace', 'merge', 'remove', 'insertBefore', 'insertAfter'],
              description: 'Type of modification',
            },
            element: {
              $ref: '#/$defs/element',
              description: 'New element (for replace, insertBefore, insertAfter)',
            },
            props: {
              type: 'object',
              description: 'Props to merge (for merge action)',
              additionalProperties: true,
            },
          },
          required: ['path', 'action'],
        },
      },
    },
    required: ['modifications'],
    $defs: {
      element: jsxElementSchema,
    },
  },
};

/**
 * Tool for generating style tokens from natural language
 */
export const generateStyleTool: ClaudeTool = {
  name: 'generate_style',
  description: `Generate a set of Tailwind CSS style tokens from a natural language description.
Each token represents a reusable style that can be referenced in UI generation.

IMPORTANT GUIDELINES:
1. Generate comprehensive Tailwind CSS classes for each component
2. Consider light/dark mode variants when appropriate
3. Include hover, focus, and other interactive states
4. Ensure consistent spacing, colors, and typography
5. Follow the user's style description closely

TOKEN NAMING CONVENTIONS:
- Use camelCase: buttonPrimary, cardHeader, textMuted
- Be descriptive but concise
- Group related tokens by prefix: button*, card*, text*`,
  input_schema: {
    type: 'object',
    properties: {
      namespace: {
        type: 'object',
        description: 'The generated style namespace',
        properties: {
          id: {
            type: 'string',
            description: 'Unique identifier for this namespace (kebab-case)',
          },
          name: {
            type: 'string',
            description: 'Human-readable name for this style',
          },
          description: {
            type: 'string',
            description: 'Brief description of the overall style aesthetic',
          },
          tokens: {
            type: 'object',
            description: 'Map of token names to token definitions',
            additionalProperties: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  description: 'Token name (same as key)',
                },
                description: {
                  type: 'string',
                  description: 'What this token is used for',
                },
                classes: {
                  type: 'string',
                  description: 'Tailwind CSS classes (space-separated)',
                },
                variants: {
                  type: 'object',
                  description: 'State variants',
                  properties: {
                    hover: { type: 'string' },
                    focus: { type: 'string' },
                    active: { type: 'string' },
                    disabled: { type: 'string' },
                    dark: { type: 'string' },
                  },
                },
              },
              required: ['name', 'classes'],
            },
          },
        },
        required: ['id', 'name', 'tokens'],
      },
    },
    required: ['namespace'],
  },
};

/**
 * Tool for generating UI with style token references
 */
export const generateUIWithStylesTool: ClaudeTool = {
  name: 'generate_ui_with_styles',
  description: `Generate a React UI component that uses style token references.
Instead of writing full Tailwind classes, use $tokenName syntax to reference style tokens.

IMPORTANT: The style tokens available will be provided in the prompt.
Use $tokenName format (e.g., $card, $buttonPrimary, $heading) to reference tokens.

You can also combine tokens with additional classes:
- "$card hover:scale-105" - token + additional class
- "$buttonPrimary w-full" - token + sizing

This allows for consistent styling across generated UIs.`,
  input_schema: {
    type: 'object',
    properties: {
      ui: {
        $ref: '#/$defs/element',
        description: 'The root UI element with token references',
      },
    },
    required: ['ui'],
    $defs: {
      element: {
        type: 'object',
        properties: {
          tag: {
            type: 'string',
            description: 'HTML tag name',
          },
          className: {
            type: 'string',
            description: 'Style token references ($tokenName) and/or Tailwind classes',
          },
          props: {
            type: 'object',
            additionalProperties: true,
          },
          handlers: {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
          key: { type: 'string' },
          children: {
            oneOf: [
              { type: 'string' },
              { type: 'number' },
              { $ref: '#/$defs/element' },
              {
                type: 'array',
                items: {
                  oneOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { $ref: '#/$defs/element' },
                  ],
                },
              },
            ],
          },
        },
        required: ['tag'],
      },
    },
  },
};

/**
 * Get all available tools
 */
export function getTools(): ClaudeTool[] {
  return [generateUITool, generateUIVariantsTool, modifyUITool, generateStyleTool, generateUIWithStylesTool];
}

/**
 * Get a specific tool by name
 */
export function getTool(name: string): ClaudeTool | undefined {
  const tools = getTools();
  return tools.find(tool => tool.name === name);
}

/**
 * Create a custom tool with additional schema constraints
 */
export function createCustomTool(
  name: string,
  description: string,
  additionalProperties?: Record<string, unknown>
): ClaudeTool {
  return {
    name,
    description,
    input_schema: {
      type: 'object',
      properties: {
        ui: {
          $ref: '#/$defs/element',
          description: 'The root UI element to generate',
        },
        ...additionalProperties,
      },
      required: ['ui'],
      $defs: {
        element: jsxElementSchema,
      },
    },
  };
}
