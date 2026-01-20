import { useState, useCallback, useMemo, useEffect } from 'react';
import './index.css';

// Import from SDK
import {
  // Renderer
  renderJSX,
  cloneElement,
  // Style Presets
  STYLE_PRESETS,
  // API Client
  createUIClient,
  UIClientError,
} from '@m0rphic/jsx-render';

// Import streaming hook from react module
import { useUIStream } from '@m0rphic/jsx-render/react';

import type {
  JSXElement,
  StyleTokenNamespace,
  HandlerMap,
  RenderOptionsWithTokens,
} from '@m0rphic/jsx-render';

// ============================================================================
// Demo-specific Utilities
// ============================================================================

// Remove classes that might break the preview container (Demo-specific)
function sanitizePreviewClasses(className: string): string {
  const problematicClasses = ['min-h-screen', 'h-screen', 'fixed', 'absolute', 'sticky'];
  return className
    .split(' ')
    .filter(cls => !problematicClasses.some(p => cls.includes(p)))
    .join(' ');
}

// Wrapper to sanitize root element before rendering with SDK
function renderPreview(
  element: JSXElement | null | undefined,
  handlers: HandlerMap,
  styleNamespace: StyleTokenNamespace | null
): React.ReactNode {
  // Defensive check - return null if element is invalid
  if (!element || !element.tag) {
    console.warn('[renderPreview] Invalid element:', element);
    return null;
  }

  // Sanitize root element className for preview container
  const sanitizedElement = element.className
    ? cloneElement(element, { className: sanitizePreviewClasses(element.className) })
    : element;

  // Build render options for SDK
  const options: RenderOptionsWithTokens = {
    handlers,
    validateClasses: false, // Allow all Tailwind classes
  };

  // Add style tokens if provided
  if (styleNamespace) {
    options.styleTokens = { [styleNamespace.id]: styleNamespace };
    options.defaultNamespace = styleNamespace.id;
  }

  return renderJSX(sanitizedElement, options);
}

// ============================================================================
// Sample UI using token references
// ============================================================================

const SAMPLE_UI_WITH_TOKENS: JSXElement = {
  tag: 'div',
  className: '$card max-w-md mx-auto',
  children: [
    {
      tag: 'h2',
      className: '$heading mb-4',
      children: 'Welcome Back'
    },
    {
      tag: 'p',
      className: '$textMuted mb-6',
      children: 'Sign in to your M0rphic wallet'
    },
    {
      tag: 'form',
      className: 'space-y-4',
      handlers: { onSubmit: 'handleSubmit' },
      children: [
        {
          tag: 'div',
          children: [
            { tag: 'label', className: '$label', children: 'Email' },
            { tag: 'input', className: '$input', props: { type: 'email', placeholder: 'you@example.com' } }
          ]
        },
        {
          tag: 'div',
          children: [
            { tag: 'label', className: '$label', children: 'Password' },
            { tag: 'input', className: '$input', props: { type: 'password', placeholder: '••••••••' } }
          ]
        },
        {
          tag: 'button',
          className: '$buttonPrimary w-full',
          props: { type: 'submit' },
          children: 'Sign In'
        }
      ]
    }
  ]
};

// ============================================================================
// Demo App
// ============================================================================

type TabType = 'styles' | 'ui' | 'freeform' | 'tests';

// Test Report Types
interface TestReport {
  summary: {
    totalTests: number;
    passedTests: number;
    failedTests: number;
    testSuites: number;
    duration: string;
    timestamp: string;
  };
  coverage: {
    statements: { percentage: number; covered: number; total: number };
    branches: { percentage: number; covered: number; total: number };
    functions: { percentage: number; covered: number; total: number };
    lines: { percentage: number; covered: number; total: number };
  };
  files: Array<{
    name: string;
    statements: number;
    branches: number;
    functions: number;
    lines: number;
    tests: number;
    uncovered?: string[];
    categories: string[];
  }>;
  securityTests: {
    total: number;
    categories: Array<{
      name: string;
      tests: number;
      items: string[];
    }>;
  };
  testSuites: Array<{
    file: string;
    tests: number;
    groups: Array<{ name: string; tests: number }>;
  }>;
}

// Available Claude models
const MODELS = {
  'claude-sonnet-4-20250514': { name: 'Sonnet 4', desc: 'Best quality, slower', speed: '~30-40s' },
  'claude-haiku-4-5-20251001': { name: 'Haiku 4.5', desc: 'Fast & smart', speed: '~3-8s' },
  'claude-3-5-haiku-20241022': { name: 'Haiku 3.5', desc: 'Fast & cheap', speed: '~5-10s' },
} as const;

type ModelId = keyof typeof MODELS;

function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('styles');
  const [selectedModel, setSelectedModel] = useState<ModelId>('claude-haiku-4-5-20251001');

  // Create API client using SDK
  const apiClient = useMemo(() => createUIClient({
    baseUrl: 'http://localhost:3021/api',
    timeout: 120000, // 2 minutes for complex UI generation
  }), []);

  // Style Generation State
  const [stylePrompt, setStylePrompt] = useState('A modern, minimalist design with soft gradients, rounded corners, and a calming blue and purple color scheme');
  const [generatedNamespace, setGeneratedNamespace] = useState<StyleTokenNamespace | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<keyof typeof STYLE_PRESETS>('modern-minimal');
  const [isGeneratingStyle, setIsGeneratingStyle] = useState(false);

  // UI Generation State
  const [uiPrompt, setUIPrompt] = useState('Create a contact form with name, email, message fields and a submit button');
  const [generatedUI, setGeneratedUI] = useState<JSXElement | null>(null);
  const [isGeneratingUI, setIsGeneratingUI] = useState(false);
  const [useStyleTokens, setUseStyleTokens] = useState(true);

  // Freeform Generation State
  const [freeformPrompt, setFreeformPrompt] = useState('Create a beautiful crypto wallet dashboard showing balance, recent transactions, and action buttons for send/receive');
  const [freeformUI, setFreeformUI] = useState<JSXElement | null>(null);
  const [isGeneratingFreeform, setIsGeneratingFreeform] = useState(false);
  const [useStreaming, setUseStreaming] = useState(true); // Streaming mode toggle

  // Streaming Hook for progressive UI loading
  const {
    isStreaming,
    generate: generateStream,
    abort: abortStream,
  } = useUIStream({
    url: 'http://localhost:3021/api/generate-stream',
    onUI: (ui) => {
      // Also update freeformUI for the preview
      setFreeformUI(ui);
    },
    onDone: (usage) => {
      const usageStr = usage ? `${usage.inputTokens} in / ${usage.outputTokens} out` : 'unknown';
      addLog(`Streaming complete (${usageStr})`, 'success');
    },
    onError: (error) => {
      addLog(`Stream error: ${error.message}`, 'error');
    },
  });

  // Test Report State
  const [testReport, setTestReport] = useState<TestReport | null>(null);

  // Fetch test report on mount
  useEffect(() => {
    fetch('/test-report.json')
      .then(res => res.json())
      .then(data => setTestReport(data))
      .catch(err => console.error('Failed to load test report:', err));
  }, []);

  // Shared State
  interface LogEntry {
    time: string;
    message: string;
    type: 'info' | 'success' | 'error' | 'timing';
    prefix: string;
  }
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showJSON, setShowJSON] = useState(false);

  const addLog = useCallback((message: string, type: 'info' | 'success' | 'error' | 'timing' = 'info') => {
    const time = new Date().toLocaleTimeString();
    const prefix = type === 'timing' ? '⏱️' : type === 'success' ? '✅' : type === 'error' ? '❌' : '📝';
    setLogs(prev => [...prev.slice(-50), { time, message, type, prefix }]);
  }, []);

  // Timing helper
  const withTiming = useCallback(async <T,>(
    name: string,
    fn: () => Promise<T>
  ): Promise<T> => {
    const start = performance.now();
    addLog(`Starting: ${name}`, 'info');
    try {
      const result = await fn();
      const elapsed = ((performance.now() - start) / 1000).toFixed(2);
      addLog(`Completed: ${name} (${elapsed}s)`, 'timing');
      return result;
    } catch (error) {
      const elapsed = ((performance.now() - start) / 1000).toFixed(2);
      addLog(`Failed: ${name} after ${elapsed}s - ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      throw error;
    }
  }, [addLog]);

  // Get current active namespace (generated or preset)
  const activeNamespace = generatedNamespace || STYLE_PRESETS[selectedPreset];

  // Enhanced event handlers with detailed logging for developers
  const logEvent = useCallback((
    handlerName: string,
    eventType: string,
    simulatedEndpoint: string,
    payload: Record<string, unknown>
  ) => {
    const timestamp = new Date().toISOString();
    const logMessage = `[${handlerName}] ${eventType}`;
    addLog(logMessage, 'info');
    addLog(`  → API: ${simulatedEndpoint}`, 'info');
    addLog(`  → Payload: ${JSON.stringify(payload)}`, 'info');

    // Also log to console for developers
    console.group(`🎯 Event: ${handlerName}`);
    console.log('Timestamp:', timestamp);
    console.log('Event Type:', eventType);
    console.log('Simulated API Endpoint:', simulatedEndpoint);
    console.log('Payload:', payload);
    console.log('---');
    console.log('💡 Integration Example:');
    console.log(`
fetch('${simulatedEndpoint}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(${JSON.stringify(payload, null, 2)})
});
    `);
    console.groupEnd();
  }, [addLog]);

  const handlers: HandlerMap = {
    handleSubmit: (e: unknown) => {
      const event = e as React.FormEvent<HTMLFormElement>;
      event?.preventDefault?.();

      // Extract form data if available
      const formData: Record<string, string> = {};
      if (event?.target) {
        const form = event.target as HTMLFormElement;
        const inputs = form.querySelectorAll('input, textarea, select');
        inputs.forEach((input: Element) => {
          const el = input as HTMLInputElement;
          if (el.name || el.placeholder) {
            formData[el.name || el.placeholder || el.type] = el.value || '(empty)';
          }
        });
      }

      logEvent(
        'handleSubmit',
        'FORM_SUBMIT',
        'POST /api/form/submit',
        {
          formId: 'dynamic-form',
          fields: Object.keys(formData).length > 0 ? formData : { example: 'field_value' },
          timestamp: Date.now(),
          userAgent: navigator.userAgent.slice(0, 50) + '...'
        }
      );
    },

    handleSend: () => {
      logEvent(
        'handleSend',
        'WALLET_SEND',
        'POST /api/wallet/transfer',
        {
          action: 'send',
          from: '0x1234...5678',
          to: '(recipient address)',
          amount: '0.00',
          currency: 'ETH',
          timestamp: Date.now()
        }
      );
    },

    handleReceive: () => {
      logEvent(
        'handleReceive',
        'WALLET_RECEIVE',
        'GET /api/wallet/receive-address',
        {
          action: 'receive',
          walletAddress: '0x1234...5678',
          network: 'ethereum',
          timestamp: Date.now()
        }
      );
    },

    handleSwap: () => {
      logEvent(
        'handleSwap',
        'WALLET_SWAP',
        'POST /api/wallet/swap',
        {
          action: 'swap',
          fromToken: 'ETH',
          toToken: 'USDC',
          amount: '0.00',
          slippage: '0.5%',
          timestamp: Date.now()
        }
      );
    },

    handleClick: () => {
      logEvent(
        'handleClick',
        'BUTTON_CLICK',
        'POST /api/analytics/event',
        {
          event: 'button_click',
          elementId: 'dynamic-button',
          timestamp: Date.now()
        }
      );
    },

    handleChange: (e: unknown) => {
      const event = e as React.ChangeEvent<HTMLInputElement>;
      const value = event?.target?.value || '';
      const name = event?.target?.name || event?.target?.placeholder || 'input';

      logEvent(
        'handleChange',
        'INPUT_CHANGE',
        'POST /api/analytics/input',
        {
          field: name,
          valueLength: value.length,
          hasValue: value.length > 0,
          timestamp: Date.now()
        }
      );
    },
  };

  // Generate style tokens from natural language (using SDK client)
  const handleGenerateStyle = async () => {
    if (!stylePrompt.trim()) return;

    setIsGeneratingStyle(true);

    try {
      const result = await withTiming(`Style Token Generation (${MODELS[selectedModel].name})`, async () => {
        return apiClient.generateStyle(stylePrompt, {
          colorScheme: darkMode ? 'dark' : 'light',
          model: selectedModel,
        });
      });

      setGeneratedNamespace(result.namespace);
      const serverTime = result.timing?.totalSeconds ? ` | Server: ${result.timing.totalSeconds}s` : '';
      const usage = result.usage || { inputTokens: '?', outputTokens: '?' };
      addLog(`Generated ${Object.keys(result.namespace.tokens || {}).length} tokens (${usage.inputTokens} in / ${usage.outputTokens} out${serverTime})`, 'success');
    } catch (error) {
      if (error instanceof UIClientError) {
        const serverTime = error.timing?.totalSeconds ? ` after ${error.timing.totalSeconds}s` : '';
        addLog(`API Error${serverTime}: ${error.message}`, 'error');
      } else {
        addLog(`Network Error: ${error instanceof Error ? error.message : 'Failed to connect'}`, 'error');
      }
    } finally {
      setIsGeneratingStyle(false);
    }
  };

  // Generate UI with style tokens (using SDK client)
  const handleGenerateUI = async () => {
    if (!uiPrompt.trim()) return;

    setIsGeneratingUI(true);

    try {
      const result = await withTiming(`UI Generation (${MODELS[selectedModel].name})`, async () => {
        const options = {
          userBehavior: { colorScheme: darkMode ? 'dark' as const : 'light' as const, device: 'desktop' as const },
          model: selectedModel,
        };

        if (useStyleTokens) {
          return apiClient.generateWithStyles(uiPrompt, activeNamespace, options);
        } else {
          return apiClient.generate(uiPrompt, options);
        }
      });

      setGeneratedUI(result.ui);
      const serverTime = result.timing?.totalSeconds ? ` | Server: ${result.timing.totalSeconds}s` : '';
      const usage = result.usage || { inputTokens: '?', outputTokens: '?' };
      addLog(`Generated UI (${usage.inputTokens} in / ${usage.outputTokens} out${serverTime})`, 'success');
    } catch (error) {
      if (error instanceof UIClientError) {
        const serverTime = error.timing?.totalSeconds ? ` after ${error.timing.totalSeconds}s` : '';
        addLog(`API Error${serverTime}: ${error.message}`, 'error');
      } else {
        addLog(`Network Error: ${error instanceof Error ? error.message : 'Failed to connect'}`, 'error');
      }
    } finally {
      setIsGeneratingUI(false);
    }
  };

  // Generate freeform UI (maximum flexibility) - using SDK client
  const handleGenerateFreeform = async () => {
    if (!freeformPrompt.trim()) return;

    // Use streaming mode if enabled
    if (useStreaming) {
      addLog(`Starting streaming generation (${MODELS[selectedModel].name})...`, 'info');
      setFreeformUI(null); // Clear previous UI
      generateStream({
        prompt: freeformPrompt,
        model: selectedModel,
        userBehavior: { colorScheme: darkMode ? 'dark' as const : 'light' as const, device: 'desktop' as const },
      });
      return;
    }

    // Non-streaming mode
    setIsGeneratingFreeform(true);

    try {
      const result = await withTiming(`Freeform UI Generation (${MODELS[selectedModel].name})`, async () => {
        return apiClient.generate(freeformPrompt, {
          userBehavior: { colorScheme: darkMode ? 'dark' : 'light' as const, device: 'desktop' as const },
          model: selectedModel,
        });
      });

      setFreeformUI(result.ui);
      const serverTime = result.timing?.totalSeconds ? ` | Server: ${result.timing.totalSeconds}s` : '';
      const usage = result.usage || { inputTokens: '?', outputTokens: '?' };
      addLog(`Generated freeform UI (${usage.inputTokens} in / ${usage.outputTokens} out${serverTime})`, 'success');
    } catch (error) {
      if (error instanceof UIClientError) {
        const serverTime = error.timing?.totalSeconds ? ` after ${error.timing.totalSeconds}s` : '';
        addLog(`API Error${serverTime}: ${error.message}`, 'error');
      } else {
        addLog(`Network Error: ${error instanceof Error ? error.message : 'Failed to connect'}`, 'error');
      }
    } finally {
      setIsGeneratingFreeform(false);
    }
  };

  // Get current preview content based on active tab
  const getPreviewContent = () => {
    try {
      if (activeTab === 'styles') {
        return renderPreview(SAMPLE_UI_WITH_TOKENS, handlers, activeNamespace);
      } else if (activeTab === 'ui') {
        const ui = generatedUI || SAMPLE_UI_WITH_TOKENS;
        return renderPreview(ui, handlers, useStyleTokens ? activeNamespace : null);
      } else {
        // Freeform tab
        if (!freeformUI || !freeformUI.tag) {
          return (
            <div className="text-center text-gray-400 py-12">
              <p className="text-lg mb-2">No UI Generated Yet</p>
              <p className="text-sm">Enter a prompt and click "Generate" to create freeform UI</p>
            </div>
          );
        }
        return renderPreview(freeformUI, handlers, null);
      }
    } catch (error) {
      console.error('[Render Error]', error);
      addLog(`Render error: ${error instanceof Error ? error.message : 'Unknown'}`, 'error');
      return (
        <div className="text-center text-red-500 py-12">
          <p className="text-lg mb-2">Render Error</p>
          <p className="text-sm">{error instanceof Error ? error.message : 'Unknown error'}</p>
        </div>
      );
    }
  };

  const getPreviewJSON = () => {
    if (activeTab === 'styles') return activeNamespace;
    if (activeTab === 'ui') return generatedUI || SAMPLE_UI_WITH_TOKENS;
    return freeformUI;
  };

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
        {/* Header */}
        <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center text-white font-bold">
                  M
                </div>
                <div>
                  <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                    M0rphic Style System
                  </h1>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Dynamic UI + Style Token Generation
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {/* Model Selector */}
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-500 dark:text-gray-400">Model:</label>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value as ModelId)}
                    className="px-2 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    {Object.entries(MODELS).map(([id, model]) => (
                      <option key={id} value={id}>
                        {model.name} ({model.speed})
                      </option>
                    ))}
                  </select>
                </div>
                {/* Dark Mode Toggle */}
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className="p-2 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                >
                  {darkMode ? '☀️' : '🌙'}
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Tab Navigation */}
        <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex gap-1">
              {[
                { id: 'styles' as TabType, label: '1. Define Styles', desc: 'Natural language → Tokens' },
                { id: 'ui' as TabType, label: '2. Generate UI', desc: 'With style tokens' },
                { id: 'freeform' as TabType, label: '3. Freeform', desc: 'Maximum flexibility' },
                { id: 'tests' as TabType, label: '4. Test Report', desc: 'SDK Quality Assurance' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
                >
                  <div>{tab.label}</div>
                  <div className="text-xs opacity-60">{tab.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <main className="max-w-7xl mx-auto px-4 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Panel - Controls */}
            <div className="space-y-4">
              {/* Tab 1: Style Definition */}
              {activeTab === 'styles' && (
                <>
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                      Define Style with Natural Language
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                      Describe your desired aesthetic in plain language. The AI will generate a complete
                      design token system with Tailwind CSS classes.
                    </p>
                    <textarea
                      value={stylePrompt}
                      onChange={(e) => setStylePrompt(e.target.value)}
                      placeholder="e.g., A cyberpunk neon style with dark backgrounds, glowing borders, and futuristic typography..."
                      className="w-full h-28 p-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-sm resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <button
                      onClick={handleGenerateStyle}
                      disabled={isGeneratingStyle || !stylePrompt.trim()}
                      className="mt-3 w-full py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all"
                    >
                      {isGeneratingStyle ? 'Generating Style Tokens...' : 'Generate Style Tokens'}
                    </button>
                  </div>

                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h3 className="font-medium text-gray-900 dark:text-white mb-3">
                      Or Select a Preset
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(STYLE_PRESETS).map(([id, preset]) => (
                        <button
                          key={id}
                          onClick={() => {
                            setSelectedPreset(id as keyof typeof STYLE_PRESETS);
                            setGeneratedNamespace(null);
                            addLog(`Selected preset: ${preset.name}`);
                          }}
                          className={`p-3 rounded-lg text-xs font-medium transition-all text-center ${
                            selectedPreset === id && !generatedNamespace
                              ? 'bg-purple-500 text-white shadow-md'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                          }`}
                        >
                          <div className="font-semibold">{preset.name}</div>
                          <div className="opacity-60 mt-1">{preset.description}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Token List */}
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-medium text-gray-900 dark:text-white">
                        Active Tokens ({Object.keys(activeNamespace.tokens).length})
                      </h3>
                      {generatedNamespace && (
                        <span className="text-xs px-2 py-1 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                          AI Generated
                        </span>
                      )}
                    </div>
                    <div className="space-y-2 max-h-48 overflow-auto">
                      {Object.entries(activeNamespace.tokens).map(([name, token]) => (
                        <div key={name} className="flex items-start gap-2 p-2 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                          <code className="text-xs font-mono text-purple-600 dark:text-purple-400 shrink-0">
                            ${name}
                          </code>
                          <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {(token as { classes: string }).classes}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Tab 2: UI Generation with Tokens */}
              {activeTab === 'ui' && (
                <>
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                      Generate UI Components
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                      Describe the UI you want to create. When style tokens are enabled, the generated
                      UI will use your defined style system for consistent styling.
                    </p>
                    <textarea
                      value={uiPrompt}
                      onChange={(e) => setUIPrompt(e.target.value)}
                      placeholder="e.g., Create a user profile card with avatar, name, email, and edit button..."
                      className="w-full h-24 p-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-sm resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <div className="flex items-center gap-3 mt-3">
                      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          checked={useStyleTokens}
                          onChange={(e) => setUseStyleTokens(e.target.checked)}
                          className="rounded border-gray-300 text-blue-500 focus:ring-blue-500"
                        />
                        Use style tokens
                      </label>
                    </div>
                    <button
                      onClick={handleGenerateUI}
                      disabled={isGeneratingUI || !uiPrompt.trim()}
                      className="mt-3 w-full py-2.5 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all"
                    >
                      {isGeneratingUI ? 'Generating UI...' : 'Generate UI'}
                    </button>
                  </div>

                  <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-5">
                    <h3 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
                      How Token References Work
                    </h3>
                    <p className="text-sm text-blue-700 dark:text-blue-300 mb-3">
                      When style tokens are enabled, the AI uses <code className="bg-blue-100 dark:bg-blue-800 px-1 rounded">$tokenName</code> syntax
                      in className. These are resolved to actual Tailwind classes at render time.
                    </p>
                    <div className="bg-white/50 dark:bg-gray-800/50 rounded-lg p-3 font-mono text-xs">
                      <div className="text-gray-500">// Generated JSX:</div>
                      <div className="text-blue-600 dark:text-blue-400">className: "$card $buttonPrimary"</div>
                      <div className="text-gray-500 mt-2">// Resolved to:</div>
                      <div className="text-green-600 dark:text-green-400">{activeNamespace.tokens.card?.classes.substring(0, 40)}...</div>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 3: Freeform Generation */}
              {activeTab === 'freeform' && (
                <>
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                      Freeform UI Generation
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                      Maximum flexibility mode. The AI generates complete UI with inline Tailwind classes,
                      without style token constraints. Best for unique, one-off designs.
                    </p>
                    <textarea
                      value={freeformPrompt}
                      onChange={(e) => setFreeformPrompt(e.target.value)}
                      placeholder="Describe any UI you want to create..."
                      className="w-full h-28 p-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-sm resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                    />

                    {/* Streaming Toggle */}
                    <div className="mt-3 flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useStreaming}
                          onChange={(e) => setUseStreaming(e.target.checked)}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                        <span className="text-sm text-gray-700 dark:text-gray-300">
                          Streaming Mode
                        </span>
                        <span className="text-xs px-2 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-full">
                          Progressive Loading
                        </span>
                      </label>
                      {isStreaming && (
                        <button
                          onClick={abortStream}
                          className="text-sm text-red-600 hover:text-red-700 dark:text-red-400"
                        >
                          Cancel
                        </button>
                      )}
                    </div>

                    <button
                      onClick={handleGenerateFreeform}
                      disabled={isGeneratingFreeform || isStreaming || !freeformPrompt.trim()}
                      className="mt-3 w-full py-2.5 bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all"
                    >
                      {isStreaming ? (
                        <span className="flex items-center justify-center gap-2">
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Streaming UI...
                        </span>
                      ) : isGeneratingFreeform ? (
                        'Generating...'
                      ) : (
                        useStreaming ? 'Generate with Streaming' : 'Generate Freeform UI'
                      )}
                    </button>
                  </div>

                  {/* Streaming Progress Indicator */}
                  {isStreaming && (
                    <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        </div>
                        <div>
                          <h3 className="font-medium text-blue-900 dark:text-blue-100">
                            Streaming in Progress
                          </h3>
                          <p className="text-sm text-blue-700 dark:text-blue-300">
                            UI is being generated progressively. Watch the preview update in real-time!
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-5">
                    <h3 className="font-medium text-amber-900 dark:text-amber-100 mb-2">
                      Discussion: Maximum Flexibility Approach
                    </h3>
                    <div className="text-sm text-amber-700 dark:text-amber-300 space-y-2">
                      <p>
                        <strong>Question:</strong> How can we allow maximum flexibility for UI not in the template library?
                      </p>
                      <p>
                        <strong>Current Solution:</strong> Direct Tailwind class generation via Claude Tool Use.
                        The AI has full access to Tailwind's utility classes while remaining within our
                        safe JSX schema (tag whitelist, handler references, no arbitrary code).
                      </p>
                      <p>
                        <strong>Trade-offs:</strong>
                      </p>
                      <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>Pro: Unlimited styling flexibility</li>
                        <li>Pro: No pre-defined templates needed</li>
                        <li>Con: Less consistent than token-based approach</li>
                        <li>Con: May produce different styles across generations</li>
                      </ul>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 4: Test Report */}
              {activeTab === 'tests' && testReport && (
                <>
                  {/* Summary Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm">
                      <div className="text-3xl font-bold text-green-500">{testReport.summary.passedTests}</div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">Tests Passed</div>
                    </div>
                    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm">
                      <div className="text-3xl font-bold text-blue-500">{testReport.summary.testSuites}</div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">Test Suites</div>
                    </div>
                  </div>

                  {/* Coverage Overview */}
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                      Coverage Overview
                    </h2>
                    <div className="space-y-3">
                      {Object.entries(testReport.coverage).map(([key, data]) => (
                        <div key={key}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600 dark:text-gray-300 capitalize">{key}</span>
                            <span className={`font-medium ${data.percentage >= 99.5 ? 'text-green-500' : data.percentage >= 90 ? 'text-yellow-500' : 'text-red-500'}`}>
                              {data.percentage}%
                            </span>
                          </div>
                          <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${data.percentage >= 99.5 ? 'bg-green-500' : data.percentage >= 90 ? 'bg-yellow-500' : 'bg-red-500'}`}
                              style={{ width: `${data.percentage}%` }}
                            />
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5">
                            {data.covered} / {data.total}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Security Tests */}
                  <div className="bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-900/20 dark:to-orange-900/20 rounded-xl p-5 shadow-sm">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="text-xl">🛡️</span>
                      <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        Security Tests
                      </h2>
                      <span className="text-xs px-2 py-0.5 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded-full">
                        {testReport.securityTests.total} tests
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      {testReport.securityTests.categories.map((cat) => (
                        <div key={cat.name} className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-medium text-gray-800 dark:text-gray-200">{cat.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-green-500 text-white rounded-full">
                              {cat.tests} passed
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {cat.items.slice(0, 4).map((item) => (
                              <span key={item} className="text-xs px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded">
                                {item}
                              </span>
                            ))}
                            {cat.items.length > 4 && (
                              <span className="text-xs px-2 py-0.5 bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400 rounded">
                                +{cat.items.length - 4} more
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* File Coverage */}
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                      File Coverage
                    </h2>
                    <div className="space-y-2">
                      {testReport.files.map((file) => (
                        <div key={file.name} className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <code className="text-sm font-mono text-blue-600 dark:text-blue-400">{file.name}</code>
                            <span className="text-xs text-gray-500">{file.tests} tests</span>
                          </div>
                          <div className="grid grid-cols-4 gap-2 text-xs">
                            <div className="text-center">
                              <div className={`font-medium ${file.statements === 100 ? 'text-green-500' : 'text-yellow-500'}`}>
                                {file.statements}%
                              </div>
                              <div className="text-gray-400">Stmts</div>
                            </div>
                            <div className="text-center">
                              <div className={`font-medium ${file.branches === 100 ? 'text-green-500' : 'text-yellow-500'}`}>
                                {file.branches}%
                              </div>
                              <div className="text-gray-400">Branch</div>
                            </div>
                            <div className="text-center">
                              <div className={`font-medium ${file.functions === 100 ? 'text-green-500' : 'text-yellow-500'}`}>
                                {file.functions}%
                              </div>
                              <div className="text-gray-400">Funcs</div>
                            </div>
                            <div className="text-center">
                              <div className={`font-medium ${file.lines === 100 ? 'text-green-500' : 'text-yellow-500'}`}>
                                {file.lines}%
                              </div>
                              <div className="text-gray-400">Lines</div>
                            </div>
                          </div>
                          {file.uncovered && file.uncovered.length > 0 && (
                            <div className="mt-2 text-xs text-gray-500">
                              Uncovered: {file.uncovered.join(', ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'tests' && !testReport && (
                <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                  <div className="text-center py-8">
                    <div className="animate-pulse">
                      <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mx-auto mb-4" />
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2 mx-auto" />
                    </div>
                  </div>
                </div>
              )}

              {/* Event Logs - Developer Integration Guide (hide on tests tab) */}
              {activeTab !== 'tests' && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="font-medium text-gray-900 dark:text-white flex items-center gap-2">
                      <span className="text-lg">🎯</span>
                      Event Logs
                      <span className="text-xs font-normal px-2 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded">
                        Developer
                      </span>
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Click UI elements to see handler events, API endpoints, and payload examples
                    </p>
                  </div>
                  <button onClick={() => setLogs([])} className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                    Clear
                  </button>
                </div>
                <div className="h-48 overflow-auto bg-gray-50 dark:bg-gray-900 rounded-lg p-2 font-mono text-xs space-y-0.5">
                  {logs.length === 0 ? (
                    <div className="text-gray-400 p-2">
                      <p className="mb-2">No events yet. Try:</p>
                      <ul className="list-disc list-inside space-y-1 text-gray-500">
                        <li>Click "Send" or "Receive" buttons in the preview</li>
                        <li>Submit a form in the generated UI</li>
                        <li>Generate UI to see timing logs</li>
                      </ul>
                      <p className="mt-3 text-gray-400">
                        Open browser DevTools Console for detailed integration examples
                      </p>
                    </div>
                  ) : (
                    logs.map((log, i) => (
                      <div
                        key={i}
                        className={`flex items-start gap-1 py-0.5 ${
                          log.message.startsWith('  →')
                            ? 'pl-4 text-gray-500 dark:text-gray-500'
                            : log.type === 'timing'
                            ? 'text-blue-600 dark:text-blue-400 font-semibold'
                            : log.type === 'success'
                            ? 'text-green-600 dark:text-green-400'
                            : log.type === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : log.message.includes('[handle')
                            ? 'text-purple-600 dark:text-purple-400 font-medium mt-1'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        {!log.message.startsWith('  →') && (
                          <span className="shrink-0">{log.prefix}</span>
                        )}
                        <span className="text-gray-400 shrink-0">[{log.time}]</span>
                        <span className="break-all">{log.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              )}
            </div>

            {/* Right Panel - Preview */}
            <div className="space-y-4">
              {/* Test Report Right Panel */}
              {activeTab === 'tests' && testReport ? (
                <>
                  {/* Test Suites Detail */}
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                      Test Suites
                    </h2>
                    <div className="space-y-4 max-h-[500px] overflow-auto">
                      {testReport.testSuites.map((suite) => (
                        <div key={suite.file} className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                          <div className="bg-gray-50 dark:bg-gray-700 px-4 py-2 flex items-center justify-between">
                            <code className="text-sm font-mono text-purple-600 dark:text-purple-400">
                              {suite.file}
                            </code>
                            <span className="text-xs px-2 py-0.5 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded-full">
                              {suite.tests} tests
                            </span>
                          </div>
                          <div className="p-3 space-y-1">
                            {suite.groups.map((group) => (
                              <div key={group.name} className="flex items-center justify-between text-sm py-1 px-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded">
                                <span className="text-gray-600 dark:text-gray-300 truncate flex-1">{group.name}</span>
                                <span className="text-xs text-gray-400 ml-2 shrink-0">{group.tests}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Test Report Info */}
                  <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-xl p-5">
                    <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                      Quality Assurance
                    </h3>
                    <div className="text-sm text-gray-600 dark:text-gray-300 space-y-2">
                      <p><strong>Total Tests:</strong> {testReport.summary.totalTests} (100% passing)</p>
                      <p><strong>Coverage:</strong> {testReport.coverage.statements.percentage}% statements</p>
                      <p><strong>Security Tests:</strong> {testReport.securityTests.total} XSS prevention tests</p>
                      <p><strong>Duration:</strong> {testReport.summary.duration}</p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        Live Preview
                      </h2>
                      <button
                        onClick={() => setShowJSON(!showJSON)}
                        className="text-xs px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-600"
                      >
                        {showJSON ? 'Hide' : 'Show'} JSON
                      </button>
                    </div>

                    {/* Preview Background based on style */}
                    <div className={`min-h-[400px] max-h-[600px] overflow-auto rounded-lg p-4 ${
                      activeTab === 'styles' && activeNamespace.id === 'glassmorphism'
                        ? 'bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400'
                        : activeTab === 'styles' && activeNamespace.id === 'brutalist'
                        ? 'bg-yellow-200'
                        : 'bg-gray-100 dark:bg-gray-900'
                    }`}>
                      {(isGeneratingStyle || isGeneratingUI || isGeneratingFreeform) ? (
                        <div className="animate-pulse space-y-4 w-full max-w-md mx-auto">
                          <div className="h-8 bg-white/30 rounded-lg w-3/4" />
                          <div className="h-4 bg-white/30 rounded-lg w-1/2" />
                          <div className="h-32 bg-white/30 rounded-xl" />
                        </div>
                      ) : (
                        <div className={`w-full ${activeTab === 'freeform' ? '' : 'max-w-md mx-auto'}`}>
                          {getPreviewContent()}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Debug: Show freeformUI state */}
              {activeTab === 'freeform' && freeformUI && (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-xl p-4 shadow-sm">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-medium text-yellow-800 dark:text-yellow-200 text-sm">
                      Debug: freeformUI state
                    </h3>
                    <div className="text-xs text-yellow-600 dark:text-yellow-400 space-y-1">
                      <div>Type: {typeof freeformUI} | Is Object: {String(typeof freeformUI === 'object' && freeformUI !== null)}</div>
                      <div>Root tag: "{freeformUI.tag || '(undefined)'}" | Children: {Array.isArray(freeformUI.children) ? freeformUI.children.length + ' items' : typeof freeformUI.children}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* JSON View */}
              {showJSON && activeTab !== 'tests' && (
                <div className="bg-white dark:bg-gray-800 rounded-xl p-5 shadow-sm">
                  <h3 className="font-medium text-gray-900 dark:text-white mb-3">
                    {activeTab === 'styles' ? 'Style Namespace' : 'JSX Element'} Structure
                  </h3>
                  <pre className="p-3 bg-gray-900 text-green-400 rounded-lg text-xs overflow-auto max-h-64">
                    {JSON.stringify(getPreviewJSON(), null, 2)}
                  </pre>
                </div>
              )}

              {/* Architecture Info */}
              {activeTab !== 'tests' && (
                <div className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-700 rounded-xl p-5">
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                    Architecture
                  </h3>
                  <div className="text-sm text-gray-600 dark:text-gray-300 space-y-1">
                    <p><strong>1. Style Definition:</strong> Natural language → Style tokens (Tailwind classes)</p>
                    <p><strong>2. Token-based UI:</strong> AI uses $tokenName → Consistent styling</p>
                    <p><strong>3. Freeform UI:</strong> Direct Tailwind → Maximum flexibility</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        <footer className="mt-8 py-4 border-t border-gray-200 dark:border-gray-700">
          <div className="max-w-7xl mx-auto px-4 text-center text-xs text-gray-500">
            M0rphic SDK Demo • Style Tokens + Dynamic UI Generation
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
