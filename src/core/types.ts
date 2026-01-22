/**
 * @m0rphic/jsx-render - Type Definitions
 *
 * Core types for the structured JSX generation system
 */

// ============================================================================
// JSX Element Types
// ============================================================================

/**
 * Represents a structured JSX element that can be safely rendered
 */
export interface JSXElement {
  /** HTML tag name or custom component identifier */
  tag: string;

  /** Tailwind CSS class names */
  className?: string;

  /** Standard HTML/React props */
  props?: Record<string, unknown>;

  /** Event handler references (not actual functions) */
  handlers?: EventHandlers;

  /** Child elements or text content */
  children?: JSXChildren;

  /** Unique key for list rendering */
  key?: string | number;
}

/**
 * Possible children types for a JSX element
 */
export type JSXChildren =
  | string
  | number
  | boolean
  | null
  | undefined
  | JSXElement
  | JSXChildren[];

/**
 * Event handler references - maps event names to handler identifiers
 */
export interface EventHandlers {
  onClick?: string;
  onChange?: string;
  onSubmit?: string;
  onFocus?: string;
  onBlur?: string;
  onKeyDown?: string;
  onKeyUp?: string;
  onMouseEnter?: string;
  onMouseLeave?: string;
  onDragStart?: string;
  onDragEnd?: string;
  onDrop?: string;
  [key: string]: string | undefined;
}

// ============================================================================
// Renderer Types
// ============================================================================

/**
 * Handler function type
 */
export type HandlerFunction = (...args: unknown[]) => void | Promise<void>;

/**
 * Map of handler names to actual functions
 */
export type HandlerMap = Record<string, HandlerFunction>;

/**
 * Custom React component type
 */
export type CustomComponent = React.ComponentType<Record<string, unknown>>;

/**
 * Map of component names to React components
 */
export type ComponentMap = Record<string, CustomComponent>;

/**
 * Options for the JSX renderer
 */
export interface RenderOptions {
  /** Available event handlers */
  handlers?: HandlerMap;

  /** Custom components that can be used in generated UI */
  components?: ComponentMap;

  /** Whether to validate Tailwind classes (default: true) */
  validateClasses?: boolean;

  /** Additional allowed HTML tags beyond the default whitelist */
  additionalTags?: string[];

  /** Custom class name validator */
  classValidator?: (className: string) => boolean;

  /** Error handler for rendering failures */
  onError?: (error: Error, element: JSXElement) => React.ReactNode;

  /**
   * Resolver for ComponentRef tags - allows referencing other components by ID.
   * When a JSXElement has tag="ComponentRef" and props.componentId,
   * this function is called to resolve the referenced component's JSXElement.
   *
   * @example
   * ```typescript
   * renderJSX(element, {
   *   resolveComponentRef: (componentId) => {
   *     return componentCache.get(componentId)?.jsxElement || null;
   *   }
   * });
   * ```
   */
  resolveComponentRef?: (componentId: string) => JSXElement | null;
}

// ============================================================================
// Validation Types
// ============================================================================

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

/**
 * Validation error
 */
export interface ValidationError {
  path: string;
  message: string;
  code: string;
}

/**
 * Validation warning
 */
export interface ValidationWarning {
  path: string;
  message: string;
  suggestion?: string;
}

// ============================================================================
// Style Token Types
// ============================================================================

/**
 * A single style token with its Tailwind classes
 */
export interface StyleToken {
  /** Token name (e.g., "card", "buttonPrimary") */
  name: string;

  /** Human-readable description */
  description?: string;

  /** Tailwind CSS classes */
  classes: string;

  /** Optional variants for different states */
  variants?: {
    hover?: string;
    focus?: string;
    active?: string;
    disabled?: string;
    dark?: string;
  };
}

/**
 * A collection of style tokens in a namespace
 */
export interface StyleTokenNamespace {
  /** Namespace identifier */
  id: string;

  /** Human-readable name */
  name: string;

  /** Description of the style theme */
  description?: string;

  /** The original prompt used to generate this style */
  sourcePrompt?: string;

  /** Style tokens in this namespace */
  tokens: Record<string, StyleToken>;

  /** Generation metadata */
  metadata?: {
    generatedAt: Date | string;
    model?: string;
  };
}

/**
 * Options for style generation
 */
export interface StyleGenerateOptions {
  /** Base color scheme */
  colorScheme?: 'light' | 'dark' | 'both';

  /** Target components to generate styles for */
  components?: string[];

  /** Design system constraints */
  constraints?: {
    /** Allowed color palette */
    colors?: string[];
    /** Border radius scale */
    borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
    /** Shadow intensity */
    shadows?: 'none' | 'subtle' | 'medium' | 'strong';
  };
}

/**
 * Result from style generation
 */
export interface StyleGenerateResult {
  /** Generated style namespace */
  namespace: StyleTokenNamespace;

  /** Usage statistics */
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

/**
 * Render options extended with style tokens
 */
export interface RenderOptionsWithTokens extends RenderOptions {
  /** Style token namespaces to resolve $token references */
  styleTokens?: Record<string, StyleTokenNamespace>;

  /** Default namespace to use when no prefix specified */
  defaultNamespace?: string;

  /**
   * Auto-load Tailwind CDN for dynamic classes (default: true)
   * Set to false if you're using your own Tailwind build with safelist
   */
  enableTailwindRuntime?: boolean;
}
