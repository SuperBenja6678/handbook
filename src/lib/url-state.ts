/**
 * URL <-> view state.
 *
 * The viewer is a single page, so the current topic, system, entry mode and
 * system quiz live in the query string: `/?topic=acute-pancreatitis&mode=study`.
 * That makes a topic linkable, survives a refresh, and lets the browser's back
 * button walk through the reader's navigation.
 */

import type { EntryMode } from '@/lib/types';

export interface RouteState {
  topic: string | null;
  system: string | null;
  quiz: string | null;
  mode: EntryMode;
}

const MODES: EntryMode[] = ['WARD', 'STUDY', 'QUIZ'];

export function parseRoute(search: string): RouteState {
  const params = new URLSearchParams(search);
  const mode = (params.get('mode') ?? '').toUpperCase() as EntryMode;
  return {
    topic: params.get('topic') || null,
    system: params.get('system') || null,
    quiz: params.get('quiz') || null,
    mode: MODES.includes(mode) ? mode : 'WARD',
  };
}

export function buildRouteUrl(pathname: string, state: RouteState): string {
  const params = new URLSearchParams();
  if (state.topic) params.set('topic', state.topic);
  if (state.system) params.set('system', state.system);
  if (state.quiz) params.set('quiz', state.quiz);
  if (state.mode !== 'WARD' && state.topic) params.set('mode', state.mode.toLowerCase());
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
