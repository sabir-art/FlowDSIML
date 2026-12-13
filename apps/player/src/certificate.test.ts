import { afterEach, describe, expect, it, vi } from 'vitest';

// Rendu PDF remplacé : on ne garde que les options passées (dont la langue déclarée)
const renderPdf = vi.fn(async (..._args: unknown[]) => new Uint8Array([37, 80, 68, 70]));
vi.mock('@flowdsiml/exports/pdf-tagged', () => ({
  loadFonts: async () => ({}),
  measureFor: () => ({ width: () => 10, split: (t: string) => [t] }),
  renderPdf,
}));

import { CERTIFICATE_LANG, downloadCertificate } from './certificate';

const info = {
  certificateId: '000042',
  issuedAt: '2026-11-12T10:00:00Z',
  learner: 'Alex Martin',
  path: 'Agenda partagé',
  workspace: 'Mission Locale Exemple',
  validatedAt: '2026-11-04T11:00:00Z',
  modules: [{ title: 'Partager un agenda', best: null }],
};

describe('attestation de suivi : langue du PDF', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('déclare fr-FR même quand le navigateur est en anglais (texte écrit en français)', async () => {
    vi.stubGlobal('navigator', { ...navigator, language: 'en-US', languages: ['en-US'] });
    URL.createObjectURL = () => 'blob:attestation';
    URL.revokeObjectURL = () => undefined;
    // Téléchargement simulé : jsdom ne suit pas un lien blob:
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await downloadCertificate(info as Parameters<typeof downloadCertificate>[0], null);
    expect(CERTIFICATE_LANG).toBe('fr-FR');
    const opts = renderPdf.mock.calls[0]![1] as { lang: string; title: string };
    expect(opts.lang).toBe('fr-FR');
    expect(opts.title).toBe('Attestation de suivi · Agenda partagé');
  });

  it('ATT-01 §2 bis : toutes les pages de l’attestation sont rendues (formation de 30 modules)', async () => {
    renderPdf.mockClear();
    URL.createObjectURL = () => 'blob:attestation';
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const modules = Array.from({ length: 30 }, (_, i) => ({ title: `Module ${i + 1}`, best: null }));
    await downloadCertificate({ ...info, modules } as Parameters<typeof downloadCertificate>[0], null);
    const pages = renderPdf.mock.calls[0]![0] as Array<{ kind: string }>;
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.every((p) => p.kind === 'certificate')).toBe(true);
  });
});
