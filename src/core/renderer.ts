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
