import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * D5 et D22 (16/12) : l'extension est en français seul, ses textes anglais sont mis de côté dans
 * archive/extension (voir son README). Garde : même avec un navigateur en anglais, tous les textes sont les
 * textes français ; aucun fichier anglais ne revient dans l'extension, aucun code ne choisit la langue d'après
 * navigator.language.
 */
const ROOT = resolve(__dirname, '..');
const MSG = "D22 : l'anglais de l'extension est mis de côté dans archive/extension";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'node_modules' ? [] : files(p);
    return /\.ts$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('extension en français seul (D22)', () => {
  it('navigateur en anglais : textes français partout', async () => {
    vi.stubGlobal('navigator', { language: 'en-US' });
    const [{ strings, lang }, { fr }, { vs }, { vr }, { rs }] = await Promise.all([
      import('./i18n'),
      import('./frStrings'),
      import('./verifyStrings'),
      import('./videoReviewStrings'),
      import('./reviewStrings'),
    ]);
    expect(strings).toBe(fr);
    expect(lang).toBe('fr');
    expect(vs.title).toBe('Vérifier avant l’envoi');
    // Revue du 31/12 (X2-05) : un seul titre pour les trois écrans, un seul nom pour abandonner une capture
    expect(rs.pageTitle).toBe('Vérifier avant l’envoi');
    expect(vr.title).toBe('Vérifier avant l’envoi');
    expect(rs.cancel).toBe('Supprimer la capture');
    expect(vr).toBeTypeOf('object');
    expect(JSON.stringify(vr)).not.toMatch(/"Send"|Delete the recording/);
  });
  it('aucun fichier anglais dans l’extension', () => {
    expect(existsSync(join(ROOT, 'lib/enStrings.ts')), MSG).toBe(false);
  });
  it('aucun code ne choisit la langue d’après navigator.language, ni n’importe un texte anglais', () => {
    const bad = [...files(join(ROOT, 'lib')), ...files(join(ROOT, 'entrypoints'))]
      .map((f) => relative(ROOT, f))
      .filter((f) => {
        const src = readFileSync(join(ROOT, f), 'utf8');
        return /navigator\??\.language/.test(src) || /from ['"][^'"]*(enStrings|\.en)['"]/.test(src);
      });
    expect(bad, MSG).toEqual([]);
  });
});
