# M0rphic JSX-Render SDK - Development Guidelines

## Project Overview

A lightweight SDK for rendering AI-generated JSX structures with built-in security hardening and Tailwind CSS support.

---

## Testing Guidelines

### Lesson Learned: Mock Tests Are Not Enough

**Incident (2026-01-17):** Unit tests achieved 99.95% code coverage and all 256 tests passed, but the actual API client failed in production with "Unexpected end of JSON input" error.

**Root Cause:** Mock tests only covered the "happy path" - they simulated ideal server responses but never tested edge cases like empty responses.

```typescript
// What we tested (always returns valid JSON)
mockFetch.mockResolvedValueOnce({
  ok: true,
  json: () => Promise.resolve({ success: true, ui: { tag: 'div' } }),
});

// What actually happened (server returned empty response)
// response.json() → throws "Unexpected end of JSON input"
```

### Testing Principles

1. **100% code coverage ≠ 100% scenario coverage**
   - Line coverage measures which code ran, not which situations were tested
   - A function can have 100% coverage but miss critical edge cases

2. **Always test edge cases for I/O operations:**
   - Empty responses
   - Invalid/malformed JSON
   - Network timeouts
   - Unexpected status codes
   - Whitespace-only responses

3. **Test pyramid matters:**
   ```
              /\      E2E Tests (real backend)
             /  \
            /----\    Integration Tests
           /      \
          /--------\  Unit Tests (we had only this)
   ```

### Required Edge Case Tests for API Clients

When testing any API client code, include these scenarios:

```typescript
// Empty response
it('should handle empty response body', async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    text: () => Promise.resolve(''),
  });
  await expect(client.call()).rejects.toThrow('empty response');
});

// Invalid JSON
it('should handle invalid JSON response', async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    text: () => Promise.resolve('not valid json'),
  });
  await expect(client.call()).rejects.toThrow('Invalid JSON');
});

// Whitespace-only
it('should handle whitespace-only response', async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    text: () => Promise.resolve('   \n\t  '),
  });
  await expect(client.call()).rejects.toThrow('empty response');
});
```

---

## Security Guidelines

### XSS Prevention

The renderer implements defense-in-depth security. Never trust AI-generated content.

**Blocked patterns:**
- `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`
- `__proto__`, `constructor`, `prototype`
- `javascript:`, `vbscript:`, `data:` URLs
- 60+ inline event handlers (`onload`, `onerror`, `onclick`, etc.)
- SVG dangerous tags (`foreignObject`, `script`)

**Safe URL protocols (allowlist):**
- `https:`, `http:`, `mailto:`, `tel:`, `sms:`
- Relative paths (`/`, `./`, `#`)

### Handler System

User interactions must use the handler registration system, not inline handlers:

```typescript
// BLOCKED (inline handler)
{ tag: 'button', props: { onclick: 'alert(1)' } }

// CORRECT (registered handler)
{ tag: 'button', props: { 'data-handler': 'onClick' } }
// + handlers: { onClick: () => { ... } }
```

---

## Code Quality

### Coverage Thresholds

```typescript
// vitest.config.ts
thresholds: {
  lines: 99.5,
  functions: 100,
  branches: 99.5,
  statements: 99.5,
}
```

**Acceptable uncovered lines:**
- Auto-init catch blocks (async edge cases)
- Branch coverage artifacts (unreachable paths)

### Running Tests

```bash
npm test              # Watch mode
npm test -- --run     # Single run
npm test -- --coverage # With coverage report
```
