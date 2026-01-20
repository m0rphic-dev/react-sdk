/**
 * @m0rphic/jsx-render - Style Generator
 *
 * Generates Tailwind CSS style tokens from natural language descriptions
 */

import type {
  StyleToken,
  StyleTokenNamespace,
  StyleGenerateOptions,
  StyleGenerateResult,
} from './types';

// ============================================================================
// Default Component Templates
// ============================================================================

/**
 * Default components to generate styles for if none specified
 */
export const DEFAULT_STYLE_COMPONENTS = [
  'card',
  'button',
  'buttonPrimary',
  'buttonSecondary',
  'buttonDanger',
  'input',
  'label',
  'heading',
  'subheading',
  'text',
  'textMuted',
  'link',
  'container',
  'section',
  'divider',
  'badge',
  'alert',
  'alertSuccess',
  'alertError',
  'alertWarning',
] as const;

/**
 * Component descriptions for Claude to understand context
 */
export const COMPONENT_DESCRIPTIONS: Record<string, string> = {
  card: 'A container card for content sections',
  button: 'Default button for general actions',
  buttonPrimary: 'Primary action button (main CTA)',
  buttonSecondary: 'Secondary button for less important actions',
  buttonDanger: 'Danger/destructive action button',
  input: 'Text input field',
  label: 'Form label text',
  heading: 'Main heading/title (h1-h2 level)',
  subheading: 'Subheading (h3-h4 level)',
  text: 'Body text',
  textMuted: 'De-emphasized/secondary text',
  link: 'Clickable link',
  container: 'Main content container',
  section: 'Content section wrapper',
  divider: 'Visual separator line',
  badge: 'Status badge/tag',
  alert: 'Default alert/notification',
  alertSuccess: 'Success state alert',
  alertError: 'Error state alert',
  alertWarning: 'Warning state alert',
};

// ============================================================================
// Token Resolution
// ============================================================================

/**
 * Token reference pattern: $namespace.tokenName or $tokenName
 */
const TOKEN_REFERENCE_PATTERN = /\$([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)/g;

/**
 * Resolves token references in a className string
 *
 * @example
 * resolveTokens('$card $buttonPrimary', namespaces, 'default')
 * // Returns: 'bg-white rounded-xl shadow-lg p-4 bg-blue-500 text-white px-4 py-2'
 */
export function resolveTokens(
  className: string,
  namespaces: Record<string, StyleTokenNamespace>,
  defaultNamespace?: string
): string {
  if (!className.includes('$')) {
    return className;
  }

  return className.replace(TOKEN_REFERENCE_PATTERN, (match, ref: string) => {
    let namespace: string | undefined;
    let tokenName: string;

    if (ref.includes('.')) {
      [namespace, tokenName] = ref.split('.');
    } else {
      namespace = defaultNamespace;
      tokenName = ref;
    }

    if (!namespace || !namespaces[namespace]) {
      console.warn(`[style-generator] Unknown namespace: ${namespace || 'undefined'}`);
      return '';
    }

    const token = namespaces[namespace].tokens[tokenName];
    if (!token) {
      console.warn(`[style-generator] Unknown token: ${ref}`);
      return '';
    }

    return token.classes;
  });
}

/**
 * Resolves token references with variant support
 */
export function resolveTokensWithVariants(
  className: string,
  namespaces: Record<string, StyleTokenNamespace>,
  defaultNamespace?: string,
  activeVariants?: Array<'hover' | 'focus' | 'active' | 'disabled' | 'dark'>
): string {
  if (!className.includes('$')) {
    return className;
  }

  return className.replace(TOKEN_REFERENCE_PATTERN, (match, ref: string) => {
    let namespace: string | undefined;
    let tokenName: string;

    if (ref.includes('.')) {
      [namespace, tokenName] = ref.split('.');
    } else {
      namespace = defaultNamespace;
      tokenName = ref;
    }

    if (!namespace || !namespaces[namespace]) {
      return '';
    }

    const token = namespaces[namespace].tokens[tokenName];
    if (!token) {
      return '';
    }

    let classes = token.classes;

    // Add variant classes if specified
    if (activeVariants && token.variants) {
      for (const variant of activeVariants) {
        if (token.variants[variant]) {
          classes += ' ' + token.variants[variant];
        }
      }
    }

    return classes;
  });
}

// ============================================================================
// Style Generation Utilities
// ============================================================================

/**
 * Creates an empty style namespace
 */
export function createStyleNamespace(
  id: string,
  name: string,
  description?: string
): StyleTokenNamespace {
  return {
    id,
    name,
    description,
    tokens: {},
    metadata: {
      generatedAt: new Date(),
    },
  };
}

/**
 * Adds a token to a namespace
 */
export function addToken(
  namespace: StyleTokenNamespace,
  token: StyleToken
): StyleTokenNamespace {
  return {
    ...namespace,
    tokens: {
      ...namespace.tokens,
      [token.name]: token,
    },
  };
}

/**
 * Merges multiple namespaces
 */
export function mergeNamespaces(
  ...namespaces: StyleTokenNamespace[]
): StyleTokenNamespace {
  if (namespaces.length === 0) {
    throw new Error('At least one namespace required');
  }

  const base = namespaces[0];
  let merged: StyleTokenNamespace = { ...base, tokens: { ...base.tokens } };

  for (let i = 1; i < namespaces.length; i++) {
    merged = {
      ...merged,
      tokens: {
        ...merged.tokens,
        ...namespaces[i].tokens,
      },
    };
  }

  return merged;
}

// ============================================================================
// Built-in Style Presets
// ============================================================================

/**
 * Modern minimal style preset
 */
export const PRESET_MODERN_MINIMAL: StyleTokenNamespace = {
  id: 'modern-minimal',
  name: 'Modern Minimal',
  description: 'Clean, minimal design with subtle shadows and rounded corners',
  tokens: {
    card: {
      name: 'card',
      classes: 'bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6',
      variants: {
        hover: 'hover:shadow-md transition-shadow',
      },
    },
    button: {
      name: 'button',
      classes: 'px-4 py-2 rounded-lg font-medium transition-colors',
    },
    buttonPrimary: {
      name: 'buttonPrimary',
      classes: 'px-4 py-2 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 transition-colors',
    },
    buttonSecondary: {
      name: 'buttonSecondary',
      classes: 'px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors',
    },
    input: {
      name: 'input',
      classes: 'w-full px-4 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all',
    },
    heading: {
      name: 'heading',
      classes: 'text-2xl font-bold text-gray-900 dark:text-white',
    },
    text: {
      name: 'text',
      classes: 'text-gray-700 dark:text-gray-300',
    },
    textMuted: {
      name: 'textMuted',
      classes: 'text-gray-500 dark:text-gray-400 text-sm',
    },
  },
};

/**
 * Glassmorphism style preset
 */
export const PRESET_GLASSMORPHISM: StyleTokenNamespace = {
  id: 'glassmorphism',
  name: 'Glassmorphism',
  description: 'Frosted glass effect with blur and transparency',
  tokens: {
    card: {
      name: 'card',
      classes: 'bg-white/30 dark:bg-gray-900/30 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl p-6',
    },
    button: {
      name: 'button',
      classes: 'px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/30 font-medium hover:bg-white/30 transition-all',
    },
    buttonPrimary: {
      name: 'buttonPrimary',
      classes: 'px-4 py-2 bg-blue-500/80 backdrop-blur-sm text-white rounded-xl font-medium hover:bg-blue-600/80 transition-all',
    },
    input: {
      name: 'input',
      classes: 'w-full px-4 py-2 bg-white/20 backdrop-blur-sm border border-white/30 rounded-xl focus:ring-2 focus:ring-white/50 outline-none transition-all',
    },
    heading: {
      name: 'heading',
      classes: 'text-2xl font-bold text-white drop-shadow-lg',
    },
    text: {
      name: 'text',
      classes: 'text-white/90',
    },
  },
};

/**
 * Brutalist style preset
 */
export const PRESET_BRUTALIST: StyleTokenNamespace = {
  id: 'brutalist',
  name: 'Brutalist',
  description: 'Bold, raw design with hard edges and strong contrasts',
  tokens: {
    card: {
      name: 'card',
      classes: 'bg-white border-4 border-black p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]',
    },
    button: {
      name: 'button',
      classes: 'px-4 py-2 bg-white border-2 border-black font-bold uppercase hover:bg-black hover:text-white transition-colors',
    },
    buttonPrimary: {
      name: 'buttonPrimary',
      classes: 'px-4 py-2 bg-black text-white border-2 border-black font-bold uppercase hover:bg-white hover:text-black transition-colors',
    },
    input: {
      name: 'input',
      classes: 'w-full px-4 py-2 border-2 border-black bg-white focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] outline-none transition-all',
    },
    heading: {
      name: 'heading',
      classes: 'text-4xl font-black uppercase tracking-tight',
    },
    text: {
      name: 'text',
      classes: 'text-black font-medium',
    },
  },
};

/**
 * All built-in presets
 */
export const STYLE_PRESETS = {
  'modern-minimal': PRESET_MODERN_MINIMAL,
  'glassmorphism': PRESET_GLASSMORPHISM,
  'brutalist': PRESET_BRUTALIST,
} as const;

export type StylePresetName = keyof typeof STYLE_PRESETS;
