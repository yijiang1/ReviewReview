import { isConfirmedSelfReview } from './identity.js';

export function parseJsonResponse(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    // Models sometimes wrap the JSON object in a sentence or a fenced block
    // after some prose. Fall back to the outermost {...} span.
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new Error('The AI returned invalid or incomplete JSON. Please try again.');
  }
}

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid evaluation: ${label} must be an object.`);
  return value;
}
function string(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid evaluation: ${label} must contain text.`);
  return value.trim();
}
function array(value, label) {
  if (!Array.isArray(value)) throw new Error(`Invalid evaluation: ${label} must be a list.`);
  return value;
}
function strings(value, label) {
  return array(value, label).map(v => string(v, label));
}
function score(value, label) {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10) throw new Error(`Invalid evaluation: ${label} must be a number from 0 to 10, or null when unknown.`);
  return Math.round(value * 10) / 10;
}

export const CONNECTION_TYPES = ['Shared PhD advisor', 'Academic siblings', 'Postdoc relationship', 'Co-authored papers', 'Same institution overlap', 'Same research community', 'Heavy citation overlap', 'No significant connection'];

export function validateEvaluation(raw, { people, selfReview, sources, warnings = [], paperTitle }) {
  object(raw, 'report');
  const gaps = [...warnings];
  const sourceMap = new Map(sources.map(s => [s.id, s]));
  const evidence = (value, allowedKinds, label) => {
    const ids = strings(value, `${label} source_ids`);
    const accepted = [...new Set(ids.filter(id => allowedKinds.includes(sourceMap.get(id)?.kind)))];
    if (accepted.length !== ids.length) gaps.push(`${label}: an unknown or unsuitable source reference was removed.`);
    return accepted;
  };
  const finding = (value, label) => {
    object(value, label);
    const source_ids = evidence(value.source_ids, ['web', 'publication'], label);
    if (!['low', 'medium', 'high'].includes(value.confidence)) throw new Error(`Invalid evaluation: ${label} confidence must be low, medium, or high.`);
    return {
      description: string(value.description, label), source_ids,
      confidence: source_ids.length ? value.confidence : 'low',
      evidence_status: source_ids.length ? 'Source linked' : 'Unverified',
    };
  };
  const section = (value, label) => {
    object(value, label);
    return {
      score: score(value.score, `${label} score`),
      explanation: string(value.explanation, `${label} explanation`),
      findings: array(value.findings, `${label} findings`).map(v => finding(v, label)),
    };
  };
  const coi = section(raw.conflict_of_interest, 'Conflict of interest');
  const expertise = section(raw.expertise, 'Expertise');
  expertise.paper_topics = strings(raw.expertise.paper_topics, 'Paper topics');
  expertise.reviewer_topics = strings(raw.expertise.reviewer_topics, 'Reviewer topics');
  const background = array(raw.reviewer_background ?? [], 'Reviewer background').map(value => finding(value, 'Reviewer background'));
  if (background.some(entry => !entry.source_ids.length)) gaps.push('One or more reviewer background claims still need source verification.');
  const connections = array(raw.connections, 'Connections').map(value => {
    const result = finding(value, 'Relationship');
    if (!CONNECTION_TYPES.includes(value.type)) throw new Error('Invalid evaluation: unknown relationship type.');
    if (value.with_author !== null && !people.slice(1).some(p => p.name === value.with_author)) throw new Error('Invalid evaluation: relationship refers to an unconfirmed manuscript author.');
    return { ...result, type: value.type, with_author: value.with_author };
  });
  const checks = array(raw.author_checks, 'Author checks').map(value => {
    object(value, 'Author check');
    if (!people.slice(1).some(p => p.name === value.name)) throw new Error('Invalid evaluation: author check refers to an unconfirmed manuscript author.');
    if (!['no_conflict_found', 'potential_conflict', 'unknown'].includes(value.assessment)) throw new Error('Invalid evaluation: unknown author check assessment.');
    return { name: value.name, assessment: value.assessment, ...finding(value, `Author check for ${value.name}`) };
  });
  if (new Set(checks.map(c => c.name)).size !== checks.length) throw new Error('Invalid evaluation: duplicate author checks.');
  for (const person of people.slice(1)) {
    const check = checks.find(c => c.name === person.name);
    if (!check || check.assessment === 'unknown' || !check.source_ids.length) gaps.push(`Relationship investigation is incomplete or unverified for ${person.name}.`);
    if (check?.assessment === 'potential_conflict' && (coi.score === null || coi.score < 3)) gaps.push(`Potential conflict with ${person.name} is inconsistent with the conflict score and needs review.`);
  }
  for (const [label, value] of [['Conflict of interest', coi], ['Expertise', expertise]]) {
    if (!value.findings.length || value.findings.some(f => !f.source_ids.length)) {
      gaps.push(`${label}: evidence is missing for one or more findings.`);
      // Missing evidence is unknown, not a negative finding or a poor match.
      if (!value.findings.some(f => f.source_ids.length)) value.score = null;
    }
    if (value.score === null) gaps.push(`${label}: a score could not be established.`);
  }
  if (connections.some(c => !c.source_ids.length)) gaps.push('One or more academic relationship claims still need source verification.');
  if (people.some(p => !p.profile)) gaps.push('One or more researcher identities are unresolved. Their bibliometric records were not used.');
  if (selfReview !== 'no') gaps.push('The editor has not ruled out authorship of the manuscript by the reviewer.');
  const incompleteCoverage = people.some(p => !p.profile) || selfReview !== 'no' || people.slice(1).some(p => {
    const check = checks.find(c => c.name === p.name);
    return !check || check.assessment === 'unknown' || !check.source_ids.length;
  });
  // An incomplete investigation cannot establish a low global conflict score.
  if (incompleteCoverage && coi.score !== null && coi.score < 3) coi.score = null;
  if (!people[0].profile) expertise.score = null;

  let overallScore = score(raw.overall_score, 'Overall score');
  let recommendation;
  if (coi.score >= 7) {
    overallScore = Math.min(overallScore ?? 3, 3);
    recommendation = 'Not Recommended';
  } else if (gaps.length || coi.score === null || expertise.score === null || overallScore === null) {
    overallScore = null;
    recommendation = 'Needs Verification';
  } else {
    overallScore = Math.min(overallScore, expertise.score, 10 - coi.score);
    recommendation = overallScore >= 8 ? 'Highly Recommended' : overallScore >= 6 ? 'Recommended' : overallScore >= 4 ? 'Conditionally Recommended' : 'Not Recommended';
    if (coi.score >= 3 && ['Highly Recommended', 'Recommended'].includes(recommendation)) recommendation = 'Conditionally Recommended';
  }
  coi.verdict = coi.score === null ? 'Unknown' : coi.score >= 7 ? 'Major Conflict' : coi.score >= 3 ? 'Minor Concern' : 'No Conflict Found';
  expertise.verdict = expertise.score === null ? 'Unknown' : expertise.score >= 8 ? 'Excellent Match' : expertise.score >= 6 ? 'Good Match' : expertise.score >= 4 ? 'Partial Match' : 'Poor Match';
  const reviewer = people[0];
  return {
    reviewer_name: reviewer.name, paper_title: paperTitle,
    authors: people.slice(1).map(p => ({ name: p.name, institution: p.institution || 'Not provided in manuscript' })),
    reviewer_profile: {
      institution: reviewer.profile ? (reviewer.profile.last_known_institutions || []).map(i => i.display_name).join('; ') : 'Identity unresolved',
      research_areas: expertise.reviewer_topics,
      background,
    },
    identities: people.map(p => ({ name: p.name, role: p.role, status: p.profile ? 'Confirmed by editor' : 'Unresolved', profile_url: p.profile?.id, orcid: p.profile?.orcid })),
    conflict_of_interest: coi, expertise, connections, author_checks: checks,
    overall_score: overallScore, overall_recommendation: recommendation,
    // The displayed summary cannot contradict the code-enforced recommendation.
    research_summary: string(raw.summary, 'Summary'),
    summary: `${recommendation}. Conflict score: ${coi.score ?? 'unknown'}/10; expertise score: ${expertise.score ?? 'unknown'}/10. ${gaps.length ? 'Resolve the listed evidence and identity gaps before relying on this evaluation.' : 'Review the cited evidence before making an editorial decision.'}`,
    limitations: [...new Set(gaps)], sources,
    recommendation_note: recommendation === 'Needs Verification' ? 'Evidence or identity gaps prevent a reliable recommendation. Review the findings and sources below.' : 'Recommendation derived from validated scores. Source links and AI confidence do not establish that a claim is correct; an editor should check the cited evidence.',
  };
}

export function selfReviewReport({ people, selfReview, paperTitle }) {
  if (!isConfirmedSelfReview(people, selfReview)) return null;
  const reviewer = people[0];
  return {
    reviewer_name: reviewer.name, paper_title: paperTitle,
    authors: people.slice(1).map(p => ({ name: p.name, institution: p.institution })),
    reviewer_profile: {},
    identities: people.map(p => ({ name: p.name, role: p.role, status: p.profile ? 'Confirmed by editor' : 'Unresolved', profile_url: p.profile?.id })),
    conflict_of_interest: { score: 10, verdict: 'Major Conflict', explanation: 'The reviewer is a manuscript author, based on editor confirmation or a shared confirmed OpenAlex identity.', findings: [{ description: 'Self-review is a direct conflict of interest.', confidence: 'high', evidence_status: 'Editor confirmed', source_ids: ['manuscript'] }] },
    expertise: { score: null, verdict: 'Not assessed', explanation: 'Expertise was not evaluated because self-review is disqualifying.', findings: [], paper_topics: [], reviewer_topics: [] },
    connections: [], overall_score: 0, overall_recommendation: 'Not Recommended',
    summary: 'Self-review detected. No further AI research was performed.',
    recommendation_note: 'Authorship was confirmed by the editor or by matching researcher profiles selected by the editor.',
    limitations: [], sources: [{ id: 'manuscript', title: 'Manuscript author list and editor identity confirmation', kind: 'manuscript' }],
  };
}
