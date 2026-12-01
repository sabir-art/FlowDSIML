/**
 * EMPTY-01 : démo d'exemple ouverte par « Voir un exemple » (état vide de la page Démos). Produit fictif
 * « Acme CRM » (scripts/example-demo/crm.html, page maison, données fictives), capturé à 1 280 × 800 en
 * démo statique embarquée, comme les visites de l'aide (public/help/<id>/manifest.json + captures WebP),
 * jouée par le lecteur réel en aperçu (sans statistiques). Une version par langue de l'app.
 * Régénérable : node scripts/example-capture.cjs
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '../public/help');
const PAGE = pathToFileURL(path.join(__dirname, 'example-demo/crm.html')).href;
const VP = { width: 1280, height: 800 };
const NNBSP = ' ';

const TEXT = {
  fr: {
    id: 'example-crm',
    title: 'Exemple : créer une opportunité dans Acme CRM',
    page: {
      navHome: 'Accueil',
      navContacts: 'Contacts',
      navDeals: 'Opportunités',
      navReports: 'Rapports',
      navSettings: 'Paramètres',
      title: 'Opportunités',
      new: '+ Nouvelle opportunité',
      kpiOpen: 'En cours',
      kpiWon: 'Gagnées ce mois',
      kpiAmount: 'Montant en jeu',
      colName: 'Nom',
      colCompany: 'Entreprise',
      colAmount: 'Montant',
      colStage: 'Étape',
      r1: 'Renouvellement annuel',
      r2: 'Extension 50 licences',
      r3: 'Formation équipe',
      r4: 'Migration des données',
      s1: 'Découverte',
      s2: 'Proposition',
      s3: 'Gagnée',
      modalTitle: 'Nouvelle opportunité',
      fName: 'Nom',
      fNamePh: 'Ex. : Abonnement Pro',
      fCompany: 'Entreprise',
      fCompanyPh: 'Rechercher une entreprise',
      fAmount: 'Montant',
      fStage: 'Étape',
      cancel: 'Annuler',
      save: 'Enregistrer',
      newName: 'Abonnement Pro',
      toast: 'Opportunité créée',
    },
    steps: [
      {
        screen: 'list',
        target: '#new',
        title: 'Vos opportunités',
        body: `Toutes les affaires en cours sont ici. Cliquez sur ${'«'}${NNBSP}+ Nouvelle opportunité${NNBSP}${'»'}.`,
      },
      {
        screen: 'form',
        target: '#f-name',
        title: 'Nommez l’affaire',
        body: 'Un nom court, que toute l’équipe reconnaîtra.',
      },
      {
        screen: 'filled',
        target: '#save',
        title: 'Enregistrez',
        body: 'Entreprise, montant et étape sont remplis : il ne reste qu’à enregistrer.',
      },
      {
        screen: 'done',
        target: 'tr.new',
        title: 'C’est fait',
        body: 'La nouvelle opportunité apparaît en tête de liste. Voilà une démo TutoClick : à vous de créer la vôtre.',
      },
    ],
  },
  en: {
    id: 'example-crm-en',
    title: 'Example: create a deal in Acme CRM',
    page: {
      navHome: 'Home',
      navContacts: 'Contacts',
      navDeals: 'Deals',
      navReports: 'Reports',
      navSettings: 'Settings',
      title: 'Deals',
      new: '+ New deal',
      kpiOpen: 'Open',
      kpiWon: 'Won this month',
      kpiAmount: 'Pipeline value',
      colName: 'Name',
      colCompany: 'Company',
      colAmount: 'Amount',
      colStage: 'Stage',
      r1: 'Annual renewal',
      r2: '50-seat expansion',
      r3: 'Team training',
      r4: 'Data migration',
      s1: 'Discovery',
      s2: 'Proposal',
      s3: 'Won',
      modalTitle: 'New deal',
      fName: 'Name',
      fNamePh: 'e.g. Pro subscription',
      fCompany: 'Company',
      fCompanyPh: 'Search for a company',
      fAmount: 'Amount',
      fStage: 'Stage',
      cancel: 'Cancel',
      save: 'Save',
      newName: 'Pro subscription',
      toast: 'Deal created',
    },
    steps: [
      {
        screen: 'list',
        target: '#new',
        title: 'Your deals',
        body: 'Every open deal is here. Click “+ New deal”.',
      },
      {
        screen: 'form',
        target: '#f-name',
        title: 'Name the deal',
        body: 'A short name the whole team will recognise.',
      },
      {
        screen: 'filled',
        target: '#save',
        title: 'Save',
        body: 'Company, amount and stage are filled in: all that is left is to save.',
      },
      {
        screen: 'done',
        target: 'tr.new',
        title: 'Done',
        body: 'The new deal is at the top of the list. That was a TutoClick demo: now create your own.',
      },
    ],
  },
};

async function toWebp(page, png) {
  const out = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, png.toString('base64'));
  return Buffer.from(out, 'base64');
}

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: VP, deviceScaleFactor: 1 });
  for (const [lang, L] of Object.entries(TEXT)) {
    const dir = path.join(OUT, L.id);
    fs.mkdirSync(dir, { recursive: true });
    const steps = [];
    for (const [i, st] of L.steps.entries()) {
      const t = encodeURIComponent(JSON.stringify(L.page));
      await page.goto(`${PAGE}?lang=${lang}&screen=${st.screen}&t=${t}`);
      const box = await page.locator(st.target).boundingBox();
      if (!box) throw new Error(`${L.id} étape ${i + 1} : cible ${st.target} introuvable`);
      const png = await page.screenshot({ type: 'png' });
      fs.writeFileSync(path.join(dir, `${i + 1}.webp`), await toWebp(page, png));
      const pad = 4;
      const last = i === L.steps.length - 1;
      steps.push({
        id: `${L.id}-${i + 1}`,
        chapterId: null,
        kind: 'image',
        image: { url: `${i + 1}.webp`, width: VP.width, height: VP.height },
        snapshotUrl: null,
        beforeAfter: null,
        title: st.title,
        body: '',
        blurs: [],
        zoom: null,
        cta: null,
        gateFormId: null,
        hotspots: [
          {
            id: `${L.id}-${i + 1}-h`,
            x: (box.x - pad) / VP.width,
            y: (box.y - pad) / VP.height,
            w: (box.width + pad * 2) / VP.width,
            h: (box.height + pad * 2) / VP.height,
            title: st.title,
            body: st.body,
            placement: 'auto',
            action: last ? { type: 'none' } : { type: 'next' },
            cta: null,
            pulse: !last,
          },
        ],
      });
    }
    const manifest = {
      schemaVersion: 1,
      demoId: '00000000-0000-4000-8000-0000000000e1',
      versionId: '00000000-0000-4000-8000-0000000001e1',
      workspaceId: '00000000-0000-4000-8000-000000000000',
      title: L.title,
      locale: lang,
      publishedAt: '2026-12-01T00:00:00.000Z',
      theme: {},
      variables: [],
      chapters: [],
      forms: [],
      allowedEmbedOrigins: [],
      trackUrl: null,
      steps,
    };
    fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${L.id} : ${steps.length} étapes`);
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
