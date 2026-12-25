import { describe, expect, it, vi } from 'vitest';
vi.mock('../api', () => ({ signPublished: vi.fn(), versionFile: vi.fn() }));
import { fixedWhenMasked, versionManifest } from './versionManifest';
import { signPublished, versionFile } from '../api';

const page = (ops: Array<{ op: string }>) => ({
  html: { url: 'assets/p.html', live: { url: 'assets/l.json' }, ops },
});

describe('VE-01 : aperçu d’une version publiée', () => {
  it('contenu masqué ou remplacé : la copie fixe seule, comme pour un visiteur', () => {
    const m = fixedWhenMasked({ steps: [page([{ op: 'hide' }]), page([{ op: 'link' }]), {}] });
    expect(m.steps[0]).toMatchObject({ html: { live: null } });
    expect(m.steps[1]).toMatchObject({ html: { live: { url: 'assets/l.json' } } });
  });
  it('fichier de la version absent, illisible ou images non signées : pas d’aperçu', async () => {
    vi.mocked(versionFile).mockResolvedValueOnce({ data: null, error: new Error('404') } as never);
    expect(await versionManifest('d', 1)).toBeNull();
    vi.mocked(versionFile).mockResolvedValueOnce({ data: new Blob(['{']), error: null } as never);
    expect(await versionManifest('d', 1)).toBeNull();
    vi.mocked(versionFile).mockResolvedValueOnce({
      data: new Blob([JSON.stringify({ steps: [{ image: { url: 'assets/a.webp' } }] })]),
      error: null,
    } as never);
    vi.mocked(signPublished).mockResolvedValueOnce({ data: null, error: new Error('x') } as never);
    expect(await versionManifest('d', 1)).toBeNull();
  });
});
