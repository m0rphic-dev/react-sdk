/**
 * Personalization Example
 *
 * Demonstrates behavior-based UI personalization
 */

'use client';

import React, { useEffect, useState } from 'react';
import {
  AdaptiveUIProvider,
  useBehaviorTracking,
  useGeneratedUI,
} from '@m0rphic/jsx-render/react';
import type { UserBehaviorProfile } from '@m0rphic/jsx-render';

// ============================================================================
// Personalized Dashboard
// ============================================================================

function PersonalizedDashboard() {
  const { profile, trackFeature, trackPageView, updatePreferences } = useBehaviorTracking({
    userId: 'user-456',
    autoTrack: true,
    onProfileUpdate: (p) => console.log('Profile updated:', p),
  });

  // Track page view on mount
  useEffect(() => {
    trackPageView('/dashboard');
  }, [trackPageView]);

  // Generate personalized UI based on behavior
  const { ui, isLoading, regenerate } = useGeneratedUI({
    prompt: generatePersonalizedPrompt(profile),
    userBehavior: profile,
    generateOptions: {
      temperature: 0.7,
      availableHandlers: ['handleQuickAction', 'handleNavigation', 'handleSettings'],
    },
    renderOptions: {
      handlers: {
        handleQuickAction: (action: string) => {
          trackFeature(`quick-action:${action}`);
          console.log('Quick action:', action);
        },
        handleNavigation: (path: string) => {
          trackPageView(path);
          console.log('Navigate to:', path);
        },
        handleSettings: () => {
          console.log('Open settings');
        },
      },
    },
  });

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900">
      {/* Preference Controls */}
      <div className="bg-white dark:bg-gray-800 border-b p-4">
        <div className="container mx-auto flex items-center gap-4">
          <span className="text-sm font-medium">Preferences:</span>

          {/* Color Scheme Toggle */}
          <button
            onClick={() =>
              updatePreferences({
                colorScheme: profile.preferences.colorScheme === 'dark' ? 'light' : 'dark',
              })
            }
            className="px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
          >
            {profile.preferences.colorScheme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>

          {/* Font Size */}
          <select
            value={profile.preferences.fontSize}
            onChange={(e) =>
              updatePreferences({
                fontSize: e.target.value as 'small' | 'medium' | 'large',
              })
            }
            className="px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
          >
            <option value="small">Small Text</option>
            <option value="medium">Medium Text</option>
            <option value="large">Large Text</option>
          </select>

          {/* Regenerate Button */}
          <button
            onClick={regenerate}
            className="ml-auto px-4 py-1 bg-blue-500 text-white rounded text-sm"
          >
            Regenerate UI
          </button>
        </div>
      </div>

      {/* Generated Content */}
      <main className="container mx-auto px-4 py-8">
        {isLoading ? (
          <LoadingSkeleton />
        ) : (
          <div className={getFontSizeClass(profile.preferences.fontSize)}>{ui}</div>
        )}
      </main>

      {/* Behavior Debug Panel */}
      <BehaviorDebugPanel profile={profile} />
    </div>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

function generatePersonalizedPrompt(profile: UserBehaviorProfile): string {
  const parts = ['Create a personalized dashboard with:'];

  // Device-specific layout
  if (profile.patterns.primaryDevice === 'mobile') {
    parts.push('- Mobile-first single column layout');
    parts.push('- Large touch-friendly buttons (min 44px)');
    parts.push('- Bottom navigation bar');
  } else {
    parts.push('- Multi-column grid layout for desktop');
    parts.push('- Sidebar navigation');
    parts.push('- Hover states for interactivity');
  }

  // Feature prominence based on usage
  const topFeatures = profile.featureUsage.topFeatures.slice(0, 3);
  if (topFeatures.length > 0) {
    parts.push('- Quick access section for most used features:');
    topFeatures.forEach((f) => {
      parts.push(`  - ${f.featureId} (used ${f.usageCount} times)`);
    });
  }

  // Color scheme
  if (profile.preferences.colorScheme === 'dark') {
    parts.push('- Dark theme with gray-900 background and light text');
  } else {
    parts.push('- Light theme with white background and dark text');
  }

  // Accessibility
  if (profile.preferences.reducedMotion) {
    parts.push('- No animations or transitions');
  }

  // Font size
  if (profile.preferences.fontSize === 'large') {
    parts.push('- Larger text sizes (base text-lg, headings text-2xl+)');
  }

  parts.push('');
  parts.push('Include: stats cards, recent activity list, and action buttons.');

  return parts.join('\n');
}

function getFontSizeClass(size: 'small' | 'medium' | 'large'): string {
  switch (size) {
    case 'small':
      return 'text-sm';
    case 'large':
      return 'text-lg';
    default:
      return 'text-base';
  }
}

function LoadingSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-32 bg-gray-200 dark:bg-gray-700 rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
        <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
        <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
      </div>
      <div className="h-64 bg-gray-200 dark:bg-gray-700 rounded-xl" />
    </div>
  );
}

// ============================================================================
// Debug Panel
// ============================================================================

function BehaviorDebugPanel({ profile }: { profile: UserBehaviorProfile }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="fixed bottom-4 right-4">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="px-4 py-2 bg-gray-900 text-white rounded-lg shadow-lg"
      >
        {isOpen ? 'Hide' : 'Show'} Behavior Data
      </button>

      {isOpen && (
        <div className="absolute bottom-12 right-0 w-96 max-h-96 overflow-auto bg-white dark:bg-gray-800 rounded-lg shadow-xl border p-4">
          <h3 className="font-bold mb-2">User Behavior Profile</h3>
          <pre className="text-xs overflow-auto">
            {JSON.stringify(profile, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// App Wrapper
// ============================================================================

export default function PersonalizationExample() {
  return (
    <AdaptiveUIProvider userId="user-456" enableTracking={true}>
      <PersonalizedDashboard />
    </AdaptiveUIProvider>
  );
}
