/**
 * M0rphic Demo Server
 *
 * Uses @m0rphic/jsx-render/server for AI-powered UI generation.
 * This demonstrates how to integrate the SDK into a backend.
 */

import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import {
  createUIGenerator,
  createGenerateHandler,
  createStreamHandler,
} from '@m0rphic/jsx-render/server';

// Load environment variables
config();

const app = express();
app.use(cors());
app.use(express.json());

// ============================================================================
// Create UI Generator
// ============================================================================

const generator = createUIGenerator({
  apiKey: process.env.VITE_ANTHROPIC_API_KEY,
  defaultModel: 'claude-haiku-4-5-20251001',
});

// ============================================================================
// API Endpoints
// ============================================================================

/**
 * POST /api/generate
 * Generate UI (non-streaming)
 */
app.post('/api/generate', async (req, res) => {
  const startTime = Date.now();
  try {
    const { prompt, userBehavior, model, styleNamespace } = req.body;

    console.log(`\n📝 Generating UI for: "${prompt}"`);
    console.log(`🤖 Model: ${model || 'default'}`);
    console.log(`⏱️  Request started at: ${new Date().toISOString()}`);

    const result = await generator.generateUI({
      prompt,
      model,
      userBehavior,
      styleNamespace,
    });

    console.log('✅ UI generated successfully');
    console.log(`   Tokens: ${result.usage.inputTokens} in / ${result.usage.outputTokens} out`);
    console.log(`⏱️  Total time: ${(result.timing.totalMs / 1000).toFixed(2)}s`);

    res.json({
      success: true,
      ui: result.ui,
      model: result.model,
      usage: result.usage,
      timing: result.timing,
    });
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`❌ Error after ${(elapsed / 1000).toFixed(2)}s:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timing: {
        totalMs: elapsed,
        totalSeconds: elapsed / 1000,
      },
    });
  }
});

/**
 * POST /api/generate-stream
 * Generate UI with JSONL streaming
 *
 * Returns a stream of JSONL patches:
 * - { "op": "init", "value": {...} } - Initial/updated UI
 * - { "op": "done", "usage": {...} } - Generation complete
 * - { "op": "error", "message": "..." } - Error occurred
 */
app.post('/api/generate-stream', async (req, res) => {
  const { prompt, userBehavior, model, styleNamespace } = req.body;
  const startTime = Date.now();
  let firstChunkTime = null;
  let chunkCount = 0;

  console.log(`\n📝 Streaming UI for: "${prompt}"`);
  console.log(`🤖 Model: ${model || 'default'}`);
  console.log(`⏱️  Request started at: ${new Date().toISOString()}`);

  // Set headers for streaming
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Transfer-Encoding', 'chunked');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // Create stream
  const stream = generator.streamUI({
    prompt,
    model,
    userBehavior,
    styleNamespace,
  });

  // Pipe stream to response
  const reader = stream.getReader();
  const decoder = new TextDecoder();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      res.write(chunk);
      chunkCount++;

      // Track first chunk time (time to first byte from Claude)
      if (!firstChunkTime) {
        firstChunkTime = Date.now();
        console.log(`⚡ First chunk received: ${((firstChunkTime - startTime) / 1000).toFixed(2)}s (TTFB)`);
      }

      // Log progress
      try {
        const lines = chunk.trim().split('\n');
        for (const line of lines) {
          if (line) {
            const patch = JSON.parse(line);
            if (patch.op === 'init') {
              console.log(`   📦 UI update #${chunkCount}`);
            } else if (patch.op === 'done') {
              const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
              const genTime = firstChunkTime ? ((Date.now() - firstChunkTime) / 1000).toFixed(2) : '?';
              console.log('✅ Streaming complete');
              console.log(`   ⏱️  Total: ${totalTime}s (TTFB: ${((firstChunkTime - startTime) / 1000).toFixed(2)}s + Generation: ${genTime}s)`);
              if (patch.usage) {
                const tokensPerSec = (patch.usage.outputTokens / parseFloat(genTime)).toFixed(0);
                console.log(`   📊 Tokens: ${patch.usage.inputTokens} in / ${patch.usage.outputTokens} out (~${tokensPerSec} tokens/s)`);
              }
            } else if (patch.op === 'error') {
              console.error('❌ Stream error:', patch.message);
            }
          }
        }
      } catch {
        // Ignore parse errors for logging
      }
    }
  } finally {
    res.end();
  }
});

/**
 * POST /api/generate-style
 * Generate style tokens
 */
app.post('/api/generate-style', async (req, res) => {
  const startTime = Date.now();
  try {
    const { prompt, colorScheme, model } = req.body;

    console.log(`\n🎨 Generating style tokens for: "${prompt}"`);
    console.log(`🤖 Model: ${model || 'default'}`);
    console.log(`⏱️  Request started at: ${new Date().toISOString()}`);

    const result = await generator.generateStyle(prompt, {
      colorScheme,
      model,
    });

    const elapsed = Date.now() - startTime;
    console.log('✅ Style tokens generated successfully');
    console.log(`   Tokens: ${Object.keys(result.namespace.tokens).length}`);
    console.log(`   Usage: ${result.usage.inputTokens} in / ${result.usage.outputTokens} out`);
    console.log(`⏱️  Total time: ${(elapsed / 1000).toFixed(2)}s`);

    res.json({
      success: true,
      namespace: result.namespace,
      usage: result.usage,
      timing: {
        totalMs: elapsed,
        totalSeconds: elapsed / 1000,
      },
    });
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`❌ Error after ${(elapsed / 1000).toFixed(2)}s:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timing: {
        totalMs: elapsed,
        totalSeconds: elapsed / 1000,
      },
    });
  }
});

/**
 * POST /api/generate-with-styles
 * Generate UI using style tokens
 */
app.post('/api/generate-with-styles', async (req, res) => {
  const startTime = Date.now();
  try {
    const { prompt, styleNamespace, userBehavior, model } = req.body;

    console.log(`\n📝 Generating UI with styles for: "${prompt}"`);
    console.log(`🤖 Model: ${model || 'default'}`);
    console.log(`⏱️  Request started at: ${new Date().toISOString()}`);

    const result = await generator.generateUI({
      prompt,
      model,
      userBehavior,
      styleNamespace,
    });

    console.log('✅ UI generated with style tokens');
    console.log(`   Tokens: ${result.usage.inputTokens} in / ${result.usage.outputTokens} out`);
    console.log(`⏱️  Total time: ${(result.timing.totalMs / 1000).toFixed(2)}s`);

    res.json({
      success: true,
      ui: result.ui,
      model: result.model,
      usage: result.usage,
      timing: result.timing,
    });
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error(`❌ Error after ${(elapsed / 1000).toFixed(2)}s:`, error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timing: {
        totalMs: elapsed,
        totalSeconds: elapsed / 1000,
      },
    });
  }
});

// ============================================================================
// Utility Endpoints
// ============================================================================

/**
 * GET /api/health
 * Health check
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '2.0.0',
    features: ['streaming', 'style-tokens'],
  });
});

// ============================================================================
// Start Server
// ============================================================================

const PORT = 3021;
app.listen(PORT, () => {
  console.log(`\n🚀 M0rphic API Server running on http://localhost:${PORT}`);
  console.log('');
  console.log('   Endpoints:');
  console.log('   POST /api/generate         - Generate UI (non-streaming)');
  console.log('   POST /api/generate-stream  - Generate UI (JSONL streaming)');
  console.log('   POST /api/generate-style   - Generate style tokens');
  console.log('   POST /api/generate-with-styles - Generate UI with style tokens');
  console.log('   GET  /api/health           - Health check');
  console.log('');
});
