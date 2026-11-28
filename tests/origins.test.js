import test from 'node:test';
import assert from 'node:assert/strict';
import { traceOrigins, validateOriginReport } from '../src/lib/origins.js';
const context = { claim: 'A specific scientific claim', type: 'statement', scope: '' };
const sources = [{ id: 'S1', url: 'https://example.org/original', title: 'Original' }];
test('timeline orders dates, preserves unknowns and strips fabricated sources', () => {
  const report = validateOriginReport({ summary: 'Qualified account', candidates: [
    { title: 'Undated', year: '1800', source_ids: ['invented'] },
    { title: 'Later', year: 1900, source_ids: ['S1', 'S1'] },
    { title: 'Earlier', year: 1800, source_ids: ['S1'] },
    { title: 'Ancient', year: -300, category: 'precursor' },
    { title: 'Future', year: 9999 },
  ] }, sources, context);
  assert.deepEqual(report.candidates.map(c => c.year), [-300, 1800, 1900, null, null]);
  assert.deepEqual(report.candidates[2].source_ids, ['S1']);
  assert.equal(report.candidates[3].status, 'Unverified lead');
  assert.ok(report.warnings.some(w => w.includes('unknown source')));
});
test('malformed reports fail explicitly and empty results stay empty', () => {
  assert.throws(() => validateOriginReport({ summary: 'x' }, [], context), /invalid timeline/);
  const report = validateOriginReport({ summary: 'Nothing found', candidates: [] }, [], context);
  assert.equal(report.candidates.length, 0);
  assert.ok(report.warnings.some(w => w.includes('No provider citation')));
});
test('research challenges first pass, retains both source registries and structures without search', async () => {
  const calls = [];
  const statuses = [];
  const responses = [
    { text: 'First candidate from 1900', sources: [{ url: 'https://example.org/one', title: 'One' }], warnings: [] },
    { text: 'Earlier candidate from 1800', sources: [{ url: 'https://example.org/two', title: 'Two' }], warnings: ['Access gap'] },
    { text: JSON.stringify({ summary: 'Earlier candidate found', candidates: [{ title: 'Two', year: 1800, source_ids: ['S2'] }] }), warnings: [] },
  ];
  const result = await traceOrigins({ ...context, ai: async call => { calls.push(call); return responses[calls.length - 1]; }, onStatus: s => statuses.push(s) });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].useSearch, true);
  assert.equal(calls[1].useSearch, true);
  assert.match(calls[1].userPrompt, /First candidate from 1900/);
  assert.equal(calls[2].useSearch, undefined);
  assert.equal(result.sources.length, 2);
  assert.deepEqual(result.candidates[0].source_ids, ['S2']);
  assert.ok(result.warnings.includes('Access gap'));
  assert.equal(statuses.length, 3);
});
test('invalid input and search failures cannot produce a report', async () => {
  await assert.rejects(traceOrigins({ ...context, claim: 'x' }), /specific claim/);
  await assert.rejects(traceOrigins({ ...context, ai: async () => { throw new Error('Search failed'); } }), /Search failed/);
});
