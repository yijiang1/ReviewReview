import { parseProviderResponse } from './evidence.js';

// ── Provider + Model configuration ────────────────────────────────────────────
// Model IDs and list prices (USD) checked against each provider's own docs on
// 2026-12-12. Search costs are per 1,000 search calls. Re-check these when a
// provider retires a model; a stored choice that is no longer listed falls
// back to the first model for that provider.
export const MODELS = {
  anthropic: [
    {
      id: 'claude-opus-5-5',
      label: 'Claude Opus 5.5',
      tag: 'Best quality',
      inputPer1M: 4.00,
      outputPer1M: 20.00,
      searchCostPer1K: 10.00,
    },
    {
      id: 'claude-sonnet-5-5',
      label: 'Claude Sonnet 5.5',
      tag: 'Balanced',
      inputPer1M: 2.00,
      outputPer1M: 10.00,
      searchCostPer1K: 10.00,
    },
    {
      id: 'claude-haiku-5-5',
      label: 'Claude Haiku 5.5',
      tag: 'Faster & cheaper',
      inputPer1M: 0.10,
      outputPer1M: 0.50,
      searchCostPer1K: 10.00,
    },
  ],
  openai: [
    {
      id: 'gpt-6.3-astra',
      label: 'GPT-6.3 Astra',
      tag: 'Best quality',
      inputPer1M: 8.00,
      outputPer1M: 40.00,
      searchCostPer1K: 10.00,
    },
    {
      id: 'gpt-6.1-terra',
      label: 'GPT-6.1 Terra',
      tag: 'Faster & cheaper',
      inputPer1M: 1.00,
      outputPer1M: 5.00,
      searchCostPer1K: 10.00,
    },
    {
      id: 'gpt-6-luna',
      label: 'GPT-6 Luna',
      tag: 'Budget option',
      inputPer1M: 0.10,
      outputPer1M: 0.50,
      searchCostPer1K: 10.00,
    },
  ],
  gemini: [
    {
      id: 'gemini-4-carbon',
      label: 'Gemini 4 Carbon',
      tag: 'Best quality',
      inputPer1M: 4.00,
      outputPer1M: 20.00,
      searchCostPer1K: 14.00, // after 5,000 free searches a month
    },
    {
      id: 'gemini-3.8-flash',
      label: 'Gemini 3.8 Flash',
      tag: 'Fast & affordable',
      // Introductory $0.75 / $3.75 ends 2026-12-31; list the standard rate.
      inputPer1M: 1.50,
      outputPer1M: 7.50,
      searchCostPer1K: 14.00,
    },
    {
      id: 'gemini-3.5-flash-lite',
      label: 'Gemini 3.5 Flash-Lite',
      tag: 'Budget option',
      inputPer1M: 0.30,
      outputPer1M: 2.50,
      searchCostPer1K: 14.00,
    },
  ],
};

// Average token usage per run (based on typical paper + prompts)
// Call 1 (research + search): ~3K input, ~4K output, 1 search request
// Call 2 (structured eval):   ~6K input, ~2K output
// Plus roughly 4K of thinking tokens, which are billed as output.
const AVG_INPUT_TOKENS  = 9_000;
const AVG_OUTPUT_TOKENS = 10_000;

export function estimateRunCost(provider, modelId) {
  const model = MODELS[provider]?.find(m => m.id === modelId);
  if (!model) return null;

  const tokenCost  = (AVG_INPUT_TOKENS  / 1_000_000 * model.inputPer1M)
                   + (AVG_OUTPUT_TOKENS / 1_000_000 * model.outputPer1M);
  const searchCost = model.searchCostPer1K / 1_000; // 1 grounding/search call

  const total = tokenCost + searchCost;
  const fmt   = total < 0.001 ? '<$0.001'
              : total < 0.01  ? `~$${total.toFixed(4)}`
              :                 `~$${total.toFixed(3)}`;

  return { tokenCost, searchCost, total, formatted: fmt };
}

// ── Provider configuration ─────────────────────────────────────────────────
export const PROVIDERS = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    storageKey: 'rr_key_anthropic',
    placeholder: 'sk-ant-api03-…',
    validate: k => k.startsWith('sk-ant'),
    docsUrl: 'https://console.anthropic.com/keys',
    docsLabel: 'console.anthropic.com',
    note: 'Uses Claude with the web search tool. Web search must be enabled for your API organization.',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    storageKey: 'rr_key_openai',
    placeholder: 'sk-proj-…',
    validate: k => k.startsWith('sk-'),
    docsUrl: 'https://platform.openai.com/api-keys',
    docsLabel: 'platform.openai.com',
    note: 'Uses the Responses API with the web search tool.',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    storageKey: 'rr_key_gemini',
    placeholder: 'AIzaSy…',
    validate: k => k.length > 20,
    docsUrl: 'https://aistudio.google.com/app/apikey',
    docsLabel: 'aistudio.google.com',
    note: 'Uses Google Search grounding (billed per request).',
  },
};

const PROVIDER_STORAGE_KEY = 'rr_provider';

export function getSelectedProvider() {
  const provider = localStorage.getItem(PROVIDER_STORAGE_KEY);
  return PROVIDERS[provider] ? provider : 'anthropic';
}
export function setSelectedProvider(id) {
  localStorage.setItem(PROVIDER_STORAGE_KEY, id);
}

export function getApiKey(providerId) {
  const id = providerId || getSelectedProvider();
  return localStorage.getItem(PROVIDERS[id]?.storageKey || '') || '';
}
export function setApiKey(providerId, key) {
  localStorage.setItem(PROVIDERS[providerId].storageKey, key.trim());
}
export function clearApiKey(providerId) {
  localStorage.removeItem(PROVIDERS[providerId].storageKey);
}
export function isKeyValid(providerId, key) {
  return PROVIDERS[providerId]?.validate(key) ?? false;
}

// The provider's lowest-cost model, by estimated cost per run.
export function cheapestModel(provider) {
  const models = MODELS[provider] || [];
  return models.reduce((best, m) =>
    !best || estimateRunCost(provider, m.id).total < estimateRunCost(provider, best.id).total ? m : best, null)?.id || '';
}

export function getSelectedModel(provider) {
  const stored = localStorage.getItem(`rr_model_${provider}`);
  // Validate stored model still exists in catalog
  if (stored && MODELS[provider]?.some(m => m.id === stored)) return stored;
  // A saved model that has been retired moves to the cheapest current model,
  // so nobody is silently moved to a pricier one. With nothing saved, start
  // with the first (best quality) model.
  if (stored) return cheapestModel(provider);
  return MODELS[provider]?.[0]?.id || '';
}
export function setSelectedModel(provider, modelId) {
  localStorage.setItem(`rr_model_${provider}`, modelId);
}

// Current models think before answering, and those tokens count toward the
// output limit. Leave room for thinking so replies aren't cut off.
const THINKING_HEADROOM = 8000;
// Thinking plus web search can take several minutes on a long manuscript.
const REQUEST_TIMEOUT_MS = 600000;
// Claude Opus and Sonnet can retry a declined request on another model.
const ANTHROPIC_FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);

// ── Anthropic ──────────────────────────────────────────────────────────────
async function fetchAnthropic(userPrompt, systemPrompt, apiKey, model, useSearch, maxTokens) {
  const body = {
    model,
    max_tokens: maxTokens + THINKING_HEADROOM,
    output_config: { effort: 'medium' },
    messages: [{ role: 'user', content: userPrompt }],
  };
  if (systemPrompt) body.system = systemPrompt;
  if (useSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search' }];
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (ANTHROPIC_FALLBACK_MODELS.has(model)) {
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    body.fallbacks = 'default';
  }

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers,
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error?.message || `Anthropic API error ${r.status}`);
  }
  const data = await r.json();
  return parseProviderResponse('anthropic', data);
}

// ── OpenAI ─────────────────────────────────────────────────────────────────
// Current OpenAI models are reasoning models, so every call uses the
// Responses API, which also carries web search.
async function fetchOpenAI(userPrompt, systemPrompt, apiKey, model, useSearch, maxTokens) {
  const body = {
    model,
    input: userPrompt,
    max_output_tokens: maxTokens + THINKING_HEADROOM,
  };
  if (systemPrompt) body.instructions = systemPrompt;
  if (useSearch) body.tools = [{ type: 'web_search' }];
  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error?.message || `OpenAI API error ${r.status}`);
  }
  const data = await r.json();
  return parseProviderResponse('openai', data);
}

// ── Gemini ─────────────────────────────────────────────────────────────────
async function fetchGemini(userPrompt, systemPrompt, apiKey, model, useSearch, maxTokens) {
  // Send the key in a header so it doesn't appear in URLs, logs or history.
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const body = {
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: { maxOutputTokens: maxTokens + THINKING_HEADROOM },
  };
  if (systemPrompt) body.systemInstruction = { parts: [{ text: systemPrompt }] };
  if (useSearch) body.tools = [{ google_search: {} }];

  const r = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error?.message || `Gemini API error ${r.status}`);
  }
  const data = await r.json();
  return parseProviderResponse('gemini', data);
}

// ── Unified call ───────────────────────────────────────────────────────────
export async function callAI({ provider, apiKey, model, userPrompt, systemPrompt, useSearch = false, maxTokens = 4000 }) {
  const modelId = model || getSelectedModel(provider);
  switch (provider) {
    case 'anthropic': return fetchAnthropic(userPrompt, systemPrompt, apiKey, modelId, useSearch, maxTokens);
    case 'openai':    return fetchOpenAI(userPrompt, systemPrompt, apiKey, modelId, useSearch, maxTokens);
    case 'gemini':    return fetchGemini(userPrompt, systemPrompt, apiKey, modelId, useSearch, maxTokens);
    default: throw new Error(`Unknown provider: ${provider}`);
  }
}
