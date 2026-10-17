import { Card, Label, Badge } from './UI.jsx';
import { safeSourceUrl } from '../lib/evidence.js';

export function EvidenceLinks({ ids = [], sources = [] }) {
  return (
    <span className="evidence-links">
      {ids.map(id => {
        const source = sources.find(s => s.id === id);
        if (!source) return null;
        const url = safeSourceUrl(source.url);
        return url ? <a key={id} href={url} title={source.title} target="_blank" rel="noopener noreferrer">[{id}]</a> : <a key={id} href={`#source-${id}`}>[{id}]</a>;
      })}
    </span>
  );
}

export function FindingEvidence({ finding, sources }) {
  return (
    <div className="finding-evidence">
      <Badge text={finding.evidence_status || 'Unverified'} color={finding.source_ids?.length ? 'info' : 'amber'} />
      <span>AI confidence: {finding.confidence || 'low'}</span>
      <EvidenceLinks ids={finding.source_ids} sources={sources} />
    </div>
  );
}

export function EvidenceAudit({ result }) {
  return (
    <>
      <Card style={{ marginBottom: '1rem' }}>
        <Label>Evidence and recommendation</Label>
        <p>{result.recommendation_note}</p>
        <p className="section-description">Findings, scores, confidence and narrative summaries are AI assessments. “Source linked” means a retrieved source was cited; an editor still needs to check whether it supports the claim. “No Conflict Found” is not a guarantee of independence.</p>
        {result.limitations?.length > 0 && <ul className="evidence-warning">{result.limitations.map((gap, i) => <li key={i}>{gap}</li>)}</ul>}
      </Card>
      <Card style={{ marginBottom: '1rem' }}>
        <Label>Researcher identity record</Label>
        {(result.identities || []).map((person, i) => (
          <div className="identity-audit-row" key={i}>
            <span>{person.role}: <strong>{person.name}</strong></span>
            <Badge text={person.status} color={person.status === 'Unresolved' ? 'amber' : 'info'} />
            {safeSourceUrl(person.profile_url) && <a href={safeSourceUrl(person.profile_url)} target="_blank" rel="noopener noreferrer">OpenAlex ↗</a>}
            {safeSourceUrl(person.orcid) && <a href={safeSourceUrl(person.orcid)} target="_blank" rel="noopener noreferrer">ORCID ↗</a>}
          </div>
        ))}
      </Card>
      {result.author_checks?.length > 0 && (
        <Card style={{ marginBottom: '1rem' }}>
          <Label>Investigation by manuscript author</Label>
          {result.author_checks.map((check, i) => (
            <div className="source-entry" key={i}>
              <strong>{check.name}</strong>
              <p>{check.assessment === 'no_conflict_found' ? 'No conflict found in documented investigation' : check.assessment === 'potential_conflict' ? 'Potential conflict' : 'Investigation incomplete'}</p>
              <p>{check.description}</p>
              <FindingEvidence finding={check} sources={result.sources} />
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

export function Sources({ sources = [], searchSuggestions }) {
  return (
    <Card style={{ marginBottom: '1rem' }}>
      <Label>Sources</Label>
      {!sources.length && <p className="evidence-warning">No source metadata was returned. Treat the report as unverified.</p>}
      {sources.map(source => (
        <div id={`source-${source.id}`} className="source-entry" key={source.id}>
          <strong>[{source.id}] </strong>
          {safeSourceUrl(source.url) ? <a href={safeSourceUrl(source.url)} target="_blank" rel="noopener noreferrer">{source.title}</a> : <span>{source.title}</span>}
          <p className="section-description">{source.kind === 'web' ? 'Provider citation' : source.kind === 'publication' ? 'Publication from confirmed reviewer profile' : source.kind === 'profile' ? 'Profile selected by editor' : 'Provided manuscript and editor confirmation'}</p>
          {source.url && <p className="source-url">{source.url}</p>}
          {source.excerpts?.length > 0 && (
            <details className="source-excerpts">
              <summary>{source.kind === 'web' ? 'Research passage associated with this citation (AI text)' : 'Retrieved record context'}</summary>
              {source.excerpts.map((excerpt, i) => <p key={i}>{excerpt}</p>)}
            </details>
          )}
        </div>
      ))}
      {searchSuggestions && (
        <div className="no-print">
          <Label>Google Search suggestions</Label>
          <iframe title="Google Search suggestions" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={searchSuggestions} className="search-suggestions" />
        </div>
      )}
    </Card>
  );
}
