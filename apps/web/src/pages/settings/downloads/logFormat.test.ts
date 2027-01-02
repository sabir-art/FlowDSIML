import { describe, expect, it, vi } from 'vitest';
import type { LogRow } from './api';
import { logCsv, logCsvName, logDate, logSize, logWhy, logWho } from './logFormat';

const t = (key: string, opts?: Record<string, unknown>) =>
  opts && 'name' in opts ? `${key}(${String(opts.name)})` : key;

const row = (o: Partial<LogRow> = {}): LogRow => ({
  id: 'l-1',
  created_at: '2026-12-15T13:32:08Z',
  format: 'pdf',
  origin: 'server',
  result: 'ok',
  reason: null,
  size_bytes: 2_400_000,
  demo_id: 'd-1',
  demo_title: 'Onboarding CRM',
  version_number: 12,
  actor_id: 'u-1',
  api_key_id: null,
  actor_name: 'Camille Durand',
  actor_email: 'camille@acme.example',
  key_name: null,
  actor_member: true,
  demo_live: true,
  ...o,
});

describe('journal des téléchargements : mise en forme', () => {
  it('date : « 15 déc. · 14:32 », avec l’année si elle est passée, espaces insécables', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 31) });
    const iso = new Date(2026, 11, 15, 14, 32).toISOString();
    expect(logDate(iso, 'fr')).toBe('15 déc. · 14:32');
    vi.setSystemTime(new Date(2027, 0, 1));
    expect(logDate(iso, 'fr')).toBe('15 déc. 2026 · 14:32');
    expect(logDate(iso, 'en')).toBe('15 Dec 2026 · 14:32');
    expect(logDate(new Date(2026, 11, 12, 8, 57).toISOString(), 'fr')).toBe('12 déc. 2026 · 08:57');
    vi.useRealTimers();
  });

  it('taille : Ko, Mo, Go en français ; KB, MB en anglais', () => {
    expect(logSize(840_000, 'fr')).toBe('840 Ko');
    expect(logSize(2_400_000, 'fr')).toBe('2,4 Mo');
    expect(logSize(1_100_000_000, 'fr')).toBe('1,1 Go');
    expect(logSize(2_400_000, 'en')).toBe('2.4 MB');
  });

  it('raison : rien pour « Téléchargé » ; cause puis « aucun fichier » pour un refus ; échec', () => {
    expect(logWhy(t, row())).toBeNull();
    expect(logWhy(t, row({ result: 'refused', reason: 'rate' }))).toBe(
      'downloads.why.rate downloads.why.noFile',
    );
    expect(logWhy(t, row({ result: 'refused', reason: null }))).toBe(
      'downloads.why.unknown downloads.why.noFile',
    );
    expect(logWhy(t, row({ result: 'failed', reason: 'failed' }))).toBe('downloads.why.failed');
  });

  it('membre : clé d’accès, membre, ancien membre sans nom', () => {
    expect(logWho(t, row({ api_key_id: 'k-1', key_name: 'LMS Acme' }))).toBe('downloads.key(LMS Acme)');
    expect(logWho(t, row())).toBe('Camille Durand');
    expect(logWho(t, row({ actor_name: '', actor_email: '' }))).toBe('downloads.formerMember');
  });

  it('CSV : BOM, « ; », colonnes de la spec, guillemets, formule neutralisée, export du journal', () => {
    const csv = logCsv(t, [
      row({ demo_title: 'Devis; "client"' }),
      row({
        format: 'csv',
        demo_id: null,
        demo_title: null,
        version_number: null,
        size_bytes: null,
        origin: 'client',
      }),
      row({ demo_title: '=HYPERLINK("x")', result: 'refused', reason: 'rule', size_bytes: null }),
    ]);
    const lines = csv.split('\r\n');
    expect(
      csv.startsWith(
        '\ufeffdate_iso;membre;email;cle_acces;demo;demo_id;version;format;taille_octets;origine;resultat;raison',
      ),
    ).toBe(true);
    expect(lines[1]).toBe(
      '2026-12-15T13:32:08Z;Camille Durand;camille@acme.example;;"Devis; ""client""";d-1;12;pdf;2400000;serveur;downloads.result.ok;',
    );
    expect(lines[2]).toContain(';downloads.logExport;;;csv;;navigateur;');
    expect(lines[3]).toContain(`;"'=HYPERLINK(""x"")";`);
    expect(lines[3]!.endsWith(';downloads.result.refused;downloads.why.rule downloads.why.noFile')).toBe(
      true,
    );
  });

  it('nom du fichier : telechargements-{espace}-{AAAA-MM-JJ}.csv', () => {
    expect(logCsvName('Mission Locale Exemple', new Date(2026, 11, 5))).toBe(
      'telechargements-mission-locale-exemple-2026-12-05.csv',
    );
  });
});
