// Calendar dates are not local times. A strict ISO date-only string parses at
// UTC midnight; the round trip rejects dates that Date would roll forward.
export function parseCivilDateUtc(value) {
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const midnight = new Date(value);
  const epoch = +midnight;
  return Number.isFinite(epoch) && midnight.toISOString().slice(0, 10) === value ? epoch : NaN;
}

export const isValidCivilDate = value => Number.isFinite(parseCivilDateUtc(value));
