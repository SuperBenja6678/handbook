import type { QuizQuestion } from '@/lib/types';

/** Fisher–Yates; returns a new array. */
export function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Shuffle a question's options and move `answerIndex` with them.
 *
 * Questions are generated with the correct answer in a fixed position, so a
 * deck that keeps the original order teaches the position rather than the
 * answer. The answer key has to be remapped or every reshuffled question would
 * mark the wrong option correct.
 */
export function withShuffledOptions(question: QuizQuestion): QuizQuestion {
  const order = shuffle(question.options.map((_, i) => i));
  return {
    ...question,
    options: order.map(i => question.options[i]),
    answerIndex: order.indexOf(question.answerIndex),
  };
}
