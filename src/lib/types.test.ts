import { describe, expect, it } from 'vitest';
import {
  STUDY_SECTION_META,
  WARD_SECTION_META,
  findSectionContent,
  normalizeSectionName,
  resolveSections,
} from '@/lib/types';

/*
 * These cases come from the shipped data: generated entries drift on
 * punctuation, and a section that fails to match is silently dropped from the
 * page. Each string below is a real key pulled out of public/data/entries.
 */

const PATTERN_RECOGNITION = "1. Pattern Recognition — The Patient You'll See";
const MNEMONICS = '9. High-Yield Mnemonics & Pearls';

describe('normalizeSectionName', () => {
  it('treats curly and straight apostrophes as the same character', () => {
    expect(normalizeSectionName('The Patient You\u2019ll See')).toBe(
      normalizeSectionName("The Patient You'll See"),
    );
  });

  it('treats a non-breaking hyphen as a hyphen', () => {
    expect(normalizeSectionName('9. High\u2011Yield Mnemonics')).toBe(
      normalizeSectionName('9. High-Yield Mnemonics'),
    );
  });

  it('normalizes every dash variant and stray whitespace', () => {
    expect(normalizeSectionName('A \u2014 B\u00a0 \u2013  C')).toBe('a - b - c');
  });
});

describe('findSectionContent', () => {
  it('matches a section whose apostrophe drifted to a curly quote', () => {
    const sections = {
      '1. Pattern Recognition — The Patient You\u2019ll See': 'content',
    };
    expect(findSectionContent(sections, PATTERN_RECOGNITION)).toBe('content');
  });

  it('matches a section whose hyphen drifted to a non-breaking hyphen', () => {
    const sections = { '9. High\u2011Yield Mnemonics & Pearls': 'pearls' };
    expect(findSectionContent(sections, MNEMONICS)).toBe('pearls');
  });

  it('still prefers an exact key when there is one', () => {
    const sections = { Presentation: 'exact', presentation: 'loose' };
    expect(findSectionContent(sections, 'Presentation')).toBe('exact');
  });

  it('returns undefined when the entry genuinely lacks the section', () => {
    expect(findSectionContent({ Presentation: 'x' }, 'Escalation Criteria')).toBeUndefined();
  });
});

describe('resolveSections', () => {
  it('reports the covered and the missing canonical sections separately', () => {
    const resolved = resolveSections(
      { Presentation: 'cough', Investigations: 'CXR' },
      WARD_SECTION_META,
    );
    expect(resolved).toHaveLength(WARD_SECTION_META.length);
    expect(resolved.find(s => s.meta.name === 'Presentation')?.content).toBe('cough');
    expect(resolved.find(s => s.meta.name === 'Escalation Criteria')?.content).toBeUndefined();
  });

  it('covers every study-mode section name with the drift-tolerant matcher', () => {
    const sections: Record<string, string> = {};
    for (const meta of STUDY_SECTION_META) {
      sections[meta.name.replace(/'/g, '\u2019').replace(/-/g, '\u2011')] = 'body';
    }
    const resolved = resolveSections(sections, STUDY_SECTION_META);
    expect(resolved.every(entry => entry.content === 'body')).toBe(true);
  });
});
