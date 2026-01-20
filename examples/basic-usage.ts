/**
 * Basic Usage Example
 *
 * Demonstrates core functionality without React
 */

import { generateUI, renderJSX, validateElement } from '@m0rphic/jsx-render';

async function main() {
  console.log('🚀 Generating UI with Claude...\n');

  // Generate a simple form
  const result = await generateUI(
    `Create a contact form with:
    - Name input (required)
    - Email input (required)
    - Message textarea
    - Submit button
    Use a clean, modern style with Tailwind CSS.`
  );

  console.log('📦 Generated JSX Element:');
  console.log(JSON.stringify(result.ui, null, 2));

  console.log('\n📊 Token Usage:');
  console.log(`  Input: ${result.usage.inputTokens}`);
  console.log(`  Output: ${result.usage.outputTokens}`);

  // Validate the generated element
  const validation = validateElement(result.ui);

  console.log('\n✅ Validation Result:');
  console.log(`  Valid: ${validation.valid}`);

  if (validation.errors.length > 0) {
    console.log('  Errors:');
    validation.errors.forEach((e) => console.log(`    - ${e.message}`));
  }

  if (validation.warnings.length > 0) {
    console.log('  Warnings:');
    validation.warnings.forEach((w) => console.log(`    - ${w.message}`));
  }
}

main().catch(console.error);
