# @m0rphic/jsx-render Architecture

## Overview

This document describes the architecture of the jsx-render SDK, which enables dynamic UI generation using Claude AI with Tailwind CSS styling.

## Core Concepts

### 1. Structured JSX vs Raw JSX

Instead of generating raw JSX strings (security risk), we use a structured JSON format:

```
Raw JSX (Dangerous):
"<div onClick={maliciousCode}>...</div>"

Structured JSX (Safe):
{
  "tag": "div",
  "handlers": { "onClick": "handleClick" },
  "children": "..."
}
```

This approach provides:
- **Security**: No code execution, only data
- **Validation**: Schema-based validation before rendering
- **Type Safety**: Full TypeScript support
- **Control**: Whitelist-based rendering

### 2. Architecture Layers

```
┌─────────────────────────────────────────────────────────────────┐
│                        Application Layer                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ GeneratedUI │  │ JSXRenderer │  │   Tracked   │              │
│  │  Component  │  │  Component  │  │  Component  │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
└─────────┼────────────────┼────────────────┼─────────────────────┘
          │                │                │
┌─────────┼────────────────┼────────────────┼─────────────────────┐
│         │           React Hooks Layer     │                      │
│  ┌──────┴──────┐  ┌──────┴──────┐  ┌──────┴──────┐              │
│  │useGenerated │  │ useRenderJSX│  │ useBehavior │              │
│  │     UI      │  │             │  │  Tracking   │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
└─────────┼────────────────┼────────────────┼─────────────────────┘
          │                │                │
┌─────────┼────────────────┼────────────────┼─────────────────────┐
│         │            Core Layer           │                      │
│  ┌──────┴──────┐  ┌──────┴──────┐  ┌──────┴──────┐              │
│  │  Generator  │  │  Renderer   │  │   Types     │              │
│  │  (Claude)   │  │  (React)    │  │  (Schema)   │              │
│  └──────┬──────┘  └─────────────┘  └─────────────┘              │
└─────────┼───────────────────────────────────────────────────────┘
          │
┌─────────┼───────────────────────────────────────────────────────┐
│         │            External Services                           │
│  ┌──────┴──────┐                                                 │
│  │  Claude AI  │                                                 │
│  │  (Anthropic)│                                                 │
│  └─────────────┘                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Component Details

### Generator (`core/generator.ts`)

Handles communication with Claude AI:

1. **System Prompt Building**: Constructs context from user behavior and design system
2. **Tool Use**: Uses Claude's tool_choice to force structured output
3. **Response Parsing**: Extracts JSX element from tool use response

```typescript
const response = await client.messages.create({
  model: 'claude-sonnet-4-20250514',
  tools: [generateUITool],
  tool_choice: { type: 'tool', name: 'generate_ui' },
  // ...
});
```

### Renderer (`core/renderer.ts`)

Safely converts structured JSX to React elements:

1. **Tag Validation**: Checks against whitelist of allowed tags
2. **Prop Filtering**: Removes dangerous props
3. **Class Sanitization**: Validates Tailwind classes
4. **Handler Binding**: Maps handler names to actual functions

```typescript
function render(element: JSXElement): React.ReactNode {
  // Validate tag
  if (!allowedTags.has(element.tag)) return null;

  // Filter props
  const safeProps = filterProps(element.props);

  // Bind handlers
  const boundHandlers = bindHandlers(element.handlers, options.handlers);

  // Create React element
  return React.createElement(tag, { ...safeProps, ...boundHandlers }, children);
}
```

### Schema (`core/schema.ts`)

Defines the Claude Tool schema for UI generation:

- Recursive element structure
- Tailwind class documentation
- Handler reference pattern
- Validation constraints

### Behavior Tracking (`hooks/useBehaviorTracking.ts`)

Tracks user behavior for personalization:

1. **Automatic Detection**: Device, color scheme, motion preference
2. **Action Tracking**: Clicks, page views, feature usage
3. **Persistence**: LocalStorage with TTL
4. **Export**: Profile ready for Claude context

## Data Flow

### Generation Flow

```
User Request
     │
     ▼
┌─────────────────┐
│ Build Context   │◀── User Behavior Profile
│ (System Prompt) │◀── Design System Config
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Claude API Call │
│ (Tool Use)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Parse Response  │
│ (JSXElement)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Validate        │
│ Element         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Cache Result    │
│ (Optional)      │
└────────┬────────┘
         │
         ▼
    JSXElement
```

### Rendering Flow

```
   JSXElement
        │
        ▼
┌─────────────────┐
│ Validate Tags   │
│ (Whitelist)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Sanitize Classes│
│ (Tailwind)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Filter Props    │
│ (Security)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Bind Handlers   │
│ (Reference Map) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Create React    │
│ Elements        │
└────────┬────────┘
         │
         ▼
  React.ReactNode
```

## Security Model

### Threat Mitigation

| Threat | Mitigation |
|--------|------------|
| XSS via innerHTML | Blocked props list |
| Malicious tags | Tag whitelist |
| Script injection | No code execution, reference-based handlers |
| CSS injection | Class validation pattern |
| Prototype pollution | Prop name filtering |

### Handler Reference Pattern

Handlers are never transmitted as code:

```typescript
// Client defines handlers
const handlers = {
  handleClick: () => console.log('clicked'),
};

// AI generates references
{
  "handlers": { "onClick": "handleClick" }
}

// Renderer binds references to functions
props.onClick = handlers["handleClick"];
```

## Performance Considerations

### Caching

- Generated UI is cached by `cacheKey`
- TTL-based invalidation (default 5 minutes)
- In-memory cache with localStorage persistence option

### Token Optimization

- System prompt includes only relevant behavior data
- Design system uses shorthand references
- Response limited to necessary structure

### React Optimization

- Memoized render options
- Stable handler references
- Lazy validation

## Extension Points

### Custom Components

```typescript
<AdaptiveUIProvider
  components={{
    CustomCard: MyCardComponent,
    DataChart: ChartComponent,
  }}
>
```

### Custom Validators

```typescript
renderJSX(element, {
  classValidator: (cls) => myTailwindClasses.has(cls),
  additionalTags: ['custom-element'],
});
```

### Custom Tools

```typescript
const customTool = createCustomTool(
  'generate_form',
  'Generate a form with specific fields',
  { fields: { type: 'array', items: { type: 'string' } } }
);
```

## Future Considerations

1. **Streaming**: Progressive UI rendering as Claude generates
2. **Partial Updates**: Modify specific parts without regeneration
3. **Analytics Integration**: PostHog/Amplitude for behavior tracking
4. **Server Components**: RSC support for Next.js App Router
5. **Edge Runtime**: Cloudflare Workers compatibility
