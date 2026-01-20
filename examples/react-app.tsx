/**
 * React App Example
 *
 * Complete example of using jsx-render in a React application
 */

'use client';

import React, { useState } from 'react';
import {
  AdaptiveUIProvider,
  GeneratedUI,
  JSXRenderer,
  Tracked,
  useAdaptiveUI,
  useBehaviorTracking,
  useGeneratedUI,
} from '@m0rphic/jsx-render/react';
import type { JSXElement, HandlerMap } from '@m0rphic/jsx-render';

// ============================================================================
// Example 1: Basic Provider Setup
// ============================================================================

function App() {
  // Define handlers that will be available to generated UI
  const handlers: HandlerMap = {
    handleLogin: () => {
      console.log('Login clicked');
      // Your login logic here
    },
    handleSignup: () => {
      console.log('Signup clicked');
      // Your signup logic here
    },
    handleSubmit: (e: React.FormEvent) => {
      e.preventDefault();
      console.log('Form submitted');
    },
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      console.log('Input changed:', e.target.value);
    },
  };

  return (
    <AdaptiveUIProvider
      userId="user-123"
      handlers={handlers}
      enableTracking={true}
      generateOptions={{
        model: 'claude-sonnet-4-20250514',
        designSystem: {
          colors: {
            primary: 'blue-500',
            secondary: 'gray-600',
          },
          borderRadius: 'lg',
        },
      }}
    >
      <div className="min-h-screen bg-gray-50">
        <Header />
        <MainContent />
        <Footer />
      </div>
    </AdaptiveUIProvider>
  );
}

// ============================================================================
// Example 2: Using GeneratedUI Component
// ============================================================================

function Header() {
  return (
    <GeneratedUI
      prompt="Create a modern navigation header for a crypto wallet app called M0rphic. Include logo placeholder, navigation links (Dashboard, Wallet, Settings), and a Connect Wallet button."
      personalized={true}
      cacheKey="header-nav"
      loading={<HeaderSkeleton />}
      className="sticky top-0 z-50"
    />
  );
}

function HeaderSkeleton() {
  return (
    <div className="h-16 bg-white border-b animate-pulse">
      <div className="container mx-auto px-4 h-full flex items-center justify-between">
        <div className="w-32 h-8 bg-gray-200 rounded" />
        <div className="flex gap-4">
          <div className="w-20 h-8 bg-gray-200 rounded" />
          <div className="w-20 h-8 bg-gray-200 rounded" />
          <div className="w-20 h-8 bg-gray-200 rounded" />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Example 3: Using useGeneratedUI Hook
// ============================================================================

function MainContent() {
  const { profile } = useAdaptiveUI();

  const { ui, isLoading, error, regenerate } = useGeneratedUI({
    prompt: `Create a dashboard layout for a crypto wallet with:
      - Balance card showing total value
      - Quick action buttons (Send, Receive, Swap)
      - Recent transactions list (3 items)
      - Asset allocation chart placeholder
      Make it responsive and modern.`,
    userBehavior: profile || undefined,
    renderOptions: {
      handlers: {
        handleSend: () => console.log('Send clicked'),
        handleReceive: () => console.log('Receive clicked'),
        handleSwap: () => console.log('Swap clicked'),
      },
    },
    cacheKey: 'dashboard-main',
  });

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-6">
          <div className="h-48 bg-gray-200 rounded-xl" />
          <div className="grid grid-cols-3 gap-4">
            <div className="h-24 bg-gray-200 rounded-xl" />
            <div className="h-24 bg-gray-200 rounded-xl" />
            <div className="h-24 bg-gray-200 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="p-6 bg-red-50 border border-red-200 rounded-xl">
          <h2 className="text-lg font-semibold text-red-800">Error Loading Dashboard</h2>
          <p className="text-red-600 mt-2">{error.message}</p>
          <button
            onClick={regenerate}
            className="mt-4 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return <main className="container mx-auto px-4 py-8">{ui}</main>;
}

// ============================================================================
// Example 4: Using JSXRenderer Directly
// ============================================================================

function Footer() {
  // Pre-defined JSX element (could come from an API or database)
  const footerElement: JSXElement = {
    tag: 'footer',
    className: 'bg-gray-900 text-white py-12',
    children: {
      tag: 'div',
      className: 'container mx-auto px-4',
      children: [
        {
          tag: 'div',
          className: 'grid grid-cols-1 md:grid-cols-4 gap-8',
          children: [
            {
              tag: 'div',
              children: [
                {
                  tag: 'h3',
                  className: 'text-lg font-bold mb-4',
                  children: 'M0rphic',
                },
                {
                  tag: 'p',
                  className: 'text-gray-400',
                  children: 'Next-generation crypto wallet with adaptive UI.',
                },
              ],
            },
            {
              tag: 'div',
              children: [
                {
                  tag: 'h4',
                  className: 'font-semibold mb-4',
                  children: 'Product',
                },
                {
                  tag: 'ul',
                  className: 'space-y-2 text-gray-400',
                  children: [
                    { tag: 'li', children: 'Features' },
                    { tag: 'li', children: 'Security' },
                    { tag: 'li', children: 'Pricing' },
                  ],
                },
              ],
            },
          ],
        },
        {
          tag: 'div',
          className: 'mt-8 pt-8 border-t border-gray-800 text-center text-gray-500',
          children: '© 2024 M0rphic. All rights reserved.',
        },
      ],
    },
  };

  return <JSXRenderer element={footerElement} />;
}

// ============================================================================
// Example 5: Using Behavior Tracking
// ============================================================================

function TrackedFeatureCard() {
  const { trackFeature, trackClick } = useBehaviorTracking({
    userId: 'user-123',
    autoTrack: true,
  });

  return (
    <Tracked featureId="feature-card" trackClicks={true} trackVisibility={true}>
      <div className="p-6 bg-white rounded-xl shadow-lg">
        <h3 className="text-xl font-bold">Premium Feature</h3>
        <p className="text-gray-600 mt-2">Unlock advanced trading capabilities.</p>
        <button
          onClick={() => {
            trackClick('upgrade-button');
            trackFeature('premium-upgrade-attempted');
          }}
          className="mt-4 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-lg"
        >
          Upgrade Now
        </button>
      </div>
    </Tracked>
  );
}

// ============================================================================
// Example 6: A/B Testing with Variants
// ============================================================================

function ABTestExample() {
  const [variant, setVariant] = useState<'A' | 'B'>('A');

  const variantA: JSXElement = {
    tag: 'button',
    className: 'px-6 py-3 bg-blue-500 text-white rounded-lg font-semibold',
    handlers: { onClick: 'handleCTA' },
    children: 'Get Started Free',
  };

  const variantB: JSXElement = {
    tag: 'button',
    className:
      'px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-full font-bold shadow-lg',
    handlers: { onClick: 'handleCTA' },
    children: '🚀 Start Your Journey',
  };

  return (
    <div className="p-8">
      <div className="mb-4 space-x-4">
        <button
          onClick={() => setVariant('A')}
          className={`px-4 py-2 rounded ${variant === 'A' ? 'bg-gray-900 text-white' : 'bg-gray-200'}`}
        >
          Variant A
        </button>
        <button
          onClick={() => setVariant('B')}
          className={`px-4 py-2 rounded ${variant === 'B' ? 'bg-gray-900 text-white' : 'bg-gray-200'}`}
        >
          Variant B
        </button>
      </div>

      <JSXRenderer
        element={variant === 'A' ? variantA : variantB}
        handlers={{
          handleCTA: () => console.log(`CTA clicked (Variant ${variant})`),
        }}
      />
    </div>
  );
}

export default App;
