import { describe, expect, it } from 'vitest';
import {
  ignoreDetection,
  ignoredDetections,
  ignoredEntries,
  openDetections,
  restoreDetection,
  zoneOver,
} from './detections';

/** Mêmes cas que supabase/tests/detections_couvertes.test.sql. */
const mail = { type: 'email', rect: { x: 0.5, y: 0.1, w: 0.2, h: 0.04 }, blurred: false };
type Args = Parameters<typeof openDetections>[0];
const step = (pii: unknown, blurs: unknown = [], layout?: unknown): Args =>
  ({ element_meta: { pii }, blurs, original: layout ? { layout } : null }) as Args;
const n = (...a: Parameters<typeof step>) => openDetections(step(...a)).length;

describe('ED-01 : données repérées et encore lisibles', () => {
  it('rien dessus : lisible, avec son type et sa boîte', () => {
    const [d] = openDetections(step([mail]));
    expect(d).toMatchObject({ index: 0, type: 'email' });
    expect(d!.rect!.x).toBeCloseTo(0.5);
    expect(d!.rect!.w).toBeCloseTo(0.2);
  });
  it('floutée à la capture ou ignorée : plus signalée', () => {
    expect(n([{ ...mail, blurred: true }])).toBe(0);
    expect(n([{ ...mail, ignored: true }])).toBe(0);
  });
  it('couverte en entier par une zone, pas à moitié ni par une ellipse', () => {
    const zone = { x: 0.49, y: 0.09, w: 0.22, h: 0.06 };
    expect(n([mail], [zone])).toBe(0);
    expect(n([mail], [{ ...zone, w: 0.1 }])).toBe(1);
    expect(n([mail], [{ ...zone, shape: 'ellipse' }])).toBe(1);
  });
  it('changement de format : la boîte suit l’image, ou sort du cadre', () => {
    expect(n([mail], [], { ox: -800, oy: 0, dw: 1000, dh: 500, tw: 500, th: 500 })).toBe(0);
    const large = { ox: 0, oy: 0, dw: 1500, dh: 500, tw: 1000, th: 500 };
    expect(n([mail], [{ x: 0.74, y: 0.09, w: 0.26, h: 0.06 }], large)).toBe(0);
  });
  it('boîte illisible : comptée, sans être montrée', () => {
    const l = openDetections(step([{ type: 'nir' }, { rect: { x: 'a' } }, 7, null]));
    expect(l).toHaveLength(4);
    expect(l.every((d) => d.rect === null)).toBe(true);
    expect(n(undefined)).toBe(0);
    expect(n({})).toBe(0);
  });
  it('bouton ou lien relevé à la capture : son nom à accent est signalé, floutable, et peut être ignoré', () => {
    const rect = { x: 0.1, y: 0.4, w: 0.2, h: 0.05 };
    const meta = (label: string, pii: unknown[] = []) =>
      ({
        element_meta: { pii, targets: [{ id: 't1', label, role: 'link', rect }] },
        blurs: [],
      }) as unknown as Args;
    const s = meta('Fiche de Élodie LEFÈVRE', [mail]);
    expect(openDetections(s).map((d) => [d.index, d.type])).toEqual([
      [0, 'email'],
      [1, 'name'],
    ]);
    expect(openDetections({ ...s, blurs: [zoneOver(rect)] } as unknown as Args)).toHaveLength(1);
    const ignored = { ...s, element_meta: ignoreDetection(s, 1) } as Args;
    expect(openDetections(ignored).map((d) => d.type)).toEqual(['email']);
    expect(ignoredDetections(ignored)).toHaveLength(1);
    // Ignorer une autre donnée ne change pas la liste enregistrée des boutons
    expect((ignoreDetection(s, 0) as { pii: unknown[] }).pii).toHaveLength(1);
    expect(openDetections(meta('Enregistrer'))).toHaveLength(0);
  });
  it('ED-07-c : « Ne plus ignorer » signale de nouveau la donnée, les autres ne bougent pas', () => {
    const s = step([
      mail,
      { ...mail, type: 'name', ignored: true },
      { ...mail, type: 'phone', ignored: true },
    ]);
    expect(ignoredEntries(s)).toEqual([
      { index: 1, type: 'name' },
      { index: 2, type: 'phone' },
    ]);
    const apres = { ...s, element_meta: restoreDetection(s, 1) } as Args;
    expect(openDetections(apres).map((d) => d.type)).toEqual(['email', 'name']);
    expect(ignoredDetections(apres)).toEqual(['phone']);
  });
  it('« Flouter » pose une zone qui couvre la donnée, même au bord', () => {
    expect(n([mail], [zoneOver(mail.rect)])).toBe(0);
    const bord = { x: 0.9, y: 0, w: 0.1, h: 0.03 };
    const z = zoneOver(bord);
    expect(z.x + z.w).toBeLessThanOrEqual(1);
    expect(z.y).toBe(0);
    expect(n([{ ...mail, rect: bord }], [z])).toBe(0);
  });
  it('« Ignorer » garde le reste de element_meta', () => {
    const s = {
      ...step([mail, mail]),
      element_meta: { click: { x: 1 }, pii: [mail, mail] },
    } as unknown as Args;
    const meta = ignoreDetection(s, 1);
    expect(meta).toMatchObject({ click: { x: 1 } });
    const apres = { ...s, element_meta: meta } as Args;
    expect(openDetections(apres).map((d) => d.index)).toEqual([0]);
    expect(ignoredDetections(apres)).toHaveLength(1);
  });
});
