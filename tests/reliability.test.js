import test from 'node:test';
import assert from 'node:assert/strict';
import { compareNames, isConfirmedSelfReview, parseAuthorNames } from '../src/lib/identity.js';
import { parseProviderResponse, safeSourceUrl, createSourceRegistry } from '../src/lib/evidence.js';
import { validateEvaluation, parseJsonResponse, selfReviewReport } from '../src/lib/evaluation.js';
import { prepareIdentities, runAnalysis } from '../src/lib/analysis.js';

const people = [
  { name: 'Jane Jones', role: 'Reviewer', profile: { id: 'https://openalex.org/A1', display_name: 'Jane Jones', last_known_institutions: [{ display_name: 'Research Institute' }] } },
  { name: 'Alice Adams', role: 'Author', profile: { id: 'https://openalex.org/A2', display_name: 'Alice Adams' } },
];
const sources = [
  { id: 'S1', kind: 'web', title: 'Faculty CV', url: 'https://university.example/cv' },
  { id: 'S2', kind: 'publication', title: 'Relevant paper', url: 'https://doi.org/10.1234/example' },
];
const context = () => ({ people: structuredClone(people), sources, selfReview: 'no', paperTitle: 'Test manuscript' });
const rawReport = () => ({
  conflict_of_interest: { score: 1, explanation: 'No documented relationship in the searched records.', findings: [{ description: 'CV investigation', source_ids: ['S1'], confidence: 'medium' }] },
  expertise: { score: 9, explanation: 'Relevant recent work.', findings: [{ description: 'Relevant methods publication', source_ids: ['S2'], confidence: 'high' }], paper_topics: ['Imaging'], reviewer_topics: ['Imaging'] },
  author_checks: [{ name: 'Alice Adams', assessment: 'no_conflict_found', description: 'Examined both profiles and coauthorship records.', source_ids: ['S1'], confidence: 'medium' }],
  connections: [], overall_score: 9, summary: 'Model-proposed narrative.',
});

test('name comparison retains Unicode and initials without conflating different initials', () => {
  assert.equal(compareNames('王小明', '王小明'), 'exact');
  assert.equal(compareNames('José García', 'Jose Garcia'), 'exact');
  assert.equal(compareNames('A. Smith', 'B. Smith'), 'different');
  assert.equal(compareNames('A. Smith', 'Alice Smith'), 'possible');
  assert.equal(compareNames('Smith', 'Alice Smith'), 'different');
  assert.equal(compareNames('Ann Smith', 'Anne Smith'), 'possible');
  assert.equal(isConfirmedSelfReview([{ name: 'A. Smith' }, { name: 'B. Smith' }], 'no'), false);
});

test('self-review checks every author and distinguishes namesakes with different IDs', () => {
  const roster = [people[0], ...Array.from({ length: 6 }, (_, i) => ({ name: `Author ${i}` })), { name: 'Jane Jones', profile: people[0].profile }];
  assert.equal(isConfirmedSelfReview(roster, 'no'), true);
  assert.equal(selfReviewReport({ people: roster, selfReview: 'no', paperTitle: 'Seven authors' }).overall_score, 0);
  assert.equal(selfReviewReport({ people: roster, selfReview: 'no', paperTitle: 'Seven authors' }).expertise.score, null);
  assert.equal(isConfirmedSelfReview([{ name: '王小明', profile: { id: 'A1' } }, { name: '王小明', profile: { id: 'A2' } }], 'no'), false);
  assert.equal(isConfirmedSelfReview([{ name: '王小明' }, { name: '王小明' }], 'yes'), true);
  assert.equal(parseAuthorNames('Alice\nBob\nCarol\nDavid\nEve\nFrank\nGrace').length, 7);
});

test('severe conflict overrides a positive model recommendation and contradictory summary', () => {
  const raw = rawReport();
  raw.conflict_of_interest.score = 9;
  raw.overall_recommendation = 'Highly Recommended';
  raw.summary = 'Highly Recommended';
  const result = validateEvaluation(raw, context());
  assert.equal(result.overall_recommendation, 'Not Recommended');
  assert.ok(result.overall_score <= 3);
  assert.equal(result.conflict_of_interest.verdict, 'Major Conflict');
  assert.ok(!result.summary.includes('Highly Recommended'));
});

test('recommendations derive from expertise, conflict and evidence rather than model labels', () => {
  assert.equal(validateEvaluation(rawReport(), context()).overall_recommendation, 'Highly Recommended');
  const weak = rawReport(); weak.expertise.score = 2;
  const result = validateEvaluation(weak, context());
  assert.equal(result.overall_recommendation, 'Not Recommended');
  assert.equal(result.overall_score, 2);
  weak.conflict_of_interest.score = 4; weak.expertise.score = 9;
  assert.equal(validateEvaluation(weak, context()).overall_recommendation, 'Conditionally Recommended');
});

test('unresolved identity, uncertain authorship and incomplete author coverage withhold endorsements', () => {
  const unresolved = context(); unresolved.people[0].profile = null;
  for (const options of [unresolved, { ...context(), selfReview: 'unknown' }, { ...context(), people: [...people, { name: 'Seventh Author', profile: { id: 'A7' } }] }]) {
    const result = validateEvaluation(rawReport(), options);
    assert.equal(result.overall_recommendation, 'Needs Verification');
    assert.equal(result.overall_score, null);
    assert.ok(result.limitations.length);
  }
});

test('invented sources and profile-only references never establish findings', () => {
  for (const id of ['INVENTED', 'PROFILE']) {
    const raw = rawReport();
    raw.conflict_of_interest.findings[0].source_ids = [id];
    const options = context(); options.sources = [...sources, { id: 'PROFILE', kind: 'profile' }];
    const result = validateEvaluation(raw, options);
    assert.equal(result.conflict_of_interest.score, null);
    assert.equal(result.conflict_of_interest.verdict, 'Unknown');
    assert.equal(result.conflict_of_interest.findings[0].confidence, 'low');
    assert.equal(result.overall_recommendation, 'Needs Verification');
  }
});

test('malformed scores, arrays, findings, confidence and authors fail validation', () => {
  const mutations = [
    r => { r.expertise.score = '9'; }, r => { r.expertise.score = 11; }, r => { r.expertise.score = -1; }, r => { r.expertise.score = Infinity; },
    r => { r.expertise.findings = 'text'; }, r => { r.expertise.paper_topics = {}; },
    r => { r.expertise.findings[0].confidence = 'certain'; }, r => { r.expertise.findings[0].source_ids = [1]; },
    r => { r.author_checks[0].name = 'Invented Author'; }, r => { r.connections = [{ description: 'claim', source_ids: ['S1'], confidence: 'low', type: 'Co-authored papers', with_author: 'Invented Author' }]; },
  ];
  for (const mutate of mutations) { const raw = rawReport(); mutate(raw); assert.throws(() => validateEvaluation(raw, context()), /Invalid evaluation/); }
  assert.throws(() => validateEvaluation([], context()), /Invalid evaluation/);
  assert.throws(() => parseJsonResponse('{"expertise":'), /invalid or incomplete JSON/);
  assert.deepEqual(parseJsonResponse('```json\n{"ok":true}\n```'), { ok: true });
});

test('all provider citation formats survive normalization and unsafe URLs are dropped', () => {
  const anthropic = parseProviderResponse('anthropic', { content: [{ type: 'text', text: 'Documented mentorship.', citations: [{ type: 'web_search_result_location', url: sources[0].url, title: 'CV', cited_text: 'Mentorship' }] }] });
  const openai = parseProviderResponse('openai', { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Documented mentorship.', annotations: [{ type: 'url_citation', url: sources[0].url, title: 'CV', start_index: 0, end_index: 22 }] }] }] });
  const gemini = parseProviderResponse('gemini', { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Documented mentorship.' }, { text: 'Private thought', thought: true }] }, groundingMetadata: { groundingChunks: [{ web: { uri: sources[0].url, title: 'CV' } }], groundingSupports: [{ segment: { text: 'Documented mentorship.' }, groundingChunkIndices: [0] }], searchEntryPoint: { renderedContent: '<p>Search suggestions</p>' } } }] });
  for (const result of [anthropic, openai, gemini]) {
    assert.equal(result.sources[0].url, sources[0].url);
    assert.equal(result.sources[0].kind, 'web');
    assert.deepEqual(result.sources[0].excerpts, ['Documented mentorship.']);
  }
  assert.ok(gemini.searchSuggestions.includes('Search suggestions'));
  assert.equal(safeSourceUrl('javascript:alert(1)'), null);
  assert.equal(safeSourceUrl('https://secret@example.org'), null);
  assert.equal(createSourceRegistry([{ url: sources[0].url }, { url: sources[0].url }, { url: 'data:text/html,test' }]).length, 1);
});

test('truncated responses and silent search failures cannot appear successful', () => {
  assert.throws(() => parseProviderResponse('openai', { status: 'incomplete' }), /incomplete/);
  assert.throws(() => parseProviderResponse('openai', { choices: [{ finish_reason: 'length' }] }), /truncated/);
  assert.throws(() => parseProviderResponse('anthropic', { stop_reason: 'max_tokens' }), /incomplete/);
  assert.throws(() => parseProviderResponse('gemini', { candidates: [{ finishReason: 'MAX_TOKENS' }] }), /did not complete/);
  const result = parseProviderResponse('anthropic', { content: [{ type: 'text', text: 'Search failed.' }, { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error' } }] });
  assert.equal(result.warnings.length, 1);
});

test('full mocked pipeline preserves every author, uses selected profile and includes all sources', async t => {
  const names = ['Alice Adams', 'Bob Brown', 'Carol Clark', 'David Davis', 'Eve Evans', 'Frank Foster', 'Grace Green'];
  const requestedWorks = [];
  let aiCall = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/authors?')) {
      const name = new URL(url).searchParams.get('search');
      return Response.json({ results: [{ id: 'https://openalex.org/A999', display_name: 'Wrong first result' }, { id: `https://openalex.org/A${name === 'Jane Jones' ? 1 : 100 + names.indexOf(name)}`, display_name: name, last_known_institutions: [] }] });
    }
    if (url.includes('/works?')) { requestedWorks.push(url); return Response.json({ results: [{ id: 'https://openalex.org/W1', doi: sources[1].url, title: 'Relevant paper', publication_year: 2026 }] }); }
    assert.ok(url.includes('api.anthropic.com'));
    const body = JSON.parse(options.body);
    aiCall++;
    if (aiCall === 1) return Response.json({ content: [{ type: 'text', text: JSON.stringify({ paper_title: 'Test manuscript', authors: names.map(name => ({ name, institution: 'Institute' })) }) }] });
    if (aiCall === 2) return Response.json({ content: [{ type: 'text', text: 'Relevant research.', citations: [{ type: 'web_search_result_location', url: sources[0].url, title: 'CV' }] }] });
    assert.ok(!body.messages[0].content.includes('h-index'));
    const report = rawReport();
    report.conflict_of_interest.findings[0].source_ids = ['S10'];
    report.expertise.findings[0].source_ids = ['S9'];
    report.author_checks = names.map(name => ({ name, assessment: 'no_conflict_found', description: 'Investigated pairwise relationship.', source_ids: ['S10'], confidence: 'medium' }));
    return Response.json({ content: [{ type: 'text', text: JSON.stringify(report) }] });
  });
  const args = { paperText: 'Test manuscript with complete authors and abstract.', reviewerName: 'Jane Jones', reviewerAffiliation: '', authorNames: [], provider: 'anthropic', model: 'test-model', apiKey: 'mock', onStatus: () => {}, onStep: () => {} };
  const preparation = await prepareIdentities(args);
  assert.equal(preparation.people.length, 8);
  assert.ok(preparation.people.every(p => !p.profile));
  const confirmed = preparation.people.map(p => ({ ...p, profile: p.candidates[1] }));
  const report = await runAnalysis({ ...args, people: confirmed, selfReview: 'no', paperTitle: preparation.paperTitle });
  assert.equal(requestedWorks.length, 1);
  assert.ok(requestedWorks[0].includes('author.id:A1&'));
  assert.equal(report.authors.length, 7);
  assert.equal(report.author_checks.length, 7);
  assert.equal(report.sources.length, 10);
  assert.equal(report.overall_recommendation, 'Highly Recommended');
});

test('OpenAlex errors remain explicit and never select a fallback namesake', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    calls++;
    if (url.includes('anthropic')) return Response.json({ content: [{ type: 'text', text: '{"paper_title":"Paper","authors":[{"name":"Alice Adams","institution":""}]}' }] });
    return Response.json({}, { status: 429 });
  });
  const preparation = await prepareIdentities({ paperText: 'Paper', reviewerName: 'Jane Jones', reviewerAffiliation: '', authorNames: [], provider: 'anthropic', model: 'test', apiKey: 'mock', onStatus: () => {} });
  assert.equal(calls, 3);
  assert.ok(preparation.people.every(p => !p.candidates.length && p.lookupError.includes('429')));
});

test('confirmed self-review stops before publication lookup or further AI calls', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('No network calls should occur.'); });
  const report = await runAnalysis({ people, selfReview: 'yes', paperTitle: 'Manuscript' });
  assert.equal(report.overall_recommendation, 'Not Recommended');
  assert.equal(report.overall_score, 0);
});

test('unknown coverage cannot display no conflict and unconfirmed expertise is unscored', () => {
  const options = context();
  options.people[0].profile = null;
  const result = validateEvaluation(rawReport(), options);
  assert.equal(result.conflict_of_interest.verdict, 'Unknown');
  assert.equal(result.conflict_of_interest.score, null);
  assert.equal(result.expertise.score, null);
  assert.equal(result.overall_score, null);
});

test('reviewer background retains sources and cannot silently present unverified claims', () => {
  const raw = rawReport();
  raw.reviewer_background = [{ description: 'PhD at Research Institute, advisor A.', confidence: 'high', source_ids: ['S1'] }];
  const result = validateEvaluation(raw, context());
  assert.deepEqual(result.reviewer_profile.background[0].source_ids, ['S1']);
  raw.reviewer_background[0].source_ids = [];
  assert.equal(validateEvaluation(raw, context()).overall_recommendation, 'Needs Verification');
});
