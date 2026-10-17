import { useState } from 'react';
import { Card } from './UI.jsx';
import { compareNames } from '../lib/identity.js';
import { profileAffiliations } from '../lib/openalex.js';
import { safeSourceUrl } from '../lib/evidence.js';

export function IdentityConfirmation({ preparation, onContinue, onEdit }) {
  const [selections, setSelections] = useState({});
  const [rosterChecked, setRosterChecked] = useState(false);
  const [selfReview, setSelfReview] = useState('');
  const { people, paperTitle } = preparation;
  const ready = rosterChecked && selfReview && people.every((_, i) => selections[i]);
  const matchingNames = people.slice(1).filter(p => compareNames(people[0].name, p.name) !== 'different');
  const continueAnalysis = () => {
    if (!ready) return;
    onContinue(people.map((p, i) => ({ ...p, profile: p.candidates.find(c => c.id === selections[i]) || null })), selfReview);
  };
  return (
    <Card className="identity-confirmation">
      <h2>Confirm the people</h2>
      <p className="section-description">Check the complete author list and select each person’s profile using their affiliation, ORCID, and publications. A matching name alone does not establish identity.</p>
      <p><strong>{paperTitle}</strong></p>
      {preparation.paperTruncated && <p className="evidence-warning">Only the first 60,000 characters were used to extract metadata. Check the author list carefully.</p>}
      {people.map((person, index) => (
        <fieldset className="identity-person" key={index}>
          <legend>{person.role}: {person.name}</legend>
          {person.institution && <p className="section-description">Manuscript / entered affiliation: {person.institution}</p>}
          {person.lookupError && <p className="evidence-warning">{person.lookupError}</p>}
          {!person.lookupError && !person.candidates.length && <p className="section-description">No matching OpenAlex profiles found. You can mark this identity unresolved.</p>}
          <label htmlFor={`identity-${index}`}>Researcher profile</label>
          <select id={`identity-${index}`} value={selections[index] || ''} onChange={e => setSelections(prev => ({ ...prev, [index]: e.target.value }))}>
            <option value="" disabled>Select a profile or mark unresolved</option>
            {person.candidates.map(candidate => (
              <option key={candidate.id} value={candidate.id}>{candidate.display_name} — {profileAffiliations(candidate)} — {candidate.works_count ?? '?'} works</option>
            ))}
            <option value="unresolved">Identity unresolved / none of these people</option>
          </select>
          {person.candidates.filter(c => c.id === selections[index]).map(candidate => (
            <p className="identity-links" key={candidate.id}>
              {safeSourceUrl(candidate.id) && <a href={safeSourceUrl(candidate.id)} target="_blank" rel="noopener noreferrer">Inspect publications and profile ↗</a>}
              {safeSourceUrl(candidate.orcid) && <a href={safeSourceUrl(candidate.orcid)} target="_blank" rel="noopener noreferrer">ORCID ↗</a>}
              <span>{candidate.id?.split('/').at(-1)}</span>
            </p>
          ))}
        </fieldset>
      ))}
      <p className="section-description">Unresolved identities will remain visible in the report. Their publication records will not be used, and a positive recommendation will be withheld.</p>
      {matchingNames.length > 0 && <p className="evidence-warning">Possible manuscript authorship: the reviewer’s name resembles {matchingNames.map(p => p.name).join(', ')}. Check whether these are the same person.</p>}
      <label htmlFor="self-review-check">Is the reviewer an author of this manuscript?</label>
      <select id="self-review-check" value={selfReview} onChange={e => setSelfReview(e.target.value)}>
        <option value="" disabled>Choose after checking the author list</option>
        <option value="no">No — I checked that they are different people</option>
        <option value="yes">Yes — the reviewer is a manuscript author</option>
        <option value="unknown">Unsure — flag for verification</option>
      </select>
      <label className="checkbox-label">
        <input type="checkbox" checked={rosterChecked} onChange={e => setRosterChecked(e.target.checked)} />
        <span>I checked that the title and complete manuscript author list are correct, and reviewed the selected researcher profiles.</span>
      </label>
      <div className="identity-actions">
        <button className="btn btn-secondary" onClick={onEdit}>Edit paper or author list</button>
        <button className="btn btn-primary" disabled={!ready} onClick={continueAnalysis}>Continue evaluation</button>
      </div>
    </Card>
  );
}
