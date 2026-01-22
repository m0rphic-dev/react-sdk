/**
 * @m0rphic/jsx-render
 *
 * Dynamic JSX generation with Claude AI and Tailwind CSS
 *
 * Main entry point - exports core functionality
 */

// Core types
export type {
  // JSX Types
  JSXElement,
  JSXChildren,
  EventHandlers,

  // Renderer Types
  HandlerFunction,
  HandlerMap,
  CustomComponent,
  ComponentMap,
  RenderOptions,
  RenderOptionsWithTokens,

  // Style Token Types
  StyleToken,
  StyleTokenNamespace,

  // Validation Types
  ValidationResult,
  ValidationError,
  ValidationWarning,
} from './core/types';

// Renderer
export {
  renderJSX,
  renderJSXEditable,
  validateElement,
  createElement,
  mergeClassNames,
  isJSXElement,
  cloneElement,
  traverseJSX,
  findTextNodes,
  updateTextAtPath,
  addHandlerToParent,
  getHandlerFromParent,
} from './core/renderer';

export type { TextNodeInfo, EditableRenderOptions } from './core/renderer';

// Schema (Claude Tool definitions for backend use)
export {
  generateUITool,
  generateUIVariantsTool,
  modifyUITool,
  getTools,
  getTool,
  createCustomTool,
} from './core/schema';

export type { ClaudeTool } from './core/schema';


// Style Generator
export {
  // Token resolution
  resolveTokens,
  resolveTokensWithVariants,
  // Namespace utilities
  createStyleNamespace,
  addToken,
  mergeNamespaces,
  // Built-in presets
  PRESET_MODERN_MINIMAL,
  PRESET_GLASSMORPHISM,
  PRESET_BRUTALIST,
  STYLE_PRESETS,
  // Constants
  DEFAULT_STYLE_COMPONENTS,
  COMPONENT_DESCRIPTIONS,
} from './core/styleGenerator';

export type { StylePresetName } from './core/styleGenerator';

// Tailwind Runtime (auto-loads Tailwind CDN for dynamic classes)
export {
  ensureTailwind,
  isTailwindLoaded,
  isTailwindReady,
  useTailwind,
} from './core/tailwindRuntime';

export type { TailwindConfig } from './core/tailwindRuntime';

// API Client (for communicating with UI generation backends)
export {
  createUIClient,
  configureDefaultClient,
  getDefaultClient,
  UIClientError,
} from './core/client';

export type {
  UIClient,
  UIClientConfig,
  GenerateUIOptions,
  GenerateUIResult,
  GenerateStyleOptions,
  GenerateStyleResult,
} from './core/client';
