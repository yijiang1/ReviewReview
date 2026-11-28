import { useState } from 'react';
import { ArrowRight, Download, Search, Settings } from 'lucide-react';
import { getApiKey, getSelectedModel, getSelectedProvider, isKeyValid, PROVIDERS } from '../lib/api.js';
import { ORIGIN_TYPES, traceOrigins } from '../lib/origins.js';
import { EvidenceLinks, Sources } from './Evidence.jsx';

export function OriginTracer({ onOpenSettings }) {
  const [claim, setClaim] = useState('');
  const [type, setType] = useState('statement');
  const [scope, setScope] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const provider = getSelectedProvider();
  const hasKey = isKeyValid(provider, getApiKey(provider));
  async function submit(event) {
    event.preventDefault();
    if (busy || !hasKey) return;
    setBusy(true); setResult(null); setError('');
    try {
      setResult(await traceOrigins({ claim, type, scope, provider, model: getSelectedModel(provider), apiKey: getApiKey(provider), onStatus: setStatus }));
    } catch (e) { setError(e.message || 'Research failed. Please try again.'); }
    finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'idea-origin-report.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="origin-tracer">
    <form onSubmit={submit} className="card origin-form no-print">
      <div className="origin-heading"><span className="badge badge-info">IDEA ORIGINS · MVP</span><span>01 / Define your search</span></div>
      <label htmlFor="origin-claim">What scientific idea do you want to trace?</label>
      <textarea id="origin-claim" value={claim} onChange={e => setClaim(e.target.value)} required minLength={10} maxLength={3000} rows={4} disabled={busy} placeholder="Describe a specific claim, mechanism, or method—for example, using the frequency shift of scattered light to measure molecular vibrations." />
      <p className="section-description">Your wording defines the claim. A specific mechanism is easier to trace than a broad subject such as “quantum physics.”</p>
      <div className="origin-fields">
        <div><label htmlFor="origin-type">What counts as an origin?</label><select id="origin-type" value={type} onChange={e => setType(e.target.value)} disabled={busy}>{Object.entries(ORIGIN_TYPES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
        <div><label htmlFor="origin-scope">Field or boundaries <span>(optional)</span></label><input id="origin-scope" type="text" maxLength={500} value={scope} onChange={e => setScope(e.target.value)} disabled={busy} placeholder="e.g. spectroscopy; include preprints" /></div>
      </div>
      <div className="origin-actions"><button className="btn btn-primary" disabled={!hasKey || claim.trim().length < 10 || busy}><Search size={16} />{busy ? 'Tracing origins…' : 'Trace this idea'}<ArrowRight size={16} /></button><span>Two search passes · One evidence timeline</span></div>
      {!hasKey && <div className="api-warning">Add your API key to run live research.<button type="button" className="btn btn-ghost" onClick={onOpenSettings}><Settings size={14} />Settings</button></div>}
      <p className="section-description">Uses {PROVIDERS[provider].label}. Each trace makes three AI calls, including two with web search; provider charges apply. Your claim and boundaries are sent to that provider. Keys remain in unencrypted browser storage. Research can take several minutes.</p>
    </form>
    {busy && <div className="card origin-progress" role="status" aria-live="polite">{status}<p>Searching for earlier evidence, alternate terminology, and competing claims.</p></div>}
    {error && <div className="evidence-warning" role="alert"><strong>Unable to complete this trace.</strong><p>{error}</p><p>Your input is preserved. Check Settings or try again.</p></div>}
    {!result && !busy && <div className="origin-principles"><div><strong>Trace the evidence</strong><p>Follow early records and historical references.</p></div><div><strong>Challenge the first answer</strong><p>Search again for predecessors and rival claims.</p></div><div><strong>Keep uncertainty visible</strong><p>Earliest found does not mean first ever.</p></div></div>}
    {result && <div className="origin-report">
      <div className="origin-heading"><h2>Evidence timeline</h2><button onClick={download} className="btn btn-secondary no-print"><Download size={15} />Export JSON</button></div>
      <div className="card"><span className="badge badge-amber">Research leads · requires source verification</span><h3>{result.claim}</h3><p className="section-description">{ORIGIN_TYPES[result.type]} · {result.scope || 'No additional boundaries'} · {new Date(result.created_at).toLocaleDateString()}</p><p>{result.summary}</p><ul className="evidence-warning">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
      {!result.candidates.length && <p className="evidence-warning">No candidate records found. Try a narrower claim or different terminology.</p>}
      <ol className="origin-timeline">{result.candidates.map((c, i) => <li key={i}><div className="origin-year">{c.year === null ? 'Undated' : c.year < 0 ? `${Math.abs(c.year)} BCE` : c.year}</div><article className="card"><div className="origin-heading"><span className="badge badge-muted">{c.category}</span><span>{c.status}</span></div><h3>{c.title}</h3><p className="section-description">{c.authors} {c.date_note && `· ${c.date_note}`}</p><p>{c.rationale}</p>{c.evidence && <div className="origin-evidence"><strong>Evidence summary (AI paraphrase)</strong><p>{c.evidence}</p>{c.locator && <p>Reported location: {c.locator}</p>}</div>}<EvidenceLinks ids={c.source_ids} sources={result.sources} /></article></li>)}</ol>
      <div className="card"><h3>Open questions & search coverage</h3>{result.gaps.length ? <ul>{result.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul> : <p>No specific gaps reported; coverage is still incomplete.</p>}<p className="section-description">Reported search terms: {result.search_terms.join(' · ') || 'Not provided'}</p></div>
      <Sources sources={result.sources} searchSuggestions={result.searchSuggestions} />
    </div>}
  </section>;
}
