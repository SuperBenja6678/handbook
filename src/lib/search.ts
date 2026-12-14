/**
 * Full-text search over topic content.
 *
 * The sidebar can match titles, systems and sub-systems with the manifest it
 * already has. Content search ("lipase", "thunderclap") needs the entry text,
 * so `public/data/search-index.json` carries a small bag of distinctive tokens
 * per topic, built by `scripts/build_search_index.py`. It is fetched on demand
 * — the first time a query is typed — and never blocks the initial page.
 */

export interface SearchIndexRow {
  slug: string;
  terms: string;
}

export type SearchIndex = Map<string, string[]>;

export const MIN_QUERY_LENGTH = 2;

export function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(token => token.length >= MIN_QUERY_LENGTH);
}

export function buildSearchIndex(rows: SearchIndexRow[]): SearchIndex {
  const index: SearchIndex = new Map();
  for (const row of rows) {
    if (!row?.slug || typeof row.terms !== 'string') continue;
    index.set(row.slug, row.terms.split(' ').filter(Boolean));
  }
  return index;
}

/** True when every query token appears in (or prefixes) a term for the topic. */
export function contentMatches(index: SearchIndex | null, slug: string, tokens: string[]): boolean {
  if (!index || tokens.length === 0) return false;
  const terms = index.get(slug);
  if (!terms || terms.length === 0) return false;
  return tokens.every(token => terms.some(term => term.startsWith(token)));
}
