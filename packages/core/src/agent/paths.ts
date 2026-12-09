/**
 * Assistant agent : registre fermé des chemins d'interface (docs/tech/assistant-agent.md §1.9, §4.3). Il sert
 * UNIQUEMENT à écrire des étapes exactes en texte (« En haut de l'éditeur, cliquez sur **Partager** ») : rien ne s'y
 * résout en route, rien n'ouvre d'écran. Chaque libellé est une clé i18n existante en FR et en EN (garde 6, testée côté
 * web : apps/web/src/assistant/agentPaths.test.ts). L'emplacement (`where`) est un identifiant fermé, traduit au
 * lot A1. 5 éléments au plus par chemin.
 */
export const UI_WHERE = [
  'editorHeader',
  'editorRail',
  'editorMore',
  'editorAdd',
  'editorComments',
  'shareTabs',
  'demoTabs',
  'pageActions',
  'demoMenu',
  'sideNav',
  'settingsNav',
] as const;
export type UiWhere = (typeof UI_WHERE)[number];

export interface UiStep {
  where: UiWhere;
  /** Clé i18n du libellé affiché (`fr.json` et `en.json`). */
  label: string;
}

export const UI_PATHS: Readonly<Record<string, readonly UiStep[]>> = {
  // X, hors périmètre et « explique seulement »
  'capture.new': [
    { where: 'editorHeader', label: 'editor.more' },
    { where: 'editorMore', label: 'editor.add.capture' },
  ],
  'editor.blur.remove': [{ where: 'editorRail', label: 'editor.rail.blur' }],
  'editor.form.personalField': [{ where: 'editorRail', label: 'editor.tab_form' }],
  'comments.publish': [
    { where: 'editorComments', label: 'editor.comments.title' },
    { where: 'editorComments', label: 'editor.comments.send' },
  ],
  'preview.open': [{ where: 'demoTabs', label: 'editor.preview' }],
  'analytics.export': [
    { where: 'demoTabs', label: 'analytics.title' },
    { where: 'pageActions', label: 'analytics.exportCsv' },
  ],
  'leads.export': [
    { where: 'demoTabs', label: 'leads.title' },
    { where: 'pageActions', label: 'analytics.exportCsv' },
  ],
  'leads.delete': [
    { where: 'demoTabs', label: 'leads.title' },
    { where: 'pageActions', label: 'common.delete' },
  ],
  'visitors.export': [
    { where: 'demoTabs', label: 'analytics.visitorsShort' },
    { where: 'pageActions', label: 'analytics.exportCsv' },
  ],
  // Liens de partage : Partager › Liens personnalisés
  'share.links': [
    { where: 'editorHeader', label: 'editor.share' },
    { where: 'shareTabs', label: 'share.tab.perso' },
  ],
  'share.invite': [
    { where: 'editorHeader', label: 'editor.share' },
    { where: 'shareTabs', label: 'share.tab.access' },
    { where: 'pageActions', label: 'members.inviteShort' },
  ],
  'demo.delete': [
    { where: 'sideNav', label: 'nav.demos' },
    { where: 'demoMenu', label: 'common.delete' },
  ],
  'workspace.members': [
    { where: 'sideNav', label: 'nav.workspaceSettings' },
    { where: 'settingsNav', label: 'members.title' },
  ],
  'workspace.settings': [{ where: 'sideNav', label: 'nav.workspaceSettings' }],
  // Capacités « plus tard » : où la personne le fait elle-même
  'editor.cta.delete': [{ where: 'editorRail', label: 'editor.rail.cta' }],
  'editor.hotspot.add': [{ where: 'editorRail', label: 'editor.rail.hotspots' }],
  'editor.capture.replace': [
    { where: 'editorRail', label: 'editor.rail.step' },
    { where: 'editorRail', label: 'editor.image.replaceCapture' },
  ],
  'editor.spotlight': [{ where: 'editorRail', label: 'editor.rail.spotlight' }],
  'editor.image': [{ where: 'editorRail', label: 'editor.rail.image' }],
  'editor.blur': [{ where: 'editorRail', label: 'editor.rail.blur' }],
  'editor.next': [{ where: 'editorRail', label: 'editor.rail.next' }],
  'editor.form': [{ where: 'editorRail', label: 'editor.tab_form' }],
  'editor.translate': [
    { where: 'editorHeader', label: 'editor.more' },
    { where: 'editorMore', label: 'ai.feature.translate' },
  ],
  'editor.variables': [{ where: 'editorRail', label: 'editor.tab_variables' }],
  'editor.design': [{ where: 'editorRail', label: 'editor.rail.design' }],
  // Publication : bouton « Publier » de l'éditeur (contrôles et avertissement RGPD avant la mise en ligne)
  'editor.publish': [{ where: 'editorHeader', label: 'publish.publish' }],
  leads: [{ where: 'demoTabs', label: 'leads.title' }],
};

export const MAX_PATH_STEPS = 5;
