/**
 * @m0rphic/jsx-render - Style Generator Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  resolveTokens,
  resolveTokensWithVariants,
  createStyleNamespace,
  addToken,
  mergeNamespaces,
  PRESET_MODERN_MINIMAL,
  PRESET_GLASSMORPHISM,
  PRESET_BRUTALIST,
  STYLE_PRESETS,
  DEFAULT_STYLE_COMPONENTS,
  COMPONENT_DESCRIPTIONS,
} from './styleGenerator';
import type { StyleTokenNamespace, StyleToken } from './types';

// Mock console.warn
const originalConsoleWarn = console.warn;
beforeEach(() => {
  console.warn = vi.fn();
});
afterEach(() => {
  console.warn = originalConsoleWarn;
});

// ============================================================================
// resolveTokens
// ============================================================================

describe('resolveTokens', () => {
  const testNamespace: StyleTokenNamespace = {
    id: 'test',
    name: 'Test',
    tokens: {
      card: { name: 'card', classes: 'bg-white rounded-lg shadow p-4' },
      button: { name: 'button', classes: 'px-4 py-2 rounded' },
      text: { name: 'text', classes: 'text-gray-700' },
    },
  };

  const namespaces = { test: testNamespace };

  it('should return className unchanged if no tokens', () => {
    const result = resolveTokens('bg-blue-500 text-white', namespaces, 'test');
    expect(result).toBe('bg-blue-500 text-white');
  });

  it('should resolve $tokenName with default namespace', () => {
    const result = resolveTokens('$card', namespaces, 'test');
    expect(result).toBe('bg-white rounded-lg shadow p-4');
  });

  it('should resolve $namespace.tokenName', () => {
    const result = resolveTokens('$test.card', namespaces);
    expect(result).toBe('bg-white rounded-lg shadow p-4');
  });

  it('should resolve multiple tokens', () => {
    const result = resolveTokens('$card $button', namespaces, 'test');
    expect(result).toBe('bg-white rounded-lg shadow p-4 px-4 py-2 rounded');
  });

  it('should combine tokens with regular classes', () => {
    const result = resolveTokens('$card hover:shadow-lg', namespaces, 'test');
    expect(result).toBe('bg-white rounded-lg shadow p-4 hover:shadow-lg');
  });

  it('should warn and return empty for unknown namespace', () => {
    const result = resolveTokens('$unknown.card', namespaces);
    expect(result).toBe('');
    expect(console.warn).toHaveBeenCalledWith(
      '[style-generator] Unknown namespace: unknown'
    );
  });

  it('should warn and return empty for missing default namespace', () => {
    const result = resolveTokens('$card', namespaces);
    expect(result).toBe('');
    expect(console.warn).toHaveBeenCalledWith(
      '[style-generator] Unknown namespace: undefined'
    );
  });

  it('should warn and return empty for unknown token', () => {
    const result = resolveTokens('$test.unknownToken', namespaces);
    expect(result).toBe('');
    expect(console.warn).toHaveBeenCalledWith(
      '[style-generator] Unknown token: test.unknownToken'
    );
  });

  it('should warn for unknown token with default namespace', () => {
    const result = resolveTokens('$unknownToken', namespaces, 'test');
    expect(result).toBe('');
    expect(console.warn).toHaveBeenCalledWith(
      '[style-generator] Unknown token: unknownToken'
    );
  });
});

// ============================================================================
// resolveTokensWithVariants
// ============================================================================

describe('resolveTokensWithVariants', () => {
  const testNamespace: StyleTokenNamespace = {
    id: 'test',
    name: 'Test',
    tokens: {
      button: {
        name: 'button',
        classes: 'px-4 py-2 bg-blue-500',
        variants: {
          hover: 'hover:bg-blue-600',
          focus: 'focus:ring-2',
          active: 'active:bg-blue-700',
          disabled: 'disabled:opacity-50',
          dark: 'dark:bg-blue-400',
        },
      },
      card: {
        name: 'card',
        classes: 'bg-white p-4',
      },
    },
  };

  const namespaces = { test: testNamespace };

  it('should return className unchanged if no tokens', () => {
    const result = resolveTokensWithVariants('bg-red-500', namespaces, 'test');
    expect(result).toBe('bg-red-500');
  });

  it('should resolve token without variants', () => {
    const result = resolveTokensWithVariants('$button', namespaces, 'test');
    expect(result).toBe('px-4 py-2 bg-blue-500');
  });

  it('should add hover variant', () => {
    const result = resolveTokensWithVariants('$button', namespaces, 'test', ['hover']);
    expect(result).toBe('px-4 py-2 bg-blue-500 hover:bg-blue-600');
  });

  it('should add multiple variants', () => {
    const result = resolveTokensWithVariants('$button', namespaces, 'test', ['hover', 'focus']);
    expect(result).toBe('px-4 py-2 bg-blue-500 hover:bg-blue-600 focus:ring-2');
  });

  it('should add all variants', () => {
    const result = resolveTokensWithVariants('$button', namespaces, 'test', [
      'hover',
      'focus',
      'active',
      'disabled',
      'dark',
    ]);
    expect(result).toContain('hover:bg-blue-600');
    expect(result).toContain('focus:ring-2');
    expect(result).toContain('active:bg-blue-700');
    expect(result).toContain('disabled:opacity-50');
    expect(result).toContain('dark:bg-blue-400');
  });

  it('should handle token without variants object', () => {
    const result = resolveTokensWithVariants('$card', namespaces, 'test', ['hover']);
    expect(result).toBe('bg-white p-4');
  });

  it('should return empty for unknown namespace', () => {
    const result = resolveTokensWithVariants('$unknown.button', namespaces);
    expect(result).toBe('');
  });

  it('should return empty for unknown token', () => {
    const result = resolveTokensWithVariants('$test.unknown', namespaces);
    expect(result).toBe('');
  });

  it('should resolve $namespace.tokenName with variants', () => {
    const result = resolveTokensWithVariants('$test.button', namespaces, undefined, ['hover']);
    expect(result).toBe('px-4 py-2 bg-blue-500 hover:bg-blue-600');
  });
});

// ============================================================================
// createStyleNamespace
// ============================================================================

describe('createStyleNamespace', () => {
  it('should create empty namespace with required fields', () => {
    const ns = createStyleNamespace('my-style', 'My Style');
    expect(ns.id).toBe('my-style');
    expect(ns.name).toBe('My Style');
    expect(ns.tokens).toEqual({});
    expect(ns.metadata?.generatedAt).toBeInstanceOf(Date);
  });

  it('should include description when provided', () => {
    const ns = createStyleNamespace('my-style', 'My Style', 'A custom style');
    expect(ns.description).toBe('A custom style');
  });

  it('should not include description when not provided', () => {
    const ns = createStyleNamespace('my-style', 'My Style');
    expect(ns.description).toBeUndefined();
  });
});

// ============================================================================
// addToken
// ============================================================================

describe('addToken', () => {
  it('should add a token to namespace', () => {
    const ns = createStyleNamespace('test', 'Test');
    const token: StyleToken = {
      name: 'button',
      classes: 'px-4 py-2 rounded',
    };
    const updated = addToken(ns, token);
    expect(updated.tokens.button).toEqual(token);
  });

  it('should not mutate original namespace', () => {
    const ns = createStyleNamespace('test', 'Test');
    const token: StyleToken = { name: 'button', classes: 'px-4 py-2' };
    const updated = addToken(ns, token);
    expect(ns.tokens.button).toBeUndefined();
    expect(updated.tokens.button).toBeDefined();
  });

  it('should preserve existing tokens', () => {
    let ns = createStyleNamespace('test', 'Test');
    ns = addToken(ns, { name: 'button', classes: 'btn' });
    ns = addToken(ns, { name: 'card', classes: 'card' });
    expect(Object.keys(ns.tokens)).toHaveLength(2);
    expect(ns.tokens.button).toBeDefined();
    expect(ns.tokens.card).toBeDefined();
  });

  it('should override existing token with same name', () => {
    let ns = createStyleNamespace('test', 'Test');
    ns = addToken(ns, { name: 'button', classes: 'old' });
    ns = addToken(ns, { name: 'button', classes: 'new' });
    expect(ns.tokens.button.classes).toBe('new');
  });

  it('should add token with variants', () => {
    const ns = createStyleNamespace('test', 'Test');
    const token: StyleToken = {
      name: 'button',
      classes: 'px-4 py-2',
      variants: {
        hover: 'hover:bg-blue-600',
      },
    };
    const updated = addToken(ns, token);
    expect(updated.tokens.button.variants?.hover).toBe('hover:bg-blue-600');
  });

  it('should add token with description', () => {
    const ns = createStyleNamespace('test', 'Test');
    const token: StyleToken = {
      name: 'button',
      classes: 'px-4 py-2',
      description: 'Primary button style',
    };
    const updated = addToken(ns, token);
    expect(updated.tokens.button.description).toBe('Primary button style');
  });
});

// ============================================================================
// mergeNamespaces
// ============================================================================

describe('mergeNamespaces', () => {
  it('should throw for empty array', () => {
    expect(() => mergeNamespaces()).toThrow('At least one namespace required');
  });

  it('should return clone of single namespace', () => {
    const ns = createStyleNamespace('test', 'Test');
    const merged = mergeNamespaces(ns);
    expect(merged.id).toBe('test');
    expect(merged).not.toBe(ns);
  });

  it('should merge two namespaces', () => {
    const ns1 = addToken(createStyleNamespace('ns1', 'NS1'), {
      name: 'button',
      classes: 'btn',
    });
    const ns2 = addToken(createStyleNamespace('ns2', 'NS2'), {
      name: 'card',
      classes: 'card',
    });
    const merged = mergeNamespaces(ns1, ns2);
    expect(merged.tokens.button).toBeDefined();
    expect(merged.tokens.card).toBeDefined();
  });

  it('should use first namespace metadata', () => {
    const ns1 = createStyleNamespace('ns1', 'NS1', 'First');
    const ns2 = createStyleNamespace('ns2', 'NS2', 'Second');
    const merged = mergeNamespaces(ns1, ns2);
    expect(merged.id).toBe('ns1');
    expect(merged.name).toBe('NS1');
    expect(merged.description).toBe('First');
  });

  it('should override tokens from later namespaces', () => {
    const ns1 = addToken(createStyleNamespace('ns1', 'NS1'), {
      name: 'button',
      classes: 'old',
    });
    const ns2 = addToken(createStyleNamespace('ns2', 'NS2'), {
      name: 'button',
      classes: 'new',
    });
    const merged = mergeNamespaces(ns1, ns2);
    expect(merged.tokens.button.classes).toBe('new');
  });

  it('should merge three or more namespaces', () => {
    const ns1 = addToken(createStyleNamespace('ns1', 'NS1'), { name: 'a', classes: 'a' });
    const ns2 = addToken(createStyleNamespace('ns2', 'NS2'), { name: 'b', classes: 'b' });
    const ns3 = addToken(createStyleNamespace('ns3', 'NS3'), { name: 'c', classes: 'c' });
    const merged = mergeNamespaces(ns1, ns2, ns3);
    expect(Object.keys(merged.tokens)).toHaveLength(3);
  });
});

// ============================================================================
// Built-in Presets
// ============================================================================

describe('Built-in Presets', () => {
  describe('PRESET_MODERN_MINIMAL', () => {
    it('should have correct id', () => {
      expect(PRESET_MODERN_MINIMAL.id).toBe('modern-minimal');
    });

    it('should have required tokens', () => {
      expect(PRESET_MODERN_MINIMAL.tokens.card).toBeDefined();
      expect(PRESET_MODERN_MINIMAL.tokens.button).toBeDefined();
      expect(PRESET_MODERN_MINIMAL.tokens.buttonPrimary).toBeDefined();
      expect(PRESET_MODERN_MINIMAL.tokens.input).toBeDefined();
      expect(PRESET_MODERN_MINIMAL.tokens.heading).toBeDefined();
      expect(PRESET_MODERN_MINIMAL.tokens.text).toBeDefined();
    });

    it('should have card with hover variant', () => {
      expect(PRESET_MODERN_MINIMAL.tokens.card.variants?.hover).toBeDefined();
    });
  });

  describe('PRESET_GLASSMORPHISM', () => {
    it('should have correct id', () => {
      expect(PRESET_GLASSMORPHISM.id).toBe('glassmorphism');
    });

    it('should have backdrop-blur classes', () => {
      expect(PRESET_GLASSMORPHISM.tokens.card.classes).toContain('backdrop-blur');
    });
  });

  describe('PRESET_BRUTALIST', () => {
    it('should have correct id', () => {
      expect(PRESET_BRUTALIST.id).toBe('brutalist');
    });

    it('should have bold border styles', () => {
      expect(PRESET_BRUTALIST.tokens.card.classes).toContain('border-4');
      expect(PRESET_BRUTALIST.tokens.card.classes).toContain('border-black');
    });
  });

  describe('STYLE_PRESETS', () => {
    it('should contain all presets', () => {
      expect(STYLE_PRESETS['modern-minimal']).toBe(PRESET_MODERN_MINIMAL);
      expect(STYLE_PRESETS['glassmorphism']).toBe(PRESET_GLASSMORPHISM);
      expect(STYLE_PRESETS['brutalist']).toBe(PRESET_BRUTALIST);
    });
  });
});

// ============================================================================
// Constants
// ============================================================================

describe('Constants', () => {
  describe('DEFAULT_STYLE_COMPONENTS', () => {
    it('should contain essential components', () => {
      expect(DEFAULT_STYLE_COMPONENTS).toContain('card');
      expect(DEFAULT_STYLE_COMPONENTS).toContain('button');
      expect(DEFAULT_STYLE_COMPONENTS).toContain('buttonPrimary');
      expect(DEFAULT_STYLE_COMPONENTS).toContain('input');
      expect(DEFAULT_STYLE_COMPONENTS).toContain('heading');
      expect(DEFAULT_STYLE_COMPONENTS).toContain('text');
    });

    it('should have expected length', () => {
      expect(DEFAULT_STYLE_COMPONENTS.length).toBeGreaterThan(10);
    });
  });

  describe('COMPONENT_DESCRIPTIONS', () => {
    it('should have descriptions for default components', () => {
      DEFAULT_STYLE_COMPONENTS.forEach((component) => {
        expect(COMPONENT_DESCRIPTIONS[component]).toBeDefined();
        expect(typeof COMPONENT_DESCRIPTIONS[component]).toBe('string');
      });
    });
  });
});
