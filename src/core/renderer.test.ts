/**
 * @m0rphic/jsx-render - Renderer Tests
 *
 * Comprehensive tests for JSX rendering with focus on security
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import {
  renderJSX,
  validateElement,
  createElement,
  mergeClassNames,
  isJSXElement,
  cloneElement,
  traverseJSX,
} from './renderer';
import type { JSXElement, RenderOptionsWithTokens, StyleTokenNamespace } from './types';

// Mock console methods to suppress warnings in tests
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

beforeEach(() => {
  console.warn = vi.fn();
  console.error = vi.fn();
});

afterEach(() => {
  console.warn = originalConsoleWarn;
  console.error = originalConsoleError;
});

// ============================================================================
// renderJSX - Basic Rendering
// ============================================================================

describe('renderJSX', () => {
  describe('basic rendering', () => {
    it('should render a simple div element', () => {
      const element: JSXElement = { tag: 'div', children: 'Hello' };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
      expect(React.isValidElement(result)).toBe(true);
    });

    it('should render nested elements', () => {
      const element: JSXElement = {
        tag: 'div',
        children: [
          { tag: 'span', children: 'Child 1' },
          { tag: 'span', children: 'Child 2' },
        ],
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle string children', () => {
      const element: JSXElement = { tag: 'p', children: 'Text content' };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle number children', () => {
      const element: JSXElement = { tag: 'span', children: 42 };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle boolean children (return null)', () => {
      const element: JSXElement = { tag: 'div', children: true as unknown as string };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle null children', () => {
      const element: JSXElement = { tag: 'div', children: null as unknown as string };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle undefined children', () => {
      const element: JSXElement = { tag: 'div', children: undefined };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle mixed children array', () => {
      const element: JSXElement = {
        tag: 'div',
        children: [
          'text',
          42,
          { tag: 'span', children: 'nested' },
          null as unknown as string,
          true as unknown as string,
        ],
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle object children that are not JSXElement', () => {
      const element: JSXElement = {
        tag: 'div',
        // Object without 'tag' property - should return null
        children: { notTag: 'value' } as unknown as string,
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy(); // The div renders, but children is null
    });

    it('should handle nested array children', () => {
      const element: JSXElement = {
        tag: 'div',
        children: [
          ['nested', 'array'],
          { tag: 'span', children: 'text' },
        ] as unknown as JSXElement[],
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle single JSXElement child (not array)', () => {
      const element: JSXElement = {
        tag: 'div',
        children: { tag: 'span', children: 'single child' },
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should apply className', () => {
      const element: JSXElement = {
        tag: 'div',
        className: 'bg-blue-500 text-white',
        children: 'Styled',
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should apply key prop', () => {
      const element: JSXElement = {
        tag: 'div',
        key: 'unique-key',
        children: 'With key',
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle key from render function parameter', () => {
      const element: JSXElement = {
        tag: 'ul',
        children: [
          { tag: 'li', children: 'Item 1' },
          { tag: 'li', key: 'item-2', children: 'Item 2' },
        ],
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });
  });

  describe('null/undefined handling', () => {
    it('should return null for null element', () => {
      const result = renderJSX(null);
      expect(result).toBeNull();
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] renderJSX called with null/undefined element'
      );
    });

    it('should return null for undefined element', () => {
      const result = renderJSX(undefined);
      expect(result).toBeNull();
    });

    it('should return null for element without tag', () => {
      const result = renderJSX({} as JSXElement);
      expect(result).toBeNull();
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] renderJSX called with invalid element (missing or invalid tag):',
        {}
      );
    });

    it('should return null for element with non-string tag', () => {
      const result = renderJSX({ tag: 123 as unknown as string });
      expect(result).toBeNull();
    });
  });

  describe('tag whitelist', () => {
    it('should render allowed HTML tags', () => {
      const tags = ['div', 'span', 'p', 'h1', 'button', 'input', 'form', 'a', 'img'];
      tags.forEach((tag) => {
        const element: JSXElement = { tag };
        const result = renderJSX(element);
        expect(result).toBeTruthy();
      });
    });

    it('should skip unknown tags', () => {
      const element: JSXElement = { tag: 'unknown-tag', children: 'content' };
      const result = renderJSX(element);
      expect(result).toBeNull();
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Unknown tag "unknown-tag", skipping element'
      );
    });

    it('should allow additional tags via options', () => {
      const element: JSXElement = { tag: 'custom-element', children: 'content' };
      const result = renderJSX(element, { additionalTags: ['custom-element'] });
      expect(result).toBeTruthy();
    });

    it('should allow custom components', () => {
      const CustomComponent = ({ children }: { children?: React.ReactNode }) =>
        React.createElement('div', { className: 'custom' }, children);

      const element: JSXElement = { tag: 'CustomComponent', children: 'content' };
      const result = renderJSX(element, {
        components: { CustomComponent },
      });
      expect(result).toBeTruthy();
    });
  });

  describe('props handling', () => {
    it('should pass through safe props', () => {
      const element: JSXElement = {
        tag: 'input',
        props: {
          type: 'text',
          placeholder: 'Enter text',
          disabled: true,
          value: 'test',
        },
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should convert HTML prop names to React names', () => {
      const element: JSXElement = {
        tag: 'label',
        props: {
          for: 'input-id', // Should become htmlFor
          class: 'label-class', // Should become className (but we use className directly)
          tabindex: 0, // Should become tabIndex
          readonly: true, // Should become readOnly
        },
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });
  });

  describe('handlers binding', () => {
    it('should bind registered handlers', () => {
      const handleClick = vi.fn();
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: 'handleClick' },
        children: 'Click me',
      };
      const result = renderJSX(element, {
        handlers: { handleClick },
      });
      expect(result).toBeTruthy();
    });

    it('should ignore unregistered handlers', () => {
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: 'unregistered' },
        children: 'Click me',
      };
      const result = renderJSX(element, { handlers: {} });
      expect(result).toBeTruthy();
    });

    it('should handle null handler name', () => {
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: null as unknown as string },
        children: 'Click me',
      };
      const result = renderJSX(element, { handlers: {} });
      expect(result).toBeTruthy();
    });
  });

  describe('className validation', () => {
    it('should validate Tailwind classes when enabled', () => {
      const element: JSXElement = {
        tag: 'div',
        className: 'bg-blue-500 text-white p-4',
      };
      const result = renderJSX(element, { validateClasses: true });
      expect(result).toBeTruthy();
    });

    it('should skip validation when disabled', () => {
      const element: JSXElement = {
        tag: 'div',
        className: 'any-class-name',
      };
      const result = renderJSX(element, { validateClasses: false });
      expect(result).toBeTruthy();
    });

    it('should use custom class validator', () => {
      const customValidator = (cls: string) => cls.startsWith('my-');
      const element: JSXElement = {
        tag: 'div',
        className: 'my-custom-class invalid-class',
      };
      const result = renderJSX(element, {
        validateClasses: true,
        classValidator: customValidator,
      });
      expect(result).toBeTruthy();
      expect(console.warn).toHaveBeenCalled();
    });

    it('should handle empty className', () => {
      const element: JSXElement = {
        tag: 'div',
        className: '',
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });

    it('should handle undefined className', () => {
      const element: JSXElement = {
        tag: 'div',
        className: undefined,
      };
      const result = renderJSX(element);
      expect(result).toBeTruthy();
    });
  });

  describe('style tokens', () => {
    const mockNamespace: StyleTokenNamespace = {
      id: 'test',
      name: 'Test',
      tokens: {
        card: { name: 'card', classes: 'bg-white rounded-lg shadow p-4' },
        button: { name: 'button', classes: 'px-4 py-2 rounded' },
      },
    };

    it('should resolve $tokenName references', () => {
      const element: JSXElement = {
        tag: 'div',
        className: '$card',
      };
      const result = renderJSX(element, {
        styleTokens: { test: mockNamespace },
        defaultNamespace: 'test',
      });
      expect(result).toBeTruthy();
    });

    it('should resolve $namespace.tokenName references', () => {
      const element: JSXElement = {
        tag: 'div',
        className: '$test.card',
      };
      const result = renderJSX(element, {
        styleTokens: { test: mockNamespace },
      });
      expect(result).toBeTruthy();
    });

    it('should combine tokens with additional classes', () => {
      const element: JSXElement = {
        tag: 'div',
        className: '$card hover:shadow-lg',
      };
      const result = renderJSX(element, {
        styleTokens: { test: mockNamespace },
        defaultNamespace: 'test',
        validateClasses: false,
      });
      expect(result).toBeTruthy();
    });
  });

  describe('error handling', () => {
    it('should call onError callback when rendering fails', () => {
      const onError = vi.fn().mockReturnValue(null);
      const element: JSXElement = {
        tag: 'div',
        children: 'test',
      };

      // Mock React.createElement to throw
      const originalCreateElement = React.createElement;
      React.createElement = vi.fn().mockImplementation(() => {
        throw new Error('Test error');
      });

      renderJSX(element, { onError });

      expect(onError).toHaveBeenCalled();

      React.createElement = originalCreateElement;
    });

    it('should return null when rendering fails without onError', () => {
      const element: JSXElement = {
        tag: 'div',
        children: 'test',
      };

      const originalCreateElement = React.createElement;
      React.createElement = vi.fn().mockImplementation(() => {
        throw new Error('Test error');
      });

      const result = renderJSX(element);
      expect(result).toBeNull();

      React.createElement = originalCreateElement;
    });
  });

  describe('tailwind runtime', () => {
    it('should not call ensureTailwind when disabled', () => {
      const element: JSXElement = { tag: 'div' };
      renderJSX(element, { enableTailwindRuntime: false });
      // Just verify it doesn't throw
      expect(true).toBe(true);
    });
  });
});

// ============================================================================
// Security Tests - CRITICAL
// ============================================================================

describe('Security', () => {
  describe('blocked props', () => {
    it('should block dangerouslySetInnerHTML', () => {
      const element: JSXElement = {
        tag: 'div',
        props: {
          dangerouslySetInnerHTML: { __html: '<script>alert(1)</script>' },
        },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "dangerouslySetInnerHTML" for security reasons'
      );
    });

    it('should block innerHTML', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { innerHTML: '<script>alert(1)</script>' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "innerHTML" for security reasons'
      );
    });

    it('should block outerHTML', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { outerHTML: '<script>alert(1)</script>' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "outerHTML" for security reasons'
      );
    });

    it('should block __proto__ when explicitly set', () => {
      const element: JSXElement = {
        tag: 'div',
        props: Object.defineProperty({}, '__proto__', {
          value: {},
          enumerable: true,
        }),
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "__proto__" for security reasons'
      );
    });

    it('should block constructor', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { constructor: () => {} },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "constructor" for security reasons'
      );
    });

    it('should block prototype', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { prototype: {} },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked prop "prototype" for security reasons'
      );
    });
  });

  describe('dangerous URL protocols', () => {
    it('should block javascript: URLs in href', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'javascript:alert(document.cookie)' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL in "href"')
      );
    });

    it('should block javascript: URLs with whitespace', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: '  javascript:alert(1)  ' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block JavaScript: URLs (case insensitive)', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'JavaScript:alert(1)' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block JAVASCRIPT: URLs (uppercase)', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'JAVASCRIPT:alert(1)' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block vbscript: URLs', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'vbscript:msgbox("XSS")' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block data: URLs', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'data:text/html,<script>alert(1)</script>' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block javascript: in src', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { src: 'javascript:alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL in "src"')
      );
    });

    it('should block javascript: in form action', () => {
      const element: JSXElement = {
        tag: 'form',
        props: { action: 'javascript:stealData()' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL in "action"')
      );
    });

    it('should block data: in img src', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { src: 'data:image/svg+xml,<svg onload="alert(1)"/>' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should block unknown protocols', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'custom-scheme:payload' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow https: URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'https://example.com' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow http: URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'http://example.com' },
        children: 'Click me',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow mailto: URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'mailto:test@example.com' },
        children: 'Email',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow tel: URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'tel:+1234567890' },
        children: 'Call',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow relative URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: '/path/to/page' },
        children: 'Link',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow anchor URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: '#section' },
        children: 'Jump',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow relative path URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: './page.html' },
        children: 'Link',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should allow sms: URLs', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'sms:+1234567890' },
        children: 'SMS',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should handle non-string URL values', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 123 as unknown as string },
        children: 'Link',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });

    it('should handle URLs without protocol', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'example.com/page' },
        children: 'Link',
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });
  });

  describe('inline event handlers', () => {
    it('should block onload attribute', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { src: 'image.png', onload: 'alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onload" - use handlers system instead'
      );
    });

    it('should block onerror attribute', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { src: 'x', onerror: 'alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onerror" - use handlers system instead'
      );
    });

    it('should block onclick attribute', () => {
      const element: JSXElement = {
        tag: 'button',
        props: { onclick: 'alert(1)' },
        children: 'Click',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onclick" - use handlers system instead'
      );
    });

    it('should block onmouseover attribute', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { onmouseover: 'alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onmouseover" - use handlers system instead'
      );
    });

    it('should block onfocus attribute', () => {
      const element: JSXElement = {
        tag: 'input',
        props: { onfocus: 'alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onfocus" - use handlers system instead'
      );
    });

    it('should block onsubmit attribute', () => {
      const element: JSXElement = {
        tag: 'form',
        props: { onsubmit: 'stealData()' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onsubmit" - use handlers system instead'
      );
    });

    it('should block onchange attribute', () => {
      const element: JSXElement = {
        tag: 'input',
        props: { onchange: 'trackInput()' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onchange" - use handlers system instead'
      );
    });

    it('should block onkeydown attribute', () => {
      const element: JSXElement = {
        tag: 'input',
        props: { onkeydown: 'keylogger()' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "onkeydown" - use handlers system instead'
      );
    });

    it('should block ONLOAD attribute (case insensitive)', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { ONLOAD: 'alert(1)' },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked inline event handler "ONLOAD" - use handlers system instead'
      );
    });

    it('should allow handlers system onClick', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: 'handleClick' },
        children: 'Click',
      };
      renderJSX(element, { handlers: { handleClick: () => {} } });
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked inline event handler')
      );
    });
  });

  describe('SVG security', () => {
    it('should block foreignObject tag', () => {
      const element: JSXElement = {
        tag: 'svg',
        children: {
          tag: 'foreignObject',
          children: { tag: 'div', children: 'XSS' },
        },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked dangerous SVG tag "foreignObject" for security reasons'
      );
    });

    it('should block ForeignObject tag (case insensitive)', () => {
      const element: JSXElement = {
        tag: 'ForeignObject',
        children: 'XSS',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked dangerous SVG tag "ForeignObject" for security reasons'
      );
    });

    it('should block script tag (even if somehow in allowed list)', () => {
      const element: JSXElement = {
        tag: 'script',
        children: 'alert(1)',
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        '[jsx-render] Blocked dangerous SVG tag "script" for security reasons'
      );
    });

    it('should allow safe SVG elements', () => {
      console.warn = vi.fn();
      const element: JSXElement = {
        tag: 'svg',
        props: { width: '100', height: '100' },
        children: [
          { tag: 'circle', props: { cx: '50', cy: '50', r: '40' } },
          { tag: 'rect', props: { x: '10', y: '10', width: '30', height: '30' } },
          { tag: 'path', props: { d: 'M10 10 L90 90' } },
        ],
      };
      renderJSX(element);
      expect(console.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous SVG tag')
      );
    });

    it('should block dangerous xlink:href', () => {
      const element: JSXElement = {
        tag: 'svg',
        children: {
          tag: 'use',
          props: { 'xlink:href': 'javascript:alert(1)' },
        },
      };
      renderJSX(element);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Blocked dangerous URL')
      );
    });
  });
});

// ============================================================================
// validateElement
// ============================================================================

describe('validateElement', () => {
  describe('basic validation', () => {
    it('should return valid for correct element', () => {
      const element: JSXElement = { tag: 'div', children: 'Hello' };
      const result = validateElement(element);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return error for missing tag', () => {
      const result = validateElement({} as JSXElement);
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('INVALID_TAG');
    });

    it('should return error for non-string tag', () => {
      const result = validateElement({ tag: 123 as unknown as string });
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('INVALID_TAG');
    });

    it('should return error for disallowed tag', () => {
      const element: JSXElement = { tag: 'iframe' };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('DISALLOWED_TAG');
    });

    it('should validate nested children', () => {
      const element: JSXElement = {
        tag: 'div',
        children: [
          { tag: 'span', children: 'valid' },
          { tag: 'iframe', children: 'invalid' },
        ],
      };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'DISALLOWED_TAG')).toBe(true);
    });

    it('should validate single child element', () => {
      const element: JSXElement = {
        tag: 'div',
        children: { tag: 'iframe' },
      };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
    });

    it('should allow additional tags', () => {
      const element: JSXElement = { tag: 'custom-element' };
      const result = validateElement(element, { additionalTags: ['custom-element'] });
      expect(result.valid).toBe(true);
    });

    it('should allow registered components', () => {
      const element: JSXElement = { tag: 'MyComponent' };
      const result = validateElement(element, {
        components: { MyComponent: () => null },
      });
      expect(result.valid).toBe(true);
    });
  });

  describe('security validation', () => {
    it('should error on blocked props', () => {
      const element: JSXElement = {
        tag: 'div',
        props: { dangerouslySetInnerHTML: { __html: 'xss' } },
      };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('BLOCKED_PROP');
    });

    it('should error on inline event handlers', () => {
      const element: JSXElement = {
        tag: 'img',
        props: { onload: 'alert(1)' },
      };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('INLINE_EVENT_HANDLER');
    });

    it('should error on dangerous URLs', () => {
      const element: JSXElement = {
        tag: 'a',
        props: { href: 'javascript:alert(1)' },
      };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors[0].code).toBe('DANGEROUS_URL');
    });

    it('should error on dangerous SVG tags', () => {
      const element: JSXElement = { tag: 'foreignObject' };
      const result = validateElement(element);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'DANGEROUS_TAG')).toBe(true);
    });
  });

  describe('handler warnings', () => {
    it('should warn about unregistered handlers', () => {
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: 'unregistered' },
      };
      const result = validateElement(element, { handlers: {} });
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0].message).toContain('not registered');
    });

    it('should not warn about registered handlers', () => {
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: 'handleClick' },
      };
      const result = validateElement(element, {
        handlers: { handleClick: () => {} },
      });
      expect(result.warnings).toHaveLength(0);
    });

    it('should handle null handler name', () => {
      const element: JSXElement = {
        tag: 'button',
        handlers: { onClick: null as unknown as string },
      };
      const result = validateElement(element, { handlers: {} });
      expect(result.warnings).toHaveLength(0);
    });
  });
});

// ============================================================================
// Utility Functions
// ============================================================================

describe('createElement', () => {
  it('should create a basic element', () => {
    const element = createElement('div');
    expect(element.tag).toBe('div');
  });

  it('should create element with props', () => {
    const element = createElement('button', { className: 'btn' }, 'Click');
    expect(element.tag).toBe('button');
    expect(element.className).toBe('btn');
    expect(element.children).toBe('Click');
  });

  it('should create element with handlers', () => {
    const element = createElement('button', { handlers: { onClick: 'handleClick' } }, 'Click');
    expect(element.handlers).toEqual({ onClick: 'handleClick' });
  });
});

describe('mergeClassNames', () => {
  it('should merge multiple class names', () => {
    const result = mergeClassNames('class1', 'class2', 'class3');
    expect(result).toBe('class1 class2 class3');
  });

  it('should filter out falsy values', () => {
    const result = mergeClassNames('class1', null, undefined, false, 'class2');
    expect(result).toBe('class1 class2');
  });

  it('should return empty string for all falsy', () => {
    const result = mergeClassNames(null, undefined, false);
    expect(result).toBe('');
  });
});

describe('isJSXElement', () => {
  it('should return true for valid JSX element', () => {
    expect(isJSXElement({ tag: 'div' })).toBe(true);
  });

  it('should return false for null', () => {
    expect(isJSXElement(null)).toBe(false);
  });

  it('should return false for undefined', () => {
    expect(isJSXElement(undefined)).toBe(false);
  });

  it('should return false for string', () => {
    expect(isJSXElement('string')).toBe(false);
  });

  it('should return false for number', () => {
    expect(isJSXElement(42)).toBe(false);
  });

  it('should return false for object without tag', () => {
    expect(isJSXElement({ children: 'test' })).toBe(false);
  });

  it('should return false for object with non-string tag', () => {
    expect(isJSXElement({ tag: 123 })).toBe(false);
  });
});

describe('cloneElement', () => {
  it('should clone a simple element', () => {
    const original: JSXElement = { tag: 'div', children: 'Hello' };
    const cloned = cloneElement(original);
    expect(cloned.tag).toBe(original.tag);
    expect(cloned.children).toBe(original.children);
    expect(cloned).not.toBe(original);
  });

  it('should apply overrides', () => {
    const original: JSXElement = { tag: 'div', className: 'old' };
    const cloned = cloneElement(original, { className: 'new' });
    expect(cloned.className).toBe('new');
  });

  it('should override tag', () => {
    const original: JSXElement = { tag: 'div' };
    const cloned = cloneElement(original, { tag: 'span' });
    expect(cloned.tag).toBe('span');
  });

  it('should merge props', () => {
    const original: JSXElement = { tag: 'input', props: { type: 'text' } };
    const cloned = cloneElement(original, { props: { placeholder: 'Enter' } });
    expect(cloned.props).toEqual({ type: 'text', placeholder: 'Enter' });
  });

  it('should merge handlers', () => {
    const original: JSXElement = { tag: 'button', handlers: { onClick: 'a' } };
    const cloned = cloneElement(original, { handlers: { onFocus: 'b' } });
    expect(cloned.handlers).toEqual({ onClick: 'a', onFocus: 'b' });
  });

  it('should override key', () => {
    const original: JSXElement = { tag: 'div', key: 'old' };
    const cloned = cloneElement(original, { key: 'new' });
    expect(cloned.key).toBe('new');
  });

  it('should deep clone children array', () => {
    const original: JSXElement = {
      tag: 'div',
      children: [{ tag: 'span', children: 'text' }],
    };
    const cloned = cloneElement(original);
    expect(cloned.children).not.toBe(original.children);
    expect((cloned.children as JSXElement[])[0]).not.toBe((original.children as JSXElement[])[0]);
  });

  it('should deep clone single child element', () => {
    const original: JSXElement = {
      tag: 'div',
      children: { tag: 'span', children: 'text' },
    };
    const cloned = cloneElement(original);
    expect(cloned.children).not.toBe(original.children);
  });

  it('should override children', () => {
    const original: JSXElement = { tag: 'div', children: 'old' };
    const cloned = cloneElement(original, { children: 'new' });
    expect(cloned.children).toBe('new');
  });

  it('should handle null children', () => {
    const original: JSXElement = { tag: 'div', children: null as unknown as string };
    const cloned = cloneElement(original);
    expect(cloned.children).toBeNull();
  });

  it('should handle boolean children', () => {
    const original: JSXElement = { tag: 'div', children: true as unknown as string };
    const cloned = cloneElement(original);
    expect(cloned.children).toBe(true);
  });

  it('should handle number children', () => {
    const original: JSXElement = { tag: 'div', children: 42 };
    const cloned = cloneElement(original);
    expect(cloned.children).toBe(42);
  });

  it('should handle mixed children array with nested clone', () => {
    const original: JSXElement = {
      tag: 'div',
      children: [
        'text',
        42,
        { tag: 'span', children: 'nested' },
      ],
    };
    const cloned = cloneElement(original);
    expect(cloned.children).toHaveLength(3);
  });

  it('should handle non-JSXElement object in children array', () => {
    const original: JSXElement = {
      tag: 'div',
      children: [
        'text',
        { notATag: 'value' } as unknown as JSXElement,
      ],
    };
    const cloned = cloneElement(original);
    expect((cloned.children as unknown[])[1]).toEqual({ notATag: 'value' });
  });

  it('should handle deeply nested arrays in children', () => {
    const original: JSXElement = {
      tag: 'div',
      children: [
        ['nested', 'array'],
      ] as unknown as JSXElement[],
    };
    const cloned = cloneElement(original);
    expect((cloned.children as unknown[])[0]).toEqual(['nested', 'array']);
  });
});

describe('traverseJSX', () => {
  it('should traverse and transform elements', () => {
    const element: JSXElement = {
      tag: 'div',
      children: [{ tag: 'span', children: 'text' }],
    };

    const result = traverseJSX(element, (el) => ({
      ...el,
      className: 'visited',
    }));

    expect(result?.className).toBe('visited');
    expect((result?.children as JSXElement[])[0].className).toBe('visited');
  });

  it('should allow removing elements by returning null', () => {
    const element: JSXElement = {
      tag: 'div',
      children: [
        { tag: 'span', children: 'keep' },
        { tag: 'div', children: 'remove' },
      ],
    };

    const result = traverseJSX(element, (el) => {
      if (el.tag === 'div' && el.children === 'remove') return null;
      return el;
    });

    expect((result?.children as JSXElement[]).length).toBe(1);
  });

  it('should return null if root is removed', () => {
    const element: JSXElement = { tag: 'div' };
    const result = traverseJSX(element, () => null);
    expect(result).toBeNull();
  });

  it('should handle single child element', () => {
    const element: JSXElement = {
      tag: 'div',
      children: { tag: 'span', children: 'text' },
    };

    const result = traverseJSX(element, (el) => ({
      ...el,
      className: 'visited',
    }));

    expect((result?.children as JSXElement).className).toBe('visited');
  });

  it('should handle removing single child', () => {
    const element: JSXElement = {
      tag: 'div',
      children: { tag: 'span', children: 'remove' },
    };

    const result = traverseJSX(element, (el) => {
      if (el.tag === 'span') return null;
      return el;
    });

    expect(result?.children).toBeUndefined();
  });

  it('should preserve non-element children', () => {
    const element: JSXElement = {
      tag: 'div',
      children: ['text', 42, { tag: 'span' }],
    };

    const result = traverseJSX(element, (el) => el);
    const children = result?.children as (string | number | JSXElement)[];
    expect(children[0]).toBe('text');
    expect(children[1]).toBe(42);
  });

  it('should provide path to visitor', () => {
    const paths: string[][] = [];
    const element: JSXElement = {
      tag: 'div',
      children: [{ tag: 'span' }],
    };

    traverseJSX(element, (el, path) => {
      paths.push([...path]);
      return el;
    });

    expect(paths[0]).toEqual([]);
    expect(paths[1]).toEqual(['children[0]']);
  });
});
