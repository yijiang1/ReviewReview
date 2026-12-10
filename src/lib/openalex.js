// ── OpenAlex API Helper ──────────────────────────────────────────────────

/**
 * Return candidates for editor confirmation. Never assume the first result is
 * the correct person, even for apparently unique names.
 */
export async function searchAuthorProfiles(name) {
  const url = `https://api.openalex.org/authors?search=${encodeURIComponent(name)}&per_page=5`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`OpenAlex lookup failed (${res.status}). You can continue with an unresolved identity.`);
  const data = await res.json();
  if (!Array.isArray(data.results)) throw new Error('OpenAlex returned an unexpected profile response. Mark the identity unresolved or try again.');
  return data.results.filter(p => p && /^https:\/\/openalex\.org\/A\d+$/.test(p.id) && typeof p.display_name === 'string').map(p => ({
    ...p,
    last_known_institutions: Array.isArray(p.last_known_institutions) ? p.last_known_institutions.filter(i => typeof i?.display_name === 'string') : [],
  }));
}

/**
 * Fetch the most recent publications for a given OpenAlex author ID.
 */
export async function fetchAuthorWorks(authorId, maxWorks = 10) {
  // OpenAlex IDs are often returned as full URLs (e.g., https://openalex.org/A123456)
  const idMatch = authorId.match(/^(?:https:\/\/openalex\.org\/)?(A\d+)$/);
  if (!idMatch) throw new Error('Invalid OpenAlex author ID.');
  const id = idMatch[1];
  const url = `https://api.openalex.org/works?filter=author.id:${id}&sort=publication_year:desc&per_page=${maxWorks}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`OpenAlex publication lookup failed (${res.status}).`);
  const data = await res.json();
  if (!Array.isArray(data.results)) throw new Error('OpenAlex returned an unexpected publication response.');
  return data.results.filter(w => w && typeof w === 'object');
}

/**
 * Format the raw OpenAlex works array into a clean markdown string for the LLM prompt.
 */
export function formatWorksForPrompt(works) {
  if (!works || works.length === 0) return "No publication records found on OpenAlex.";
  
  return works.map((w, i) => {
    const title = w.title || "Untitled";
    const year = w.publication_year || "Unknown Year";
    const citations = w.cited_by_count || 0;
    
    // Extract top 5 keywords. OpenAlex is replacing `concepts` with `topics`,
    // so prefer topics and fall back to concepts for older records.
    const concepts = [...(w.topics?.length ? w.topics : w.concepts || [])]
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 5)
      .map(c => c.display_name)
      .join(', ') || 'None listed';
      
    // Reconstruct abstract from inverted index
    let abstract = "No abstract available.";
    if (w.abstract_inverted_index) {
      const words = [];
      for (const [word, positions] of Object.entries(w.abstract_inverted_index)) {
        for (const pos of positions) {
          words[pos] = word;
        }
      }
      abstract = words.join(' ').replace(/\s+/g, ' ').trim();
    }
    
    return `[Paper ${i+1}] ${title} (${year})
Source: ${w.doi || w.id}
Citations: ${citations}
Keywords: ${concepts}
Abstract: ${abstract}`;
  }).join('\n\n---\n\n');
}

/**
 * Display affiliations so editors can distinguish namesakes.
 */
export function profileAffiliations(profile) {
  return (profile?.last_known_institutions || []).map(i => i.display_name).join('; ') || 'Affiliation unavailable';
}
