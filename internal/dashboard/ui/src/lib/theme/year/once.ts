// Fetched once, and the same promise after, so nothing is drawn afresh for
// the days going by.
export function once<T>(load: () => Promise<T>): () => Promise<T> {
  const held: { loading?: Promise<T> } = {};
  return () => (held.loading ??= load());
}
