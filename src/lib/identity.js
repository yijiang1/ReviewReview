// Names help flag ambiguity; only editor confirmation or a shared confirmed ID
// establishes that two records refer to the same person.
export function normalizeName(name) {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ');
}

export function compareNames(first, second) {
  const a = normalizeName(first);
  const b = normalizeName(second);
  if (!a || !b) return 'different';
  if (a === b) return 'exact';
  const left = a.split(' ');
  const right = b.split(' ');
  if (left.length < 2 || right.length < 2 || left.at(-1) !== right.at(-1)) return 'different';
  return left[0][0] === right[0][0] ? 'possible' : 'different';
}

export function isConfirmedSelfReview(people, selfReview) {
  const reviewerId = people[0]?.profile?.id;
  return selfReview === 'yes' || Boolean(reviewerId && people.slice(1).some(p => p.profile?.id === reviewerId));
}

export function parseAuthorNames(text) {
  return [...new Set(text.split('\n').map(n => n.trim()).filter(Boolean))];
}
