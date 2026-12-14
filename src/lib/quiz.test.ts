import { describe, expect, it } from 'vitest';
import { shuffle, withShuffledOptions } from '@/lib/quiz';
import type { QuizQuestion } from '@/lib/types';

const question: QuizQuestion = {
  id: 'q1',
  topic: 'Acute Pancreatitis',
  slug: 'acute-pancreatitis',
  system: 'Gastroenterology',
  angle: 'diagnose',
  stem: 'A 45-year-old with epigastric pain...',
  options: ['Lipase', 'Amylase', 'CT abdomen', 'CRP', 'LFTs'],
  answerIndex: 0,
  explanation: 'Lipase is more specific.',
  difficulty: 'medium',
};

describe('shuffle', () => {
  it('keeps every element and does not mutate the input', () => {
    const input = [1, 2, 3, 4, 5];
    const output = shuffle(input);
    expect(output).toHaveLength(input.length);
    expect([...output].sort()).toEqual([...input].sort());
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('withShuffledOptions', () => {
  it('keeps the answer key pointing at the correct option', () => {
    for (let run = 0; run < 200; run++) {
      const shuffled = withShuffledOptions(question);
      expect(shuffled.options[shuffled.answerIndex]).toBe('Lipase');
    }
  });

  it('preserves the option set and does not mutate the question', () => {
    const shuffled = withShuffledOptions(question);
    expect([...shuffled.options].sort()).toEqual([...question.options].sort());
    expect(question.answerIndex).toBe(0);
    expect(question.options[0]).toBe('Lipase');
  });

  it('actually reorders for at least some runs', () => {
    const orders = new Set<string>();
    for (let run = 0; run < 50; run++) {
      orders.add(withShuffledOptions(question).options.join('|'));
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});
