import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { versionAtLeast } from './extensionLink';

const session = vi.hoisted(() => ({ user: null as string | null }));
vi.mock('./env', async (load) => ({ ...(await load<object>()), EXTENSION_ID: 'a'.repeat(32) }));
vi.mock('./supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: session.user ? { user: { id: session.user } } : null } }),
    },
  },
}));

describe('version de l’extension (EXT-02 §8)', () => {
  it('compare les trois nombres, pas les chaînes', () => {
    expect(versionAtLeast('0.3.0', '0.3.0')).toBe(true);
    expect(versionAtLeast('0.10.0', '0.3.0')).toBe(true);
    expect(versionAtLeast('1.0.0', '0.3.0')).toBe(true);
    expect(versionAtLeast('0.2.9', '0.3.0')).toBe(false);
    expect(versionAtLeast('0.2', '0.3.0')).toBe(false);
  });
});

describe('capture en direct : le compte de l’app part avec chaque message', () => {
  const ME = '0b5c1f0e-0000-4000-8000-0000000000aa';
  const STEP = '0b5c1f0e-0000-4000-8000-000000000101';
  type Msg = { type: string; user?: string };
  let sent: Msg[] = [];
  /** Extension simulée ; module relu à chaque test (il retient une extension ancienne). */
  const extension = async (answer: (m: Msg) => object) => {
    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage: (_id: string, m: Msg, cb: (r: object) => void) => {
          sent.push(m);
          cb(answer(m));
        },
      },
    });
    vi.resetModules();
    return import('./extensionLink');
  };
  beforeEach(() => {
    sent = [];
    session.user = ME;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('les trois messages le portent', async () => {
    const x = await extension(() => ({ ok: true }));
    await x.askLive(null, []);
    await x.askLiveImage(STEP);
    await x.focusLive();
    expect(sent.map((m) => [m.type, m.user])).toEqual([
      ['fd:live', ME],
      ['fd:live-image', ME],
      ['fd:live-focus', ME],
    ]);
  });

  it('autre compte : refus rendu tel quel, jamais redemandé sans le compte', async () => {
    const x = await extension(() => ({ ok: false, error: 'account' }));
    expect(await x.askLive(null, [])).toEqual({ ok: false, error: 'account' });
    expect(sent).toHaveLength(1);
  });

  it('extension plus ancienne : redemandé sans le compte, puis directement', async () => {
    const x = await extension((m) => (m.user ? { ok: false, error: 'schema' } : { ok: true }));
    expect(await x.askLive(null, [])).toEqual({ ok: true });
    await x.askLive(null, []);
    expect(sent.map((m) => m.user)).toEqual([ME, undefined, undefined]);
  });

  it('sans session : rien n’est demandé', async () => {
    session.user = null;
    const x = await extension(() => ({ ok: true }));
    expect(await x.askLive(null, [])).toEqual({ ok: false, error: 'account' });
    expect(sent).toEqual([]);
  });
});
