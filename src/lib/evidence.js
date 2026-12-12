export function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function mergeSources(sources) {
  const byUrl = new Map();
  for (const source of sources) {
    const url = safeSourceUrl(source.url);
    if (!url) continue;
    const existing = byUrl.get(url);
    const excerpts = [...new Set([...(existing?.excerpts || []), ...(source.excerpts || [])].filter(s => typeof s === 'string' && s.trim()))];
    byUrl.set(url, { ...existing, ...source, url, title: source.title || existing?.title || url, excerpts, citation_segments: [...(existing?.citation_segments || []), ...(source.citation_segments || [])] });
  }
  return [...byUrl.values()];
}

// Preserve provider citations and the response passages they annotate. These
// passages are AI interpretations, not independently verified quotations.
export function parseProviderResponse(provider, data) {
  const sources = [];
  const warnings = [];
  let text = '';
  let searchSuggestions = '';
  if (provider === 'anthropic') {
    if (data.stop_reason === 'refusal') throw new Error('Claude declined this request. Try rephrasing it or choose another model.');
    if (data.stop_reason === 'max_tokens' || data.stop_reason === 'pause_turn') throw new Error('The AI response was incomplete. Try again with a shorter manuscript or another model.');
    const blocks = (data.content || []).filter(b => b.type === 'text');
    text = blocks.map(b => b.text).join('\n');
    for (const block of blocks) {
      for (const citation of block.citations || []) {
        if (citation.type === 'web_search_result_location') sources.push({ url: citation.url, title: citation.title, excerpts: [block.text], cited_text: citation.cited_text });
      }
    }
    if ((data.content || []).some(b => b.type === 'web_search_tool_result' && b.content?.type === 'web_search_tool_result_error')) warnings.push('The provider reported a web search error; research may be incomplete.');
  } else if (provider === 'openai') {
    if (data.status === 'incomplete' || data.status === 'failed') throw new Error('The AI response was incomplete. Try again with a shorter manuscript or another model.');
    const blocks = (data.output || []).flatMap(item => item.content || []).filter(c => c.type === 'output_text');
    text = blocks.map(b => b.text).join('\n');
    if (data.choices) {
      if (data.choices[0]?.finish_reason === 'length') throw new Error('The AI response was truncated. Try again with a shorter manuscript.');
      text = data.choices[0]?.message?.content || '';
    }
    for (const block of blocks) {
      for (const citation of block.annotations || []) {
        if (citation.type !== 'url_citation') continue;
        sources.push({ url: citation.url, title: citation.title, excerpts: [block.text], citation_segments: [{ start_index: citation.start_index, end_index: citation.end_index }] });
      }
    }
  } else if (provider === 'gemini') {
    const candidate = data.candidates?.[0];
    if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw new Error(`Gemini did not complete the response (${candidate.finishReason}). Try again or choose another model.`);
    text = (candidate?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('\n');
    const metadata = candidate?.groundingMetadata || {};
    searchSuggestions = metadata.searchEntryPoint?.renderedContent || '';
    (metadata.groundingChunks || []).forEach((chunk, index) => {
      if (!chunk.web) return;
      const excerpts = (metadata.groundingSupports || []).filter(s => s.groundingChunkIndices?.includes(index)).map(s => s.segment?.text).filter(Boolean);
      sources.push({ url: chunk.web.uri, title: chunk.web.title, excerpts, citation_segments: (metadata.groundingSupports || []).filter(s => s.groundingChunkIndices?.includes(index)).map(s => s.segment) });
    });
  }
  if (!text.trim()) throw new Error('The AI returned no usable text. Check model access and try again.');
  return { text, sources: mergeSources(sources).map(s => ({ ...s, kind: 'web' })), warnings, searchSuggestions };
}

export function createSourceRegistry(sources) {
  return mergeSources(sources).map((s, i) => ({ ...s, id: `S${i + 1}` }));
}
