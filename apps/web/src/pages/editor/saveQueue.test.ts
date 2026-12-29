import { afterEach, describe, expect, it, vi } from 'vitest';
import { GIVE_UP_AFTER, createSaveQueue, requeue, type Pending, type SaveState } from './saveQueue';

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
    retryDelays: [],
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

  describe('nouvel essai automatique (5 s, 15 s, 30 s, puis toutes les 30 s)', () => {
    afterEach(() => vi.useRealTimers());

    it('refus serveur sans frappe : l’écriture repart seule, puis la minuterie s’arrête', async () => {
      vi.useFakeTimers();
      const db: Record<string, unknown> = {};
      const at: number[] = [];
      let refusals = 3;
      const states: SaveState[] = [];
      const q = createSaveQueue({
        write: async (item) => {
          at.push(Date.now());
          if (refusals-- > 0) throw new Error('500');
          Object.assign(db, item.patch);
        },
        onState: (s) => states.push(s),
      });
      const t0 = Date.now();
      q.add('steps', 's', { title: 'v' });
      expect(await q.flush()).toBe(false);
      await vi.advanceTimersByTimeAsync(4999);
      expect(at).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1); // 5 s
      expect(at).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(15000); // + 15 s
      expect(at).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(30000); // + 30 s : passe
      expect(at.map((x) => x - t0)).toEqual([0, 5000, 20000, 50000]);
      expect(db).toEqual({ title: 'v' });
      expect(states.at(-1)).toBe('saved');
      // Minuterie annulée : plus aucun essai
      await vi.advanceTimersByTimeAsync(120000);
      expect(at).toHaveLength(4);
    });

    it('au-delà de 3 échecs, un essai toutes les 30 s', async () => {
      vi.useFakeTimers();
      const at: number[] = [];
      const q = createSaveQueue({
        write: async () => {
          at.push(Date.now());
          throw new Error('500');
        },
      });
      const t0 = Date.now();
      q.add('steps', 's', { title: 'v' });
      await q.flush();
      await vi.advanceTimersByTimeAsync(5000 + 15000 + 30000 + 30000 + 30000);
      expect(at.map((x) => x - t0)).toEqual([0, 5000, 20000, 50000, 80000, 110000]);
      q.dispose();
      await vi.advanceTimersByTimeAsync(60000);
      expect(at).toHaveLength(6);
    });

    it('échec définitif après 3 nouveaux essais ratés (50 s) ; le compte repart à zéro après un succès', async () => {
      vi.useFakeTimers();
      let fail = true;
      const seen: Array<[number, number]> = [];
      const q = createSaveQueue({
        write: async () => {
          if (fail) throw new Error('500');
        },
        onError: (_e, n) => seen.push([n, Date.now()]),
      });
      const t0 = Date.now();
      q.add('steps', 's', { title: 'v' });
      await q.flush();
      await vi.advanceTimersByTimeAsync(5000 + 15000 + 30000);
      // L'écriture, puis les nouveaux essais à 5, 20 et 50 s : le 4e échec est définitif
      expect(seen.map(([n, t]) => [n, t - t0])).toEqual([
        [1, 0],
        [2, 5000],
        [3, 20000],
        [4, 50000],
      ]);
      expect(seen.filter(([n]) => n >= GIVE_UP_AFTER).map(([, t]) => t - t0)).toEqual([50000]);
      // Un essai réussit ensuite : un nouvel échec repart de 1
      fail = false;
      await vi.advanceTimersByTimeAsync(30000);
      fail = true;
      q.add('steps', 's', { title: 'w' });
      await q.flush();
      expect(seen.at(-1)![0]).toBe(1);
      q.dispose();
    });

    it('une frappe qui réussit annule la minuterie et remet les délais à zéro', async () => {
      vi.useFakeTimers();
      let fail = true;
      const at: number[] = [];
      const q = createSaveQueue({
        write: async () => {
          at.push(Date.now());
          if (fail) throw new Error('500');
        },
      });
      q.add('steps', 's', { title: 'a' });
      await q.flush();
      fail = false;
      q.add('steps', 's', { title: 'ab' });
      expect(await q.flush()).toBe(true);
      await vi.advanceTimersByTimeAsync(60000);
      expect(at).toHaveLength(2);
      // Nouvel échec : on repart de 5 s
      fail = true;
      const t1 = Date.now();
      q.add('steps', 's', { title: 'abc' });
      await q.flush();
      fail = false;
      await vi.advanceTimersByTimeAsync(5000);
      expect(at.at(-1)! - t1).toBe(5000);
      expect(q.pending()).toEqual([]);
    });

    it('page quittée : la minuterie s’arrête, même si le dernier envoi échoue', async () => {
      vi.useFakeTimers();
      const at: number[] = [];
      const q = createSaveQueue({
        write: async () => {
          at.push(Date.now());
          throw new Error('500');
        },
      });
      q.add('steps', 's', { title: 'v' });
      await q.flush();
      q.dispose();
      q.add('steps', 's', { title: 'v2' });
      await q.flush(); // dernier envoi à la sortie : permis, mais n'arme plus la minuterie
      await vi.advanceTimersByTimeAsync(120000);
      expect(at).toHaveLength(2);
    });

    it('page remontée (StrictMode) : resume() réarme la minuterie', async () => {
      vi.useFakeTimers();
      const at: number[] = [];
      const q = createSaveQueue({
        write: async () => {
          at.push(Date.now());
          throw new Error('500');
        },
      });
      q.dispose();
      q.resume();
      q.add('steps', 's', { title: 'v' });
      await q.flush();
      await vi.advanceTimersByTimeAsync(5000);
      expect(at).toHaveLength(2);
      q.dispose();
    });
  });

  it('busy() : vrai du premier patch à la dernière réponse d’une série, faux ensuite', async () => {
    const reponses: Array<() => void> = [];
    const states: string[] = [];
    const q = createSaveQueue({
      write: () => new Promise<void>((r) => reponses.push(r)),
      onState: (s) => states.push(s),
    });
    expect(q.busy()).toBe(false);
    for (const id of ['a', 'b', 'c']) q.add('steps', id, { title: 'v' });
    expect(q.busy()).toBe(true);
    const fin = q.flush();
    for (let i = 0; i < 3; i++) {
      await vi.waitFor(() => expect(reponses).toHaveLength(i + 1));
      expect(q.busy()).toBe(true);
      expect(states).toEqual(['saving']);
      reponses[i]!();
    }
    await fin;
    expect(q.busy()).toBe(false);
    expect(states).toEqual(['saving', 'saved']);
  });

  it('busy() : reste vrai après un refus, l’écriture attend son nouvel essai', async () => {
    const q = createSaveQueue({ write: () => Promise.reject(new Error('500')), retryDelays: [] });
    q.add('steps', 'a', { title: 'v' });
    await q.flush();
    expect(q.busy()).toBe(true);
  });
});
