import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF, planCertificate, planDemoPdf, type Page } from './layout';
import type { ExportDemo } from './model';
import { pdfkitMeasure, renderTaggedPdf, type PdfKitCtor, type TaggedFontFiles } from './pdfTagged';

const PDFDocument = createRequire(import.meta.url)('pdfkit') as PdfKitCtor;
const font = (f: string) => new Uint8Array(readFileSync(new URL(`../fonts/${f}`, import.meta.url)));
const fonts: TaggedFontFiles = {
  regular: font('PlusJakartaSans-Regular.ttf'),
  bold: font('PlusJakartaSans-Bold.ttf'),
  extrabold: font('PlusJakartaSans-ExtraBold.ttf'),
};
// PNG 1 × 1 transparent
const png = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64',
  ),
);
const demo = (n: number): ExportDemo => ({
  title: 'Créer une fiche usager',
  workspace: 'Mission Locale Exemple',
  brand: '#A3195B',
  logo: null,
  version: 3,
  url: 'https://tutos.example/d/fiche',
  context: 'Formation « Logiciel métier »',
  showBranding: false,
  steps: Array.from({ length: n }, (_, i) => ({
    title: `Étape ${i + 1} : cliquer sur le bouton`,
    text: 'Le formulaire s’ouvre dans un panneau à droite.',
    imageUrl: 'assets/s.webp',
    width: 1280,
    height: 800,
    target: { x: 0.4, y: 0.3, w: 0.1, h: 0.05 },
  })),
});

describe('renderTaggedPdf (L35)', () => {
  it('produit un PDF balisé : structure, titres, figures avec texte alternatif, langue', async () => {
    const m = pdfkitMeasure(PDFDocument, fonts);
    const pages = planDemoPdf(demo(5), DEFAULT_PDF, m);
    const buf = await renderTaggedPdf(PDFDocument, pages, {
      fonts,
      orientation: 'portrait',
      title: 'Créer une fiche usager',
      lang: 'fr-FR',
      author: 'Mission Locale Exemple',
      compress: false,
      image: async () => ({ data: png, format: 'PNG' }),
    });
    const raw = Buffer.from(buf).toString('latin1');
    // Fichier d'exemple pour une inspection manuelle (outil de validation externe)
    if (process.env.PDF_SAMPLE)
      (await import('node:fs')).writeFileSync(process.env.PDF_SAMPLE, Buffer.from(buf));
    expect(raw.startsWith('%PDF-1.7')).toBe(true);
    expect(raw).toMatch(/\/StructTreeRoot/);
    expect(raw).toMatch(/\/MarkInfo/);
    expect(raw).toMatch(/\/Lang \(fr-FR\)/);
    expect(raw).toMatch(/\/DisplayDocTitle true/);
    expect(raw).toMatch(/\/S \/H1/);
    expect(raw).toMatch(/\/S \/Figure/);
    expect(raw).toMatch(/\/Artifact/);
    expect(raw).toMatch(/pdfuaid:part/);
    expect((raw.match(/\/S \/Figure/g) ?? []).length).toBe(5);
  });
});

// ===== Tableaux (ATT-T) : structure relue dans le fichier, comme un lecteur d'écran =====
interface Node {
  type: string;
  scope?: string;
  text: string;
  kids: Node[];
}
/** Arbre de structure d'un PDF non compressé. Le texte d'un élément : nombre de zones de contenu qu'il marque. */
function tree(raw: string): Node {
  const objs = new Map([...raw.matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm)].map((m) => [m[1]!, m[2]!]));
  const read = (id: string): Node => {
    const o = objs.get(id)!;
    const k = /\/K \[([^\]]*)\]/.exec(o)?.[1] ?? '';
    const refs = [...k.replace(/<<[\s\S]*?>>/g, '•').matchAll(/(\d+) 0 R/g)].map((m) => m[1]!);
    return {
      type: /\/S \/(\w+)/.exec(o)![1]!,
      scope: /\/O \/Table\s*\/Scope \/(\w+)/.exec(o)?.[1],
      text: k,
      kids: refs.map(read),
    };
  };
  const doc = [...objs].find(([, o]) => /\/S \/Document\b/.test(o))!;
  return read(doc[0]);
}
const all = (n: Node, type: string): Node[] => [
  ...(n.type === type ? [n] : []),
  ...n.kids.flatMap((k) => all(k, type)),
];
const render = async (pages: Page[]) =>
  Buffer.from(
    await renderTaggedPdf(PDFDocument, pages, {
      fonts,
      orientation: 'portrait',
      title: 'Document fictif',
      lang: 'fr-FR',
      author: 'Mission Locale Exemple',
      compress: false,
    }),
  ).toString('latin1');
/** Textes lus à la place de ceux de la page (ActualText), dans l'ordre du fichier. */
const spoken = (raw: string) =>
  [...raw.matchAll(/\/ActualText \(\xfe\xff((?:\\[\s\S]|[^\\)])*)\)/g)].map((m) =>
    Buffer.from(m[1]!.replace(/\\([\s\S])/g, '$1'), 'latin1')
      .swap16()
      .toString('utf16le'),
  );
const shape = (table: Node) =>
  table.kids.map(
    (tr) => `${tr.type}: ${tr.kids.map((c) => c.type + (c.scope ? `(${c.scope})` : '')).join(' ')}`,
  );

describe('tableaux des PDF', () => {
  const m = pdfkitMeasure(PDFDocument, fonts);
  const certificate = (n: number) =>
    planCertificate(
      {
        workspace: 'Mission Locale Exemple',
        learner: 'Alex Martin',
        path: 'Logiciel métier',
        modules: Array.from({ length: n }, (_, i) => ({
          title: `Module fictif ${i + 1}`,
          best: i ? 90 : null,
        })),
        validatedAt: null,
        generatedAt: '2026-11-18T09:00:00Z',
        certificateId: '000042',
      },
      m,
    );

  it('attestation : en-têtes de colonne avec leur portée, une ligne par module', async () => {
    const doc = tree(await render(certificate(3)));
    const tables = all(doc, 'Table');
    expect(tables).toHaveLength(1);
    expect(shape(tables[0]!)).toEqual([
      'TR: TH(Column) TH(Column) TH(Column)',
      ...Array(3).fill('TR: TD TD TD'),
    ]);
    // Chaque cellule porte son texte
    expect([...all(doc, 'TH'), ...all(doc, 'TD')].every((c) => /\d/.test(c.text))).toBe(true);
  });

  it('attestation sur 2 pages : un seul tableau, en-tête répété non lu', async () => {
    const pages = certificate(40);
    expect(pages.length).toBeGreaterThan(1);
    const doc = tree(await render(pages));
    expect(all(doc, 'Table')).toHaveLength(1);
    expect(all(doc, 'TH')).toHaveLength(3);
    expect(all(doc, 'TR')).toHaveLength(41);
    expect(all(doc, 'Sect')).toHaveLength(pages.length);
    expect(all(doc, 'H1')).toHaveLength(1);
  });

  it('couverture d’une démo : libellés en en-têtes de ligne', async () => {
    const d = demo(3);
    const raw = await render(planDemoPdf(d, { ...DEFAULT_PDF, images: false }, m));
    const doc = tree(raw);
    expect(all(doc, 'Table').map(shape)).toEqual([Array(3).fill('TR: TH(Row) TD')]);
    // Sommaire : une entrée par étape, titre et page
    expect(all(doc, 'TOC')).toHaveLength(1);
    expect(all(doc, 'TOC')[0]!.kids.map((k) => `${k.type}: ${k.kids.map((c) => c.type).join(' ')}`)).toEqual(
      Array(3).fill('TOCI: P P'),
    );
    // Le numéro, dessiné dans une pastille non lue, est dit avec le titre
    expect(spoken(raw)).toEqual(d.steps.map((x, i) => `Étape ${i + 1}\u00a0: ${x.title}`));
  });
});
