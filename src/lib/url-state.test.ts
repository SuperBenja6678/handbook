import { describe, expect, it } from 'vitest';
import { buildRouteUrl, parseRoute } from '@/lib/url-state';

describe('parseRoute', () => {
  it('reads topic, system, quiz and mode out of the query string', () => {
    expect(parseRoute('?topic=acute-pancreatitis&mode=study')).toEqual({
      topic: 'acute-pancreatitis',
      system: null,
      quiz: null,
      mode: 'STUDY',
    });
  });

  it('defaults to an empty ward view', () => {
    expect(parseRoute('')).toEqual({ topic: null, system: null, quiz: null, mode: 'WARD' });
  });

  it('ignores an unknown mode instead of rendering a blank entry', () => {
    expect(parseRoute('?topic=x&mode=sideways').mode).toBe('WARD');
  });
});

describe('buildRouteUrl', () => {
  it('round-trips a topic deep link', () => {
    const url = buildRouteUrl('/', { topic: 'acute-pancreatitis', system: null, quiz: null, mode: 'STUDY' });
    expect(url).toBe('/?topic=acute-pancreatitis&mode=study');
    expect(parseRoute(url.slice(1))).toEqual({
      topic: 'acute-pancreatitis',
      system: null,
      quiz: null,
      mode: 'STUDY',
    });
  });

  it('keeps the default view at a bare path', () => {
    expect(buildRouteUrl('/', { topic: null, system: null, quiz: null, mode: 'WARD' })).toBe('/');
  });

  it('omits the mode for a system list or quiz view', () => {
    expect(buildRouteUrl('/', { topic: null, system: 'Cardiology', quiz: null, mode: 'WARD' })).toBe(
      '/?system=Cardiology',
    );
    expect(buildRouteUrl('/', { topic: null, system: null, quiz: 'Cardiology', mode: 'WARD' })).toBe(
      '/?quiz=Cardiology',
    );
  });
});
