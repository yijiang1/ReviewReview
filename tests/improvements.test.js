import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonResponse } from '../src/lib/evaluation.js';
import { formatWorksForPrompt } from '../src/lib/openalex.js';
import { callAI } from '../src/lib/api.js';

test('parseJsonResponse recovers a JSON object surrounded by prose', () => {
  assert.deepEqual(parseJsonResponse('Here is the report:\n```json\n{"ok":true}\n```\nLet me know.'), { ok: true });
  assert.deepEqual(parseJsonResponse('Result: {"a":{"b":1}} done'), { a: { b: 1 } });
  assert.throws(() => parseJsonResponse('No JSON here {'), /invalid or incomplete JSON/);
});

test('formatWorksForPrompt prefers OpenAlex topics and falls back to concepts', () => {
  const withTopics = formatWorksForPrompt([{ title: 'T', topics: [{ display_name: 'Ptychography', score: 0.9 }], concepts: [{ display_name: 'Old', score: 1 }] }]);
  assert.match(withTopics, /Keywords: Ptychography/);
  const withConcepts = formatWorksForPrompt([{ title: 'T', concepts: [{ display_name: 'Optics', score: 0.5 }] }]);
  assert.match(withConcepts, /Keywords: Optics/);
  assert.match(formatWorksForPrompt([{ title: 'T' }]), /Keywords: None listed/);
});

test('Gemini requests send the API key in a header, not the URL', async () => {
  const original = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, options) => {
    seen = { url, options };
    return { ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hi' }] } }] }) };
  };
  try {
    await callAI({ provider: 'gemini', apiKey: 'secret-key-123', model: 'gemini-2.0-flash', userPrompt: 'x' });
  } finally {
    globalThis.fetch = original;
  }
  assert.ok(!seen.url.includes('secret-key-123'));
  assert.equal(seen.options.headers['x-goog-api-key'], 'secret-key-123');
});
