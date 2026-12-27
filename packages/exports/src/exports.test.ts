import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pdfkitMeasure, renderTaggedPdf, type PdfKitCtor, type TaggedFontFiles } from './pdfTagged';
import { describe, expect, it } from 'vitest';
import { parseManifest, themeSchema } from '@flowdsiml/manifest';
import {
  DEFAULT_PDF,
  brandOf,
  GifWriter,
  contrastRatio,
  fileName,
  formatSize,
  gifDuration,
  initialsOf,
  onColor,
  planCertificate,
  planDemoPdf,
  planGif,
  stepsFromManifest,
  type ExportDemo,
  type Page,
} from './index';

// L35 : moteur PDF balisé (PDFKit) pour la mesure et le rendu
const PDFDocument = createRequire(import.meta.url)('pdfkit') as PdfKitCtor;
const font = (f: string) => new Uint8Array(readFileSync(new URL(`../fonts/${f}`, import.meta.url)));
const fonts: TaggedFontFiles = {
  regular: font('PlusJakartaSans-Regular.ttf'),
  bold: font('PlusJakartaSans-Bold.ttf'),
  extrabold: font('PlusJakartaSans-ExtraBold.ttf'),
};
const measure = pdfkitMeasure(PDFDocument, fonts);

const demo = (n: number, o: Partial<ExportDemo> = {}): ExportDemo => ({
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
  ...o,
});
const texts = (p: Page) =>
  p.blocks
    .flatMap((b) =>
      b.t === 'text' ? b.lines : b.t === 'rich' ? b.lines.map((l) => l.map((s) => s.text).join('')) : [],
    )
    .join('\n');

describe('stepsFromManifest', () => {
  it('prend la première bulle, retire la mise en forme et applique les valeurs par défaut', () => {
    const m = parseManifest({
      schemaVersion: 1,
      demoId: 'd',
      versionId: 'v',
      workspaceId: 'w',
      publishedAt: 'x',
      theme: {},
      title: 'Démo',
      variables: [{ key: 'first_name', label: 'Prénom', default: 'Camille' }],
      steps: [
        {
          id: 's1',
          kind: 'image',
          image: { url: 'assets/a.webp', width: 1600, height: 900 },
          hotspots: [
            {
              id: 'h',
              x: 0.1,
              y: 0.2,
              w: 0.3,
              h: 0.1,
              title: 'Bonjour {{first_name}}',
              body: 'Cliquez sur **Créer**',
            },
          ],
        },
        { id: 's2', kind: 'text', title: 'Fin', body: 'Merci' },
      ],
    });
    const s = stepsFromManifest(m);
    expect(s[0]).toMatchObject({
      title: 'Bonjour Camille',
      text: 'Cliquez sur Créer',
      imageUrl: 'assets/a.webp',
      width: 1600,
    });
    expect(s[1]).toMatchObject({ title: 'Fin', text: 'Merci', imageUrl: null, target: null });
  });
  it.each(['missing', 'center'])(
    'bulle sans emplacement (%s) : son texte, au centre, sans zone ni curseur',
    (anchor) => {
      const step = (id: string, options: object) => ({
        id,
        kind: 'image',
        image: { url: 'assets/a.webp', width: 1600, height: 900 },
        options,
        hotspots: [{ id: `h-${id}`, x: 0.5, y: 0.5, w: 0.02, h: 0.02, title: 'Cliquez ici' }],
      });
      const base = {
        schemaVersion: 1,
        demoId: 'd',
        versionId: 'v',
        workspaceId: 'w',
        publishedAt: 'x',
        theme: {},
      };
      const s = stepsFromManifest(
        parseManifest({ ...base, title: 'Démo', steps: [step('s1', { anchor }), step('s2', {})] }),
      );
      expect(s[0]).toMatchObject({ title: 'Cliquez ici', target: null, free: true });
      expect(s[1]!.target).not.toBeNull();
      expect(s[1]!.free).toBeUndefined();
      const f = planGif(s, {
        seconds: 2,
        width: 960,
        from: 0,
        to: 0,
        bubble: true,
        cursor: true,
        loop: true,
      });
      expect(f).toEqual([{ step: 0, cursor: null, click: 0, bubble: true, delay: 2000 }]);
    },
  );
});

describe('utilitaires', () => {
  it('nom de fichier, durée, poids, initiales', () => {
    expect(fileName('Créer une fiche usager !', 'pdf')).toBe('creer-une-fiche-usager.pdf');
    expect(fileName('***', 'gif')).toBe('tutoriel.gif');
    expect(gifDuration(8, 2.5)).toBe(20);
    expect(formatSize(1258291)).toMatch(/^1,2\s?Mo$/);
    expect(initialsOf('Mission Locale Exemple')).toBe('ML');
    expect(initialsOf('DSI ML')).toBe('DSI');
  });
  it('texte de couverture lisible sur la couleur du workspace', () => {
    expect(onColor('#A3195B')).toBe('#FFFFFF');
    expect(onColor('#95C11F')).toBe('#12161B');
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 0);
  });
  it('couleur de marque : celle du thème publié, sinon celle par défaut du thème', () => {
    expect(brandOf({ primary: '#95C11F' })).toBe('#95C11F');
    const def = themeSchema.parse({}).primary;
    for (const t of [null, {}, { primary: 'red' }, { primary: '#12345' }]) expect(brandOf(t)).toBe(def);
  });
});

describe('plan du PDF', () => {
  it('une étape par page : couverture, une page par étape, pied numéroté', () => {
    const pages = planDemoPdf(demo(5), DEFAULT_PDF, measure);
    expect(pages.map((p) => p.kind)).toEqual(['cover', 'steps', 'steps', 'steps', 'steps', 'steps']);
    expect(texts(pages[0]!)).toContain('TUTORIEL');
    expect(texts(pages[0]!)).toContain('tutos.example/d/fiche');
    expect(texts(pages[2]!)).toContain('Page 3 / 6');
    expect(texts(pages[2]!)).toContain('Mission Locale Exemple · version 3');
    expect(texts(pages[2]!)).not.toContain('Créé avec TutoClick');
    expect(
      pages[1]!.blocks.some(
        (b) => b.t === 'image' && b.alt === "Capture de l'étape 1 : Étape 1 : cliquer sur le bouton",
      ),
    ).toBe(true);
  });
  it('deux étapes par page, sans couverture, mention Free', () => {
    const pages = planDemoPdf(
      demo(5, { showBranding: true }),
      { ...DEFAULT_PDF, layout: 'two', cover: false },
      measure,
    );
    expect(pages).toHaveLength(3);
    expect(pages[0]!.label).toBe('Étapes 1 et 2');
    expect(texts(pages[0]!)).toContain('Créé avec TutoClick');
  });
  it('sans captures : liste ; sans numérotation : numéro écrit dans le titre', () => {
    const pages = planDemoPdf(demo(12), { ...DEFAULT_PDF, images: false, numbering: false }, measure);
    expect(pages.slice(1).every((p) => p.blocks.every((b) => b.t !== 'image' && b.t !== 'circle'))).toBe(
      true,
    );
    expect(pages[1]!.kind).toBe('list');
    expect(texts(pages[1]!)).toContain('1. Étape 1');
  });
  it('sommaire tronqué : « … n autres étapes »', () => {
    const pages = planDemoPdf(demo(40), DEFAULT_PDF, measure);
    expect(texts(pages[0]!)).toMatch(/… \d+ autres étapes/);
    expect(pages).toHaveLength(41);
  });
  it('bulles sur les captures : dessinées dans la capture, décor ignoré par les lecteurs d’écran', () => {
    const page = planDemoPdf(demo(1), DEFAULT_PDF, measure)[1]!;
    const img = page.blocks.find((b) => b.t === 'image')!;
    const decor = page.blocks.filter((b) => b.t === 'text' && b.decor);
    expect(decor.length).toBeGreaterThan(0);
    const box = page.blocks.find((b) => b.t === 'rect' && b.fill === '#FFFFFF')!;
    expect(img.t === 'image' && box.t === 'rect').toBe(true);
    if (img.t !== 'image' || box.t !== 'rect') return;
    expect(box.x).toBeGreaterThanOrEqual(img.x);
    expect(box.y).toBeGreaterThanOrEqual(img.y);
    expect(box.x + box.w).toBeLessThanOrEqual(img.x + img.w);
    expect(box.y + box.h).toBeLessThanOrEqual(img.y + img.h);
    const off = planDemoPdf(demo(1), { ...DEFAULT_PDF, bubbles: false }, measure)[1]!;
    expect(off.blocks.some((b) => b.t === 'text' && b.decor)).toBe(false);
  });
  it('paysage : pages A4 couchées', () => {
    const pages = planDemoPdf(demo(2), { ...DEFAULT_PDF, orientation: 'landscape' }, measure);
    const band = pages[0]!.blocks[0]!;
    expect(band.t === 'rect' && band.w).toBe(297);
  });
});

describe('attestation', () => {
  const cert = {
    workspace: 'Mission Locale Exemple',
    learner: 'Alex Martin',
    path: 'Logiciel métier',
    modules: [
      { title: 'Prise en main', best: null },
      { title: 'Fiches usagers', best: 100 },
    ],
    validatedAt: '2026-11-04T11:00:00Z',
    generatedAt: '2026-11-18T09:00:00Z',
    certificateId: '000042',
  };
  it('phrase, date de validation, tableau, mention non certifiante', () => {
    const [page, ...more] = planCertificate(cert, measure);
    expect(more).toHaveLength(0);
    const t = texts(page!).replace(/\n/g, ' ');
    expect(t).toMatch(/Alex Martin a suivi en ligne la formation «\u00a0Logiciel\s?métier\u00a0»/);
    const rich = page!.blocks.find((b) => b.t === 'rich');
    const bold =
      rich && rich.t === 'rich'
        ? rich.lines
            .flat()
            .filter((s) => s.weight === 'bold')
            .map((s) => s.text.trim())
        : [];
    // ATT-01 : dates en forme longue
    expect(bold.join(' ')).toBe('Alex Martin «\u00a0Logiciel métier\u00a0» 4 novembre 2026');
    expect(t).toContain('Formation validée le 4 novembre 2026.');
    expect(t).toContain('Document généré le 18 novembre 2026');
    expect(t).toContain('Page 1 / 1');
    expect(t).toContain('100 %');
    expect(t).toContain('—');
    expect(t).toContain('non certifiante');
  });
  it('sans date de validation, la phrase s’arrête après « modules »', () => {
    const t = texts(planCertificate({ ...cert, validatedAt: null }, measure)[0]!).replace(/\n/g, ' ');
    expect(t).toMatch(/validé l’ensemble de ses modules\.\s/);
    expect(t).not.toContain('Formation validée le');
  });
  it('« 1er » pour le premier du mois', () => {
    const t = texts(planCertificate({ ...cert, validatedAt: '2026-12-01T10:00:00Z' }, measure)[0]!);
    expect(t.replace(/\n/g, ' ')).toContain('Formation validée le 1er décembre 2026.');
  });

  // ATT-01 §2 bis : attestation sur plusieurs pages
  const long = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      title: `Module ${i + 1} : gérer les rendez-vous, les relances et les comptes rendus d’entretien des usagers`,
      best: i % 2 ? 85 : null,
    }));
  const modulesOf = (p: Page) =>
    p.blocks
      .filter((b) => b.t === 'text' && /^\d+ · /.test(b.lines[0] ?? ''))
      .map((b) => (b.t === 'text' ? b.lines[0]! : ''));
  const isSigned = (p: Page) => texts(p).includes('Pour Mission Locale Exemple');
  it('12 modules à titres longs : 2 pages, rappel et en-tête répétés en décor, signature en fin', () => {
    const pages = planCertificate({ ...cert, modules: long(12) }, measure);
    expect(pages).toHaveLength(2);
    const [p1, p2] = pages as [Page, Page];
    expect(isSigned(p1)).toBe(false);
    expect(texts(p1)).not.toContain('non certifiante.');
    expect(isSigned(p2)).toBe(true);
    expect(texts(p1)).toContain('Page 1 / 2');
    expect(texts(p2)).toContain('Page 2 / 2');
    const rappel = p2.blocks.find(
      (b) => b.t === 'text' && b.lines[0] === 'Attestation de suivi · Alex Martin (suite)',
    );
    expect(rappel && rappel.t === 'text' && rappel.decor).toBe(true);
    const heads = p2.blocks.filter(
      (b) => b.t === 'text' && ['Module', 'Statut', 'Quiz'].includes(b.lines[0] ?? ''),
    );
    expect(heads).toHaveLength(3);
    expect(heads.every((b) => b.t === 'text' && b.decor)).toBe(true);
    // Un seul titre de niveau 1 ; modules dans l'ordre, chacun entier sur une page, au moins 2 avec la signature
    expect(pages.flatMap((p) => p.blocks).filter((b) => 'role' in b && b.role === 'h1')).toHaveLength(1);
    const all = [...modulesOf(p1), ...modulesOf(p2)];
    expect(all.map((l) => Number(l.split(' · ')[0]))).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(modulesOf(p2).length).toBeGreaterThanOrEqual(2);
    // Aucune ligne de module sous la pagination, ni sur la signature de la dernière page
    const sig = p2.blocks.find((b) => b.t === 'text' && b.lines[0] === 'Pour Mission Locale Exemple');
    // Filets entre les lignes du tableau (gris clair), pas le trait de signature
    const lastRow = p2.blocks
      .filter((b) => b.t === 'line' && b.color === '#E3E8EE')
      .map((b) => (b.t === 'line' ? b.y1 : 0));
    expect(sig && sig.t === 'text' && Math.max(...lastRow) < sig.y).toBe(true);
    for (const p of pages)
      for (const b of p.blocks)
        if (b.t === 'text' && /^\d+ · /.test(b.lines[0] ?? '')) expect(b.y).toBeLessThan(297 - 24);
  });
  it('au bord du saut de page : n − 1 modules sur 1 page, n sur 2, aucune ligne coupée, 2 lignes avec la signature', () => {
    for (const make of [
      (n: number) => long(n),
      (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Module ${i + 1}`, best: 90 })),
    ]) {
      let n = 1;
      while (planCertificate({ ...cert, modules: make(n) }, measure).length === 1) n++;
      expect(planCertificate({ ...cert, modules: make(n - 1) }, measure)).toHaveLength(1);
      const pages = planCertificate({ ...cert, modules: make(n) }, measure);
      expect(pages).toHaveLength(2);
      const last = pages[1]!;
      expect(modulesOf(last).length).toBeGreaterThanOrEqual(2);
      // Ligne entière : son filet du bas tient au-dessus de la pagination, et sur la dernière page au-dessus de la signature
      const sig = last.blocks.find((b) => b.t === 'text' && b.lines[0] === 'Pour Mission Locale Exemple');
      for (const p of pages) {
        const seps = p.blocks
          .filter((b) => b.t === 'line' && b.color === '#E3E8EE')
          .map((b) => (b.t === 'line' ? b.y1 : 0));
        expect(seps).toHaveLength(modulesOf(p).length);
        for (const y of seps) expect(y).toBeLessThanOrEqual(297 - 24);
        if (p === last && sig && sig.t === 'text') for (const y of seps) expect(y).toBeLessThan(sig.y);
      }
      expect(pages.flatMap(modulesOf)).toHaveLength(n);
    }
  });
  it('limite : des modules courts tiennent sur 1 page ; dès 2 pages, jamais la signature seule', () => {
    const short = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ title: `Module ${i + 1}`, best: 90 }));
    expect(planCertificate({ ...cert, modules: short(9) }, measure)).toHaveLength(1);
    for (let n = 9; n <= 40; n++) {
      const pages = planCertificate({ ...cert, modules: short(n) }, measure);
      const last = pages[pages.length - 1]!;
      if (pages.length > 1) expect(modulesOf(last).length).toBeGreaterThanOrEqual(2);
      expect(pages.flatMap(modulesOf)).toHaveLength(n);
      pages.forEach((p, i) => expect(texts(p)).toContain(`Page ${i + 1} / ${pages.length}`));
    }
  });
});

describe('rendu', () => {
  it('PDF valide avec le titre et la langue du document', async () => {
    const pages = planDemoPdf(demo(2), DEFAULT_PDF, measure);
    const seen: number[] = [];
    const buf = await renderTaggedPdf(PDFDocument, pages, {
      fonts,
      orientation: 'portrait',
      title: 'Créer une fiche usager',
      lang: 'fr-FR',
      author: 'Mission Locale Exemple',
      compress: false,
      onProgress: (p) => seen.push(p),
    });
    const head = new TextDecoder('latin1').decode(new Uint8Array(buf));
    expect(head.startsWith('%PDF-')).toBe(true);
    expect(head).toContain('/Lang (fr-FR)');
    expect(head).toMatch(/\/Count 3/);
    expect(seen).toEqual([1, 2, 3]);
  });
  it('ATT-01 : attestation de 2 pages, PDF valide, un seul titre de niveau 1', async () => {
    const modules = Array.from({ length: 12 }, (_, i) => ({
      title: `Module ${i + 1} : gérer les rendez-vous, les relances et les comptes rendus d’entretien des usagers`,
      best: 85,
    }));
    const pages = planCertificate(
      {
        workspace: 'Mission Locale Exemple',
        learner: 'Alex Martin',
        path: 'Logiciel métier',
        modules,
        validatedAt: null,
        generatedAt: '2026-11-17T13:32:00Z',
        certificateId: '000042',
      },
      measure,
    );
    const buf = await renderTaggedPdf(PDFDocument, pages, {
      fonts,
      orientation: 'portrait',
      title: 'Attestation de suivi · Logiciel métier',
      lang: 'fr-FR',
      author: 'Mission Locale Exemple',
      compress: false,
    });
    const pdf = new TextDecoder('latin1').decode(new Uint8Array(buf));
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf).toMatch(/\/Count 2/);
    expect(pdf.match(/\/S \/H1\b/g)).toHaveLength(1);
  });
  it('export annulé', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      renderTaggedPdf(PDFDocument, planDemoPdf(demo(1), DEFAULT_PDF, measure), {
        fonts,
        orientation: 'portrait',
        title: 't',
        lang: 'fr-FR',
        author: 'a',
        signal: ac.signal,
      }),
    ).rejects.toThrow(/annulé/);
  });
});

describe('GIF', () => {
  it('durée par étape respectée, plage et curseur', () => {
    const steps = demo(4).steps;
    const f = planGif(steps, {
      seconds: 2.5,
      width: 960,
      from: 1,
      to: 2,
      bubble: true,
      cursor: true,
      loop: true,
    });
    expect(new Set(f.map((x) => x.step))).toEqual(new Set([1, 2]));
    expect(f.filter((x) => x.step === 1).reduce((a, x) => a + x.delay, 0)).toBe(2500);
    const plain = planGif(steps, {
      seconds: 4,
      width: 640,
      from: 0,
      to: 3,
      bubble: false,
      cursor: false,
      loop: false,
    });
    expect(plain).toHaveLength(4);
    expect(plain.every((x) => x.delay === 4000 && !x.bubble)).toBe(true);
  });
  it('encode un GIF animé, en boucle ou non', () => {
    const make = (loop: boolean) => {
      const g = new GifWriter(4, 2, loop);
      const red = new Uint8Array(4 * 2 * 4).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 255 : 0));
      const blue = new Uint8Array(4 * 2 * 4).map((_, i) => (i % 4 === 2 || i % 4 === 3 ? 255 : 0));
      g.add(red, 500);
      g.add(blue, 500);
      return new TextDecoder('latin1').decode(g.finish());
    };
    expect(make(true).startsWith('GIF89a')).toBe(true);
    expect(make(true)).toContain('NETSCAPE2.0');
    expect(make(false)).not.toContain('NETSCAPE2.0');
  });
});

describe('VIDEO-ZOOM-01 §1d : bulle webcam des exports', () => {
  const m = (webcam: unknown) =>
    parseManifest({
      schemaVersion: 1,
      demoId: 'd',
      versionId: 'v',
      workspaceId: 'w',
      publishedAt: 'x',
      theme: {},
      title: 'Démo',
      steps: [{ id: 'v', kind: 'video', video: { url: 'v.webm', durationMs: 3000, webcam } }],
    });
  it('webcam affichée : fichier, coin et taille', () => {
    expect(stepsFromManifest(m({ url: 'w.webm', pos: 'tl', size: 'l' }))[0]?.video?.webcam).toEqual({
      url: 'w.webm',
      pos: 'tl',
      size: 'l',
    });
  });
  it('webcam masquée ou absente : rien à incruster', () => {
    expect(stepsFromManifest(m({ url: 'w.webm', show: false }))[0]?.video?.webcam).toBeNull();
    expect(stepsFromManifest(m(null))[0]?.video?.webcam).toBeNull();
  });
});
