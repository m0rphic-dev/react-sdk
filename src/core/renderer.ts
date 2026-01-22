/**
 * @m0rphic/jsx-render - JSX Renderer
 *
 * Safely converts structured JSX descriptions to React elements
 */

import React from 'react';
import type {
  JSXElement,
  JSXChildren,
  RenderOptions,
  RenderOptionsWithTokens,
  HandlerMap,
  ComponentMap,
  ValidationResult,
  ValidationError,
  ValidationWarning,
  StyleTokenNamespace,
} from './types';
import { resolveTokens } from './styleGenerator';
import { ensureTailwind } from './tailwindRuntime';

// ============================================================================
// Security Configuration
// ============================================================================

/**
 * Default allowed HTML tags (safe subset)
 */
const DEFAULT_ALLOWED_TAGS = new Set([
  // Layout
  'div', 'span', 'section', 'article', 'aside', 'header', 'footer', 'main', 'nav',
  // Typography
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'strong', 'em', 'small', 'mark',
  'del', 'ins', 'sub', 'sup', 'code', 'pre', 'blockquote', 'cite',
  // Lists
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  // Tables
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  // Forms
  'form', 'fieldset', 'legend', 'label', 'input', 'textarea', 'select', 'option',
  'optgroup', 'button', 'datalist', 'output', 'progress', 'meter',
  // Media
  'img', 'picture', 'source', 'figure', 'figcaption', 'video', 'audio',
  // Interactive
  'a', 'details', 'summary', 'dialog',
  // SVG (basic)
  'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse',
  'g', 'defs', 'use', 'symbol', 'text', 'tspan',
  // Other
  'br', 'hr', 'wbr', 'time', 'address', 'abbr',
]);

/**
 * Props that are never allowed (security blacklist)
 */
const BLOCKED_PROPS = new Set([
  'dangerouslySetInnerHTML',
  'innerHTML',
  'outerHTML',
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * HTML inline event handlers (NOT the same as our handlers system)
 * These are dangerous because they execute string code directly.
 * Our handlers system uses string REFERENCES mapped to pre-registered functions.
 *
 * Example of dangerous inline handler (blocked):
 *   <img onload="alert(1)">
 *
 * Example of our safe handler system (allowed):
 *   handlers: { onClick: "handleClick" } → mapped to registered function
 */
const INLINE_EVENT_HANDLERS = new Set([
  // Mouse events
  'onclick', 'ondblclick', 'onmousedown', 'onmouseup', 'onmouseover',
  'onmouseout', 'onmousemove', 'onmouseenter', 'onmouseleave', 'oncontextmenu',
  // Keyboard events
  'onkeydown', 'onkeyup', 'onkeypress',
  // Focus events
  'onfocus', 'onblur', 'onfocusin', 'onfocusout',
  // Form events
  'onchange', 'oninput', 'onsubmit', 'onreset', 'oninvalid',
  // Clipboard events
  'oncopy', 'oncut', 'onpaste',
  // Load/Error events (commonly used in XSS)
  'onload', 'onerror', 'onabort',
  // Media events
  'onplay', 'onpause', 'onended', 'onvolumechange', 'onseeking', 'onseeked',
  'ontimeupdate', 'onloadstart', 'onprogress', 'oncanplay', 'oncanplaythrough',
  // Animation/Transition
  'onanimationstart', 'onanimationend', 'onanimationiteration',
  'ontransitionend', 'ontransitionstart',
  // Drag events
  'ondrag', 'ondragstart', 'ondragend', 'ondragenter', 'ondragleave', 'ondragover', 'ondrop',
  // Touch events
  'ontouchstart', 'ontouchend', 'ontouchmove', 'ontouchcancel',
  // Pointer events
  'onpointerdown', 'onpointerup', 'onpointermove', 'onpointerenter', 'onpointerleave',
  // Scroll/Resize
  'onscroll', 'onresize',
  // Other
  'onwheel', 'onselect', 'ontoggle', 'onbeforeunload', 'onunload',
]);

/**
 * Props that may contain URLs and need sanitization
 */
const URL_PROPS = new Set([
  'href', 'src', 'action', 'formaction', 'data', 'poster', 'codebase',
  'cite', 'background', 'longdesc', 'usemap', 'formaction', 'icon',
  'manifest', 'srcdoc',
]);

/**
 * Dangerous URL protocols that can execute code
 */
const DANGEROUS_URL_PROTOCOLS = /^(javascript|vbscript|data):/i;

/**
 * Allowed URL protocols (whitelist approach for stricter security)
 */
const SAFE_URL_PROTOCOLS = /^(https?|mailto|tel|sms|#|\/)/i;

/**
 * Checks if a URL is safe (doesn't contain dangerous protocols)
 */
function isSafeUrl(url: unknown): boolean {
  if (typeof url !== 'string') return true; // Non-string values are handled by React

  const trimmed = url.trim().toLowerCase();

  // Block dangerous protocols
  if (DANGEROUS_URL_PROTOCOLS.test(trimmed)) {
    return false;
  }

  // Allow relative URLs, anchors, and safe protocols
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('.')) {
    return true;
  }

  // Allow safe protocols
  if (SAFE_URL_PROTOCOLS.test(trimmed)) {
    return true;
  }

  // Block unknown protocols (e.g., custom-scheme:)
  if (trimmed.includes(':') && !trimmed.startsWith('http')) {
    return false;
  }

  return true;
}

/**
 * SVG elements that can be exploited for XSS
 */
const SVG_DANGEROUS_TAGS = new Set([
  'foreignobject', // Can embed arbitrary HTML
  'script',        // Script execution (shouldn't be in allowed tags anyway)
]);

/**
 * SVG attributes that can contain URLs or code
 */
const SVG_URL_ATTRIBUTES = new Set([
  'href', 'xlink:href', 'src', 'from', 'to', 'values',
]);

/**
 * Props that require special handling
 */
const SPECIAL_PROPS: Record<string, string> = {
  'class': 'className',
  'for': 'htmlFor',
  'tabindex': 'tabIndex',
  'readonly': 'readOnly',
  'maxlength': 'maxLength',
  'minlength': 'minLength',
  'autocomplete': 'autoComplete',
  'autofocus': 'autoFocus',
  'contenteditable': 'contentEditable',
  'crossorigin': 'crossOrigin',
  'colspan': 'colSpan',
  'rowspan': 'rowSpan',
  'srcset': 'srcSet',
  'usemap': 'useMap',
  'frameborder': 'frameBorder',
  'allowfullscreen': 'allowFullScreen',
};

/**
 * Tailwind class validation pattern
 * Matches valid Tailwind utility classes including:
 * - Standard classes: bg-blue-500, text-xl, p-4
 * - Responsive prefixes: sm:, md:, lg:, xl:, 2xl:
 * - State prefixes: hover:, focus:, active:, dark:
 * - Arbitrary values: w-[200px], bg-[#ff0000]
 * - Negative values: -mt-4, -translate-x-1/2
 */
const TAILWIND_CLASS_PATTERN = /^-?[a-z0-9]+(?:[-:/\[\]\.#%,()_]+[a-z0-9]*)*$/i;

// ============================================================================
// Validation
// ============================================================================

/**
 * Validates a class name string
 */
function isValidClassName(className: string, customValidator?: (cls: string) => boolean): boolean {
  if (customValidator) {
    return customValidator(className);
  }
  return TAILWIND_CLASS_PATTERN.test(className);
}

/**
 * Sanitizes and validates class names
 */
function sanitizeClassName(
  className: string | undefined,
  validateClasses: boolean,
  customValidator?: (cls: string) => boolean
): string {
  if (!className) return '';

  const classes = className.split(/\s+/).filter(Boolean);

  if (!validateClasses) {
    return classes.join(' ');
  }

  const validClasses = classes.filter(cls => isValidClassName(cls, customValidator));

  if (validClasses.length !== classes.length) {
    const invalid = classes.filter(cls => !isValidClassName(cls, customValidator));
    console.warn(`[jsx-render] Filtered invalid classes: ${invalid.join(', ')}`);
  }

  return validClasses.join(' ');
}

/**
 * Converts a CSS style string to a React style object
 * e.g., "margin: 10px; padding: 5px" → { margin: '10px', padding: '5px' }
 */
function parseStyleString(styleString: string): React.CSSProperties {
  const style: Record<string, string> = {};

  // Split by semicolons, handling edge cases
  const declarations = styleString.split(';').filter(Boolean);

  for (const declaration of declarations) {
    const colonIndex = declaration.indexOf(':');
    if (colonIndex === -1) continue;

    const property = declaration.slice(0, colonIndex).trim();
    const value = declaration.slice(colonIndex + 1).trim();

    if (!property || !value) continue;

    // Convert kebab-case to camelCase (e.g., "margin-top" → "marginTop")
    const camelProperty = property.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    style[camelProperty] = value;
  }

  return style as React.CSSProperties;
}

/**
 * Normalizes style prop - converts string to object if needed
 */
function normalizeStyleProp(style: unknown): React.CSSProperties | undefined {
  if (!style) return undefined;

  if (typeof style === 'string') {
    return parseStyleString(style);
  }

  if (typeof style === 'object' && style !== null) {
    return style as React.CSSProperties;
  }

  return undefined;
}

/**
 * Resolves token references and sanitizes class names
 */
function resolveAndSanitizeClassName(
  className: string | undefined,
  validateClasses: boolean,
  styleTokens?: Record<string, StyleTokenNamespace>,
  defaultNamespace?: string,
  customValidator?: (cls: string) => boolean
): string {
  if (!className) return '';

  // First, resolve any token references ($tokenName or $namespace.tokenName)
  let resolved = className;
  if (styleTokens && className.includes('$')) {
    resolved = resolveTokens(className, styleTokens, defaultNamespace);
  }

  // Then sanitize the resolved classes
  return sanitizeClassName(resolved, validateClasses, customValidator);
}

/**
 * Validates a JSX element structure
 */
export function validateElement(
  element: JSXElement,
  options: RenderOptions = {}
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  const allowedTags = new Set([
    ...DEFAULT_ALLOWED_TAGS,
    ...(options.additionalTags || []),
    ...Object.keys(options.components || {}),
  ]);

  function validate(el: JSXElement, path: string): void {
    // Validate tag
    if (!el.tag || typeof el.tag !== 'string') {
      errors.push({
        path,
        message: 'Element must have a valid tag name',
        code: 'INVALID_TAG',
      });
      return;
    }

    const lowerTag = el.tag.toLowerCase();

    // Check for dangerous SVG tags
    if (SVG_DANGEROUS_TAGS.has(lowerTag)) {
      errors.push({
        path: `${path}.tag`,
        message: `Tag "${el.tag}" is blocked for security reasons (potential XSS vector)`,
        code: 'DANGEROUS_TAG',
      });
    }

    if (!allowedTags.has(el.tag)) {
      errors.push({
        path: `${path}.tag`,
        message: `Tag "${el.tag}" is not allowed`,
        code: 'DISALLOWED_TAG',
      });
    }

    // Validate props
    if (el.props) {
      for (const [prop, value] of Object.entries(el.props)) {
        const lowerProp = prop.toLowerCase();

        // Check blocked props
        if (BLOCKED_PROPS.has(prop)) {
          errors.push({
            path: `${path}.props.${prop}`,
            message: `Prop "${prop}" is blocked for security reasons`,
            code: 'BLOCKED_PROP',
          });
        }

        // Check inline event handlers
        if (INLINE_EVENT_HANDLERS.has(lowerProp)) {
          errors.push({
            path: `${path}.props.${prop}`,
            message: `Inline event handler "${prop}" is blocked - use handlers system instead`,
            code: 'INLINE_EVENT_HANDLER',
          });
        }

        // Check dangerous URLs
        if (URL_PROPS.has(lowerProp) || SVG_URL_ATTRIBUTES.has(lowerProp)) {
          if (!isSafeUrl(value)) {
            errors.push({
              path: `${path}.props.${prop}`,
              message: `Dangerous URL protocol detected in "${prop}"`,
              code: 'DANGEROUS_URL',
            });
          }
        }
      }
    }

    // Validate handlers
    if (el.handlers && options.handlers) {
      for (const [event, handlerName] of Object.entries(el.handlers)) {
        if (handlerName && !options.handlers[handlerName]) {
          warnings.push({
            path: `${path}.handlers.${event}`,
            message: `Handler "${handlerName}" is not registered`,
            suggestion: `Register the handler in options.handlers`,
          });
        }
      }
    }

    // Validate children recursively
    if (el.children) {
      if (Array.isArray(el.children)) {
        el.children.forEach((child, index) => {
          if (typeof child === 'object' && child !== null && 'tag' in child) {
            validate(child as JSXElement, `${path}.children[${index}]`);
          }
        });
      } else if (typeof el.children === 'object' && el.children !== null && 'tag' in el.children) {
        validate(el.children as JSXElement, `${path}.children`);
      }
    }
  }

  validate(element, 'root');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============================================================================
// Renderer
// ============================================================================

/**
 * Renders a structured JSX element to a React element
 */
export function renderJSX(
  element: JSXElement | null | undefined,
  options: RenderOptionsWithTokens = {}
): React.ReactNode {
  // SDK defensive check: Handle undefined/null input gracefully
  if (!element) {
    console.warn('[jsx-render] renderJSX called with null/undefined element');
    return null;
  }

  // SDK defensive check: Validate element has required 'tag' property
  if (!element.tag || typeof element.tag !== 'string') {
    console.warn('[jsx-render] renderJSX called with invalid element (missing or invalid tag):', element);
    return null;
  }

  const {
    handlers = {},
    components = {},
    validateClasses = true,
    additionalTags = [],
    classValidator,
    onError,
    styleTokens,
    defaultNamespace,
    enableTailwindRuntime = true,
    resolveComponentRef,
  } = options;

  // Auto-load Tailwind CDN for dynamic classes (browser only)
  if (enableTailwindRuntime && typeof window !== 'undefined') {
    ensureTailwind();
  }

  // Build allowed tags set
  const allowedTags = new Set([
    ...DEFAULT_ALLOWED_TAGS,
    ...additionalTags,
    ...Object.keys(components),
  ]);

  function render(el: JSXElement, key?: string | number): React.ReactNode {
    try {
      // Determine the tag/component
      let Tag: string | React.ComponentType<Record<string, unknown>>;
      const lowerTag = el.tag.toLowerCase();

      // Block dangerous SVG elements that can execute code
      if (SVG_DANGEROUS_TAGS.has(lowerTag)) {
        console.warn(`[jsx-render] Blocked dangerous SVG tag "${el.tag}" for security reasons`);
        return null;
      }

      // Handle ComponentRef - resolve and render referenced component
      if (el.tag === 'ComponentRef') {
        const componentId = el.props?.componentId as string | undefined;
        if (!componentId) {
          console.warn('[jsx-render] ComponentRef missing componentId prop');
          return null;
        }
        if (!resolveComponentRef) {
          console.warn('[jsx-render] ComponentRef used but no resolveComponentRef provided');
          return null;
        }
        const resolvedElement = resolveComponentRef(componentId);
        if (!resolvedElement) {
          console.warn(`[jsx-render] ComponentRef could not resolve component: ${componentId}`);
          return null;
        }
        // Recursively render the resolved component
        return render(resolvedElement, key);
      }

      if (components[el.tag]) {
        Tag = components[el.tag];
      } else if (allowedTags.has(el.tag)) {
        Tag = el.tag;
      } else {
        console.warn(`[jsx-render] Unknown tag "${el.tag}", skipping element`);
        return null;
      }

      // Build props object
      const props: Record<string, unknown> = {};

      // Add key if provided
      if (key !== undefined) {
        props.key = key;
      }
      if (el.key !== undefined) {
        props.key = el.key;
      }

      // Add className (with token resolution if style tokens are provided)
      const resolvedClassName = resolveAndSanitizeClassName(
        el.className,
        validateClasses,
        styleTokens,
        defaultNamespace,
        classValidator
      );
      if (resolvedClassName) {
        props.className = resolvedClassName;
      }

      // Add other props (with security filtering)
      if (el.props) {
        for (const [propName, value] of Object.entries(el.props)) {
          const lowerPropName = propName.toLowerCase();

          // Skip blocked props
          if (BLOCKED_PROPS.has(propName)) {
            console.warn(`[jsx-render] Blocked prop "${propName}" for security reasons`);
            continue;
          }

          // Block inline event handlers (e.g., onload="alert(1)")
          // Note: This is different from our handlers system which uses string references
          if (INLINE_EVENT_HANDLERS.has(lowerPropName)) {
            console.warn(`[jsx-render] Blocked inline event handler "${propName}" - use handlers system instead`);
            continue;
          }

          // Sanitize URL props to prevent javascript:/data: XSS
          if (URL_PROPS.has(lowerPropName) || SVG_URL_ATTRIBUTES.has(lowerPropName)) {
            if (!isSafeUrl(value)) {
              console.warn(`[jsx-render] Blocked dangerous URL in "${propName}": ${String(value).slice(0, 50)}...`);
              continue;
            }
          }

          // Handle style prop - convert string to object if needed
          if (lowerPropName === 'style') {
            const normalizedStyle = normalizeStyleProp(value);
            if (normalizedStyle) {
              props.style = normalizedStyle;
            }
            continue;
          }

          // Handle prop name conversion
          const reactPropName = SPECIAL_PROPS[lowerPropName] || propName;
          props[reactPropName] = value;
        }
      }

      // Bind event handlers
      if (el.handlers) {
        for (const [eventName, handlerName] of Object.entries(el.handlers)) {
          if (handlerName && handlers[handlerName]) {
            props[eventName] = handlers[handlerName];
          }
        }
      }

      // Render children
      const children = renderChildren(el.children);

      return React.createElement(Tag, props, children);
    } catch (error) {
      console.error(`[jsx-render] Error rendering element:`, error);
      if (onError && error instanceof Error) {
        return onError(error, el);
      }
      return null;
    }
  }

  function renderChildren(children: JSXChildren): React.ReactNode {
    if (children === null || children === undefined) {
      return null;
    }

    if (typeof children === 'string' || typeof children === 'number') {
      return children;
    }

    if (typeof children === 'boolean') {
      return null;
    }

    if (Array.isArray(children)) {
      return children.map((child, index) => {
        if (child === null || child === undefined || typeof child === 'boolean') {
          return null;
        }
        if (typeof child === 'string' || typeof child === 'number') {
          return child;
        }
        if ('tag' in child) {
          return render(child, child.key ?? index);
        }
        return renderChildren(child);
      });
    }

    if ('tag' in children) {
      return render(children);
    }

    return null;
  }

  return render(element);
}

/**
 * Options for editable JSX rendering
 */
export interface EditableRenderOptions extends RenderOptionsWithTokens {
  /** Callback when text content is edited */
  onTextChange?: (path: (string | number)[], newText: string) => void;
  /** Callback when user requests to insert a placeholder */
  onPlaceholderRequest?: (path: (string | number)[], currentText: string, rect: DOMRect) => void;
}

/**
 * Renders a structured JSX element to a React element with editable text nodes
 * Text nodes are wrapped in contentEditable spans for WYSIWYG editing
 */
export function renderJSXEditable(
  element: JSXElement | null | undefined,
  options: EditableRenderOptions = {}
): React.ReactNode {
  // SDK defensive check: Handle undefined/null input gracefully
  if (!element) {
    console.warn('[jsx-render] renderJSXEditable called with null/undefined element');
    return null;
  }

  // SDK defensive check: Validate element has required 'tag' property
  if (!element.tag || typeof element.tag !== 'string') {
    console.warn('[jsx-render] renderJSXEditable called with invalid element (missing or invalid tag):', element);
    return null;
  }

  const {
    handlers = {},
    components = {},
    validateClasses = true,
    additionalTags = [],
    classValidator,
    onError,
    styleTokens,
    defaultNamespace,
    enableTailwindRuntime = true,
    onTextChange,
    onPlaceholderRequest,
    resolveComponentRef,
  } = options;

  // Auto-load Tailwind CDN for dynamic classes (browser only)
  if (enableTailwindRuntime && typeof window !== 'undefined') {
    ensureTailwind();
  }

  // Build allowed tags set
  const allowedTags = new Set([
    ...DEFAULT_ALLOWED_TAGS,
    ...additionalTags,
    ...Object.keys(components),
  ]);

  function renderEditableText(
    text: string,
    path: (string | number)[],
    key?: string | number
  ): React.ReactNode {
    const handleBlur = (e: React.FocusEvent<HTMLSpanElement>) => {
      const newText = e.currentTarget.textContent || '';
      if (newText !== text && onTextChange) {
        onTextChange(path, newText);
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>) => {
      // Prevent newlines in single-line text editing
      if (e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur();
      }
      // Allow Escape to cancel editing
      if (e.key === 'Escape') {
        e.currentTarget.textContent = text;
        e.currentTarget.blur();
      }
    };

    const handlePlaceholderClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (onPlaceholderRequest) {
        const rect = e.currentTarget.getBoundingClientRect();
        // Hide button immediately when clicked
        e.currentTarget.style.opacity = '0';
        onPlaceholderRequest(path, text, rect);
      }
    };

    // Wrapper to hold both text and placeholder button
    return React.createElement('span', {
      key,
      className: 'jsx-editable-wrapper',
      style: {
        position: 'relative',
        display: 'inline',
      },
    }, [
      // Editable text span with contrast background for white text visibility
      React.createElement('span', {
        key: 'text',
        contentEditable: true,
        suppressContentEditableWarning: true,
        onBlur: handleBlur,
        onKeyDown: handleKeyDown,
        'data-text-path': JSON.stringify(path),
        style: {
          outline: 'none',
          cursor: 'text',
          borderRadius: '2px',
          transition: 'all 0.15s ease',
          // Checkerboard pattern background to show white/light text
          backgroundImage: 'linear-gradient(45deg, #f0f0f0 25%, transparent 25%), linear-gradient(-45deg, #f0f0f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f0f0f0 75%), linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)',
          backgroundSize: '8px 8px',
          backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
          padding: '1px 2px',
          margin: '-1px -2px',
        },
        onFocus: (e: React.FocusEvent<HTMLSpanElement>) => {
          e.currentTarget.style.boxShadow = '0 0 0 2px rgba(59, 130, 246, 0.5)';
          e.currentTarget.style.background = 'rgba(59, 130, 246, 0.1)';
          // Show sibling placeholder button
          const btn = e.currentTarget.nextElementSibling as HTMLElement;
          if (btn) btn.style.opacity = '1';
        },
        onBlurCapture: (e: React.FocusEvent<HTMLSpanElement>) => {
          const target = e.currentTarget;
          target.style.boxShadow = 'none';
          // Restore checkerboard background
          target.style.backgroundImage = 'linear-gradient(45deg, #f0f0f0 25%, transparent 25%), linear-gradient(-45deg, #f0f0f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f0f0f0 75%), linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)';
          target.style.background = '';
          // Hide sibling placeholder button after a short delay (allow click)
          setTimeout(() => {
            // Check if element is still in DOM before accessing sibling
            if (target && target.isConnected) {
              const btn = target.nextElementSibling as HTMLElement;
              if (btn) btn.style.opacity = '0';
            }
          }, 200);
        },
      }, text),
      // Placeholder insertion button - blue background for better visibility
      onPlaceholderRequest && React.createElement('button', {
        key: 'placeholder-btn',
        type: 'button',
        onClick: handlePlaceholderClick,
        title: 'Insert placeholder',
        style: {
          position: 'absolute',
          left: '100%',
          top: '50%',
          transform: 'translateY(-50%)',
          marginLeft: '6px',
          width: '22px',
          height: '22px',
          borderRadius: '4px',
          border: 'none',
          background: '#3b82f6',
          color: '#ffffff',
          fontSize: '13px',
          fontWeight: 'bold',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: '0',
          transition: 'all 0.15s ease',
          zIndex: 10,
          boxShadow: '0 2px 4px rgba(59, 130, 246, 0.3)',
        },
        onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => {
          e.currentTarget.style.background = '#2563eb';
          e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)';
        },
        onMouseLeave: (e: React.MouseEvent<HTMLButtonElement>) => {
          e.currentTarget.style.background = '#3b82f6';
          e.currentTarget.style.transform = 'translateY(-50%) scale(1)';
        },
      }, '$'),
    ]);
  }

  function render(el: JSXElement, currentPath: (string | number)[], key?: string | number): React.ReactNode {
    try {
      // Determine the tag/component
      let Tag: string | React.ComponentType<Record<string, unknown>>;
      const lowerTag = el.tag.toLowerCase();

      // Block dangerous SVG elements that can execute code
      if (SVG_DANGEROUS_TAGS.has(lowerTag)) {
        console.warn(`[jsx-render] Blocked dangerous SVG tag "${el.tag}" for security reasons`);
        return null;
      }

      // Handle ComponentRef - resolve and render referenced component
      if (el.tag === 'ComponentRef') {
        const componentId = el.props?.componentId as string | undefined;
        if (!componentId) {
          console.warn('[jsx-render] ComponentRef missing componentId prop');
          return null;
        }
        if (!resolveComponentRef) {
          console.warn('[jsx-render] ComponentRef used but no resolveComponentRef provided');
          return null;
        }
        const resolvedElement = resolveComponentRef(componentId);
        if (!resolvedElement) {
          console.warn(`[jsx-render] ComponentRef could not resolve component: ${componentId}`);
          return null;
        }
        // Recursively render the resolved component with the same path
        return render(resolvedElement, currentPath, key);
      }

      if (components[el.tag]) {
        Tag = components[el.tag];
      } else if (allowedTags.has(el.tag)) {
        Tag = el.tag;
      } else {
        console.warn(`[jsx-render] Unknown tag "${el.tag}", skipping element`);
        return null;
      }

      // Build props object
      const props: Record<string, unknown> = {};

      // Add key if provided
      if (key !== undefined) {
        props.key = key;
      }
      if (el.key !== undefined) {
        props.key = el.key;
      }

      // Add className (with token resolution if style tokens are provided)
      const resolvedClassName = resolveAndSanitizeClassName(
        el.className,
        validateClasses,
        styleTokens,
        defaultNamespace,
        classValidator
      );
      if (resolvedClassName) {
        props.className = resolvedClassName;
      }

      // Add other props (with security filtering)
      if (el.props) {
        for (const [propName, value] of Object.entries(el.props)) {
          const lowerPropName = propName.toLowerCase();

          // Skip blocked props
          if (BLOCKED_PROPS.has(propName)) {
            console.warn(`[jsx-render] Blocked prop "${propName}" for security reasons`);
            continue;
          }

          // Block inline event handlers (e.g., onload="alert(1)")
          if (INLINE_EVENT_HANDLERS.has(lowerPropName)) {
            console.warn(`[jsx-render] Blocked inline event handler "${propName}" - use handlers system instead`);
            continue;
          }

          // Sanitize URL props to prevent javascript:/data: XSS
          if (URL_PROPS.has(lowerPropName) || SVG_URL_ATTRIBUTES.has(lowerPropName)) {
            if (!isSafeUrl(value)) {
              console.warn(`[jsx-render] Blocked dangerous URL in "${propName}": ${String(value).slice(0, 50)}...`);
              continue;
            }
          }

          // Handle style prop - convert string to object if needed
          if (lowerPropName === 'style') {
            const normalizedStyle = normalizeStyleProp(value);
            if (normalizedStyle) {
              props.style = normalizedStyle;
            }
            continue;
          }

          // Handle prop name conversion
          const reactPropName = SPECIAL_PROPS[lowerPropName] || propName;
          props[reactPropName] = value;
        }
      }

      // Bind event handlers
      if (el.handlers) {
        for (const [eventName, handlerName] of Object.entries(el.handlers)) {
          if (handlerName && handlers[handlerName]) {
            props[eventName] = handlers[handlerName];
          }
        }
      }

      // Render children with editable text
      const children = renderEditableChildren(el.children, currentPath);

      return React.createElement(Tag, props, children);
    } catch (error) {
      console.error(`[jsx-render] Error rendering element:`, error);
      if (onError && error instanceof Error) {
        return onError(error, el);
      }
      return null;
    }
  }

  function renderEditableChildren(
    children: JSXChildren,
    parentPath: (string | number)[]
  ): React.ReactNode {
    if (children === null || children === undefined) {
      return null;
    }

    if (typeof children === 'string') {
      return renderEditableText(children, [...parentPath, 'children']);
    }

    if (typeof children === 'number') {
      return renderEditableText(String(children), [...parentPath, 'children']);
    }

    if (typeof children === 'boolean') {
      return null;
    }

    if (Array.isArray(children)) {
      return children.map((child, index) => {
        if (child === null || child === undefined || typeof child === 'boolean') {
          return null;
        }
        if (typeof child === 'string') {
          return renderEditableText(child, [...parentPath, 'children', index], index);
        }
        if (typeof child === 'number') {
          return renderEditableText(String(child), [...parentPath, 'children', index], index);
        }
        if ('tag' in child) {
          return render(child, [...parentPath, 'children', index], child.key ?? index);
        }
        return renderEditableChildren(child, [...parentPath, 'children', index]);
      });
    }

    if ('tag' in children) {
      return render(children, [...parentPath, 'children']);
    }

    return null;
  }

  return render(element, []);
}

// ============================================================================
// Text Path Utilities (for WYSIWYG editing)
// ============================================================================

/**
 * Represents a text node with its path in the JSX tree
 */
export interface TextNodeInfo {
  /** Path to reach this text node (e.g., ['children', 0, 'children', 'Hello']) */
  path: (string | number)[];
  /** The actual text content */
  text: string;
}

/**
 * Finds all text nodes in a JSX element tree and returns their paths
 */
export function findTextNodes(element: JSXElement): TextNodeInfo[] {
  const textNodes: TextNodeInfo[] = [];

  function traverse(el: JSXElement, currentPath: (string | number)[]): void {
    if (el.children === null || el.children === undefined) {
      return;
    }

    if (typeof el.children === 'string') {
      textNodes.push({
        path: [...currentPath, 'children'],
        text: el.children,
      });
      return;
    }

    if (typeof el.children === 'number') {
      textNodes.push({
        path: [...currentPath, 'children'],
        text: String(el.children),
      });
      return;
    }

    if (typeof el.children === 'boolean') {
      return;
    }

    if (Array.isArray(el.children)) {
      el.children.forEach((child, index) => {
        if (typeof child === 'string') {
          textNodes.push({
            path: [...currentPath, 'children', index],
            text: child,
          });
        } else if (typeof child === 'number') {
          textNodes.push({
            path: [...currentPath, 'children', index],
            text: String(child),
          });
        } else if (isJSXElement(child)) {
          traverse(child, [...currentPath, 'children', index]);
        }
      });
      return;
    }

    if (isJSXElement(el.children)) {
      traverse(el.children, [...currentPath, 'children']);
    }
  }

  traverse(element, []);
  return textNodes;
}

/**
 * Updates text at a specific path in a JSX element tree
 * Returns a new tree with the updated text (immutable operation)
 */
export function updateTextAtPath(
  element: JSXElement,
  path: (string | number)[],
  newText: string
): JSXElement {
  if (path.length === 0) {
    return element;
  }

  // Clone the element to avoid mutation
  const cloned = cloneElement(element);

  // Navigate to the parent and update the text
  let current: unknown = cloned;
  const pathToParent = path.slice(0, -1);
  const lastKey = path[path.length - 1];

  for (const key of pathToParent) {
    if (current === null || current === undefined) {
      return element; // Path doesn't exist
    }
    if (typeof current === 'object') {
      current = (current as Record<string | number, unknown>)[key];
    }
  }

  if (current !== null && current !== undefined && typeof current === 'object') {
    (current as Record<string | number, unknown>)[lastKey] = newText;
  }

  return cloned;
}

/**
 * Adds or updates a handler on the parent element of a text node
 * @param element - The root JSXElement
 * @param textPath - The path to the text node (e.g., ['children', 0, 'children'])
 * @param handlerName - The handler event name (e.g., 'onClick', 'onSubmit')
 * @param handlerRef - The handler reference name (e.g., 'handlePurchase')
 * @returns A new JSXElement with the handler added to the parent
 */
export function addHandlerToParent(
  element: JSXElement,
  textPath: (string | number)[],
  handlerName: string,
  handlerRef: string
): JSXElement {
  // Find the parent element path (the element containing this text)
  // Text path is like ['children', 0, 'children', 1]
  // We need to find the nearest element (object with 'tag' property)

  const cloned = cloneElement(element);

  // Navigate up to find parent element
  // The path to parent element is everything before the last 'children' segment
  let parentPath: (string | number)[] = [];
  for (let i = textPath.length - 1; i >= 0; i--) {
    if (textPath[i] === 'children') {
      parentPath = textPath.slice(0, i);
      break;
    }
  }

  // Navigate to parent element
  let parent: unknown = cloned;
  for (const key of parentPath) {
    if (parent === null || parent === undefined) {
      return element;
    }
    if (typeof parent === 'object') {
      parent = (parent as Record<string | number, unknown>)[key];
    }
  }

  // Add handler to parent element
  if (parent && typeof parent === 'object' && 'tag' in parent) {
    const parentEl = parent as JSXElement;
    parentEl.handlers = {
      ...parentEl.handlers,
      [handlerName]: handlerRef,
    };
  }

  return cloned;
}

/**
 * Gets the handler from the parent element of a text node
 */
export function getHandlerFromParent(
  element: JSXElement,
  textPath: (string | number)[],
  handlerName: string
): string | undefined {
  // Find parent element path
  let parentPath: (string | number)[] = [];
  for (let i = textPath.length - 1; i >= 0; i--) {
    if (textPath[i] === 'children') {
      parentPath = textPath.slice(0, i);
      break;
    }
  }

  // Navigate to parent element
  let parent: unknown = element;
  for (const key of parentPath) {
    if (parent === null || parent === undefined) {
      return undefined;
    }
    if (typeof parent === 'object') {
      parent = (parent as Record<string | number, unknown>)[key];
    }
  }

  // Get handler from parent element
  if (parent && typeof parent === 'object' && 'tag' in parent) {
    const parentEl = parent as JSXElement;
    return parentEl.handlers?.[handlerName];
  }

  return undefined;
}

// ============================================================================
// Utilities
// ============================================================================

/**
 * Creates a JSX element helper
 */
export function createElement(
  tag: string,
  props?: Omit<JSXElement, 'tag' | 'children'>,
  children?: JSXChildren
): JSXElement {
  return {
    tag,
    ...props,
    children,
  };
}

/**
 * Merges class names
 */
export function mergeClassNames(...classNames: (string | undefined | null | false)[]): string {
  return classNames.filter(Boolean).join(' ');
}

/**
 * Type guard for JSXElement
 */
export function isJSXElement(value: unknown): value is JSXElement {
  return (
    typeof value === 'object' &&
    value !== null &&
    'tag' in value &&
    typeof (value as JSXElement).tag === 'string'
  );
}

/**
 * Deep clones a JSX element
 */
export function cloneElement(
  element: JSXElement,
  overrides?: Partial<JSXElement>
): JSXElement {
  const cloned: JSXElement = {
    tag: overrides?.tag ?? element.tag,
    className: overrides?.className ?? element.className,
    props: { ...element.props, ...overrides?.props },
    handlers: { ...element.handlers, ...overrides?.handlers },
    key: overrides?.key ?? element.key,
  };

  if (overrides?.children !== undefined) {
    cloned.children = overrides.children;
  } else if (element.children !== undefined) {
    cloned.children = cloneChildren(element.children);
  }

  return cloned;
}

function cloneChildren(children: JSXChildren): JSXChildren {
  if (children === null || children === undefined) {
    return children;
  }

  if (typeof children === 'string' || typeof children === 'number' || typeof children === 'boolean') {
    return children;
  }

  if (Array.isArray(children)) {
    return children.map(child => {
      if (isJSXElement(child)) {
        return cloneElement(child);
      }
      return cloneChildren(child);
    });
  }

  if (isJSXElement(children)) {
    return cloneElement(children);
  }

  return children;
}

/**
 * Traverses a JSX tree and applies a transformation
 */
export function traverseJSX(
  element: JSXElement,
  visitor: (el: JSXElement, path: string[]) => JSXElement | null
): JSXElement | null {
  function traverse(el: JSXElement, path: string[]): JSXElement | null {
    const result = visitor(el, path);
    if (result === null) return null;

    if (result.children) {
      if (Array.isArray(result.children)) {
        const newChildren: JSXChildren[] = [];
        result.children.forEach((child, index) => {
          if (isJSXElement(child)) {
            const traversed = traverse(child, [...path, `children[${index}]`]);
            if (traversed) newChildren.push(traversed);
          } else {
            newChildren.push(child);
          }
        });
        result.children = newChildren;
      } else if (isJSXElement(result.children)) {
        const traversed = traverse(result.children, [...path, 'children']);
        result.children = traversed || undefined;
      }
    }

    return result;
  }

  return traverse(cloneElement(element), []);
}
