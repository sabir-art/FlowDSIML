import { describe, expect, it } from 'vitest';
import {
  badgeOf,
  currentPage,
  nextPass,
  pageCaptured,
  pageFailed,
  remaining,
  resumeSeries,
  retrySeries,
  startSeries,
  stopSeries,
} from './linkedSeries';

const p = (n: number) => ({ url: `https://x.test/p${n}`, title: `Page ${n}` });
const pages = (n: number) => Array.from({ length: n }, (_, i) => p(i + 1));

describe('capture en série des pages liées (variante B)', () => {
  it('passe de 20 pages au plus, le reste pour la passe suivante', () => {
    const s = startSeries(pages(23), [p(99)]);
    expect(s.queue).toHaveLength(20);
    expect(s.rest).toHaveLength(3);
    expect(s.unchecked).toEqual([p(99)]);
    expect(currentPage(s)).toEqual(p(1));
    expect(badgeOf(s, 23)).toBe(0);
  });
  it('page ajoutée, page en échec, fin en erreur, Réessayer ne relance que les échecs', () => {
    let s = startSeries(pages(3), []);
    s = pageCaptured(s);
    s = pageFailed(s, '404');
    s = pageCaptured(s);
    expect(s.status).toBe('error');
    expect(s.added.map((x) => x.title)).toEqual(['Page 1', 'Page 3']);
    expect(s.failed).toEqual([{ ...p(2), reason: '404' }]);
    expect(badgeOf(s, 0)).toBe(1);
    s = retrySeries(s);
    expect(s.status).toBe('running');
    expect(s.queue).toEqual([p(2)]);
    s = pageCaptured(s);
    expect(s.status).toBe('done');
    expect(s.added).toHaveLength(3);
  });
  it('Arrêter garde les pages ajoutées ; Reprendre continue ; passe suivante', () => {
    let s = startSeries(pages(22), []);
    s = pageCaptured(pageCaptured(s));
    s = stopSeries(s);
    expect(s.status).toBe('stopped');
    expect(remaining(s)).toHaveLength(18);
    expect(badgeOf(s, 0)).toBe(18);
    s = resumeSeries(s);
    expect(currentPage(s)).toEqual(p(3));
    for (let k = 0; k < 18; k++) s = pageCaptured(s);
    expect(s.status).toBe('done');
    expect(s.rest).toHaveLength(2);
    s = nextPass(s);
    expect(s.queue).toEqual([p(21), p(22)]);
    s = pageCaptured(pageCaptured(s));
    expect(s.added).toHaveLength(22);
  });
  it('une page décochée puis capturée dans une autre passe sort des décochées', () => {
    const s = startSeries([p(1)], [p(2)]);
    expect(startSeries([p(2)], [], s).unchecked).toEqual([]);
  });
});

describe('pages ajoutées par passe', () => {
  it('le compteur de la passe repart de zéro à chaque passe ; le total est gardé', () => {
    let s = startSeries([{ url: 'https://x.test/a', title: 'A' }], []);
    s = pageCaptured(s);
    expect(s.passAdded).toBe(1);
    s = startSeries(
      [
        { url: 'https://x.test/b', title: 'B' },
        { url: 'https://x.test/c', title: 'C' },
      ],
      [],
      s,
    );
    expect(s.passAdded).toBe(0);
    s = stopSeries(pageCaptured(s));
    expect(s.passAdded).toBe(1);
    expect(s.added).toHaveLength(2);
  });
});
