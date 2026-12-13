import test from 'node:test';
import assert from 'node:assert/strict';
import { callAI, MODELS, estimateRunCost } from '../src/lib/api.js';
import { parseProviderResponse } from '../src/lib/evidence.js';

async function capture(provider, model, extra = {}) {
  const original = globalThis.fetch;
  let seen;
  const responses = {
    anthropic: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'ok' }] },
    openai: { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok', annotations: [] }] }] },
  };
  globalThis.fetch = async (url, options) => {
    seen = { url, headers: options.headers, body: JSON.parse(options.body) };
    return { ok: true, json: async () => responses[provider] };
  };
  try {
    const result = await callAI({ provider, model, apiKey: 'k', userPrompt: 'question', systemPrompt: 'rules', maxTokens: 1000, ...extra });
    return { ...seen, result };
  } finally {
    globalThis.fetch = original;
  }
}

test('every provider lists models with prices, and no retired IDs remain', () => {
  const retired = ['claude-sonnet-4-20250514', 'claude-haiku-3-5-20241022', 'gpt-4o', 'gpt-4o-mini', 'gemini-2.5-pro-preview-05-06', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  for (const [provider, models] of Object.entries(MODELS)) {
    assert.ok(models.length >= 2, provider);
    for (const m of models) {
      assert.ok(!retired.includes(m.id), m.id);
      assert.ok(estimateRunCost(provider, m.id).total > 0, m.id);
    }
  }
});

test('Claude requests leave room for thinking and only Opus and Sonnet ask for fallbacks', async () => {
  const opus = await capture('anthropic', 'claude-opus-5-5', { useSearch: true });
  assert.equal(opus.body.max_tokens, 9000);
  assert.equal(opus.body.fallbacks, 'default');
  assert.equal(opus.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.equal(opus.body.tools[0].name, 'web_search');
  assert.equal(opus.result.text, 'ok');
  const haiku = await capture('anthropic', 'claude-haiku-5-5');
  assert.equal(haiku.body.fallbacks, undefined);
  assert.equal(haiku.headers['anthropic-beta'], undefined);
});

test('OpenAI calls use the Responses API with instructions and web search', async () => {
  const plain = await capture('openai', 'gpt-6.1-terra');
  assert.match(plain.url, /\/v1\/responses$/);
  assert.equal(plain.body.instructions, 'rules');
  assert.equal(plain.body.input, 'question');
  assert.equal(plain.body.tools, undefined);
  const search = await capture('openai', 'gpt-6.3-astra', { useSearch: true });
  assert.deepEqual(search.body.tools, [{ type: 'web_search' }]);
});

test('a Claude refusal produces a clear error', () => {
  assert.throws(() => parseProviderResponse('anthropic', { stop_reason: 'refusal', content: [] }), /declined/);
});

test('a retired saved model falls back to the cheapest current model', async () => {
  const { getSelectedModel, cheapestModel } = await import('../src/lib/api.js');
  const store = new Map();
  const original = globalThis.localStorage;
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  try {
    assert.equal(cheapestModel('anthropic'), 'claude-haiku-5-5');
    assert.equal(cheapestModel('openai'), 'gpt-6-luna');
    assert.equal(cheapestModel('gemini'), 'gemini-3.5-flash-lite');
    store.set('rr_model_anthropic', 'claude-sonnet-4-20250514');
    assert.equal(getSelectedModel('anthropic'), 'claude-haiku-5-5');
    store.set('rr_model_openai', 'gpt-6.1-terra');
    assert.equal(getSelectedModel('openai'), 'gpt-6.1-terra');
    assert.equal(getSelectedModel('gemini'), 'gemini-4-carbon');
  } finally {
    globalThis.localStorage = original;
  }
});
