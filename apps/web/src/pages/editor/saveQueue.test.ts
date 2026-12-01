import { describe, expect, it } from 'vitest';
import { createSaveQueue, requeue, type Pending, type SaveState } from './saveQueue';

/** Base fictive : chaque ligne écrite, et un réseau qu'on peut couper. */
function bench() {
  const db = new Map<string, Record<string, unknown>>();
  const sent: Pending[] = [];
  const states: SaveState[] = [];
  let failNext = 0;
  let gate: Promise<void> | null = null;
  const q = createSaveQueue({
    write: async (item) => {
      sent.push(item);
      if (gate) await gate;
      if (failNext > 0) {
        failNext--;
        throw new Error('réseau coupé');
      }
      const k = `${item.table}:${item.id}`;
      db.set(k, { ...(db.get(k) ?? {}), ...item.patch });
    },
    onState: (s) => states.push(s),
  });
  return {
    q,
    db,
    sent,
    states,
    fail: (n = 1) => (failNext = n),
    hold() {
      let open!: () => void;
      gate = new Promise((r) => (open = r));
      return () => {
        gate = null;
        open();
      };
    },
  };
}

describe('file d’écriture de l’éditeur', () => {
  it('PATCH refusé, nouvelle frappe sur la même clé, reprise : la valeur la plus récente, sans perte', async () => {
    const b = bench();
    b.q.add('steps', 's1', { title: 'Bonjour', duration: 3 });
    b.fail();
    expect(await b.q.flush()).toBe(false);
    expect(b.states.at(-1)).toBe('error');
    expect(b.db.size).toBe(0);
    // L'écriture refusée est remise dans la file
    expect(b.q.pending()).toEqual([{ table: 'steps', id: 's1', patch: { title: 'Bonjour', duration: 3 } }]);
    // Nouvelle frappe sur la même clé : elle l'emporte, l'autre champ refusé est gardé
    b.q.add('steps', 's1', { title: 'Bonjour à tous' });
    expect(await b.q.flush()).toBe(true);
    expect(b.states.at(-1)).toBe('saved');
    expect(b.db.get('steps:s1')).toEqual({ title: 'Bonjour à tous', duration: 3 });
    // Un seul envoi réussi pour cette ligne : pas de doublon
    expect(b.sent.filter((s) => s.id === 's1')).toHaveLength(2); // 1 refusé + 1 reprise
    expect(b.q.pending()).toEqual([]);
  });

  it('frappe pendant l’envoi qui échoue : la valeur récente n’est pas écrasée par la valeur refusée', async () => {
    const b = bench();
    b.q.add('hotspots', 'h1', { text: 'A' });
    b.fail();
    const open = b.hold();
    const first = b.q.flush();
    await Promise.resolve();
    b.q.add('hotspots', 'h1', { text: 'AB' }); // arrive pendant l'envoi
    open();
    expect(await first).toBe(false);
    expect(b.q.pending()).toEqual([{ table: 'hotspots', id: 'h1', patch: { text: 'AB' } }]);
    expect(await b.q.flush()).toBe(true);
    expect(b.db.get('hotspots:h1')).toEqual({ text: 'AB' });
  });

  it('échec au milieu d’un lot : les lignes déjà écrites ne sont pas renvoyées, les suivantes sont gardées', async () => {
    const b = bench();
    let calls = 0;
    const q = createSaveQueue({
      write: async (item) => {
        calls++;
        if (calls === 2) throw new Error('refusé');
        b.db.set(`${item.table}:${item.id}`, item.patch);
      },
    });
    q.add('steps', 'a', { title: 'A' });
    q.add('steps', 'b', { title: 'B' });
    q.add('steps', 'c', { title: 'C' });
    expect(await q.flush()).toBe(false);
    expect(q.pending().map((p) => p.id)).toEqual(['b', 'c']);
    expect(await q.flush()).toBe(true);
    expect(calls).toBe(4); // a, b refusé, puis b et c : a n'est jamais renvoyé
    expect([...b.db.keys()]).toEqual(['steps:a', 'steps:b', 'steps:c']);
  });

  it('deux flush simultanés ne se chevauchent pas : l’ordre des écritures est gardé', async () => {
    const b = bench();
    b.q.add('demos', 'd', { title: 'v1' });
    const open = b.hold();
    const f1 = b.q.flush();
    await Promise.resolve(); // l'envoi de v1 a commencé
    b.q.add('demos', 'd', { title: 'v2' });
    const f2 = b.q.flush();
    open();
    await Promise.all([f1, f2]);
    expect(b.sent.map((s) => s.patch.title)).toEqual(['v1', 'v2']);
    expect(b.db.get('demos:d')).toEqual({ title: 'v2' });
    expect(b.states.at(-1)).toBe('saved');
  });

  it('requeue garde la priorité aux champs plus récents', () => {
    const file = new Map<string, Pending>([
      ['steps:s', { table: 'steps', id: 's', patch: { title: 'neuf' } }],
    ]);
    requeue(file, [{ table: 'steps', id: 's', patch: { title: 'ancien', hidden: true } }]);
    expect(file.get('steps:s')?.patch).toEqual({ title: 'neuf', hidden: true });
  });
});
