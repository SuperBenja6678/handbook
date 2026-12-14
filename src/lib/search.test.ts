import { describe, expect, it } from 'vitest';
import { buildSearchIndex, contentMatches, tokenizeQuery } from '@/lib/search';

const index = buildSearchIndex([
  { slug: 'acute-pancreatitis', terms: 'pancreatitis lipase amylase epigastric' },
  { slug: 'hyperkalaemia', terms: 'potassium hyperkalaemia ecg peaked' },
]);

describe('tokenizeQuery', () => {
  it('splits on punctuation and lowercases', () => {
    expect(tokenizeQuery('Lipase, AMYLASE')).toEqual(['lipase', 'amylase']);
  });

  it('drops single characters that would match everything', () => {
    expect(tokenizeQuery('a b c')).toEqual([]);
    expect(tokenizeQuery('a of ii')).toEqual(['of', 'ii']);
  });
});

describe('contentMatches', () => {
  it('matches a word that only appears in the entry text', () => {
    expect(contentMatches(index, 'acute-pancreatitis', ['lipase'])).toBe(true);
  });

  it('requires every token to match', () => {
    expect(contentMatches(index, 'acute-pancreatitis', ['lipase', 'potassium'])).toBe(false);
  });

  it('matches on a prefix so partial typing still finds the topic', () => {
    expect(contentMatches(index, 'hyperkalaemia', ['hyperkal'])).toBe(true);
  });

  it('is false without an index or tokens', () => {
    expect(contentMatches(null, 'hyperkalaemia', ['ecg'])).toBe(false);
    expect(contentMatches(index, 'hyperkalaemia', [])).toBe(false);
    expect(contentMatches(index, 'missing-slug', ['ecg'])).toBe(false);
  });
});
