/**
 * L46 §7 : aperçu des variables dans le canevas de l'éditeur. Les pastilles sont remplacées par les
 * exemples du catalogue (« Bienvenue Camille ! ») ou par les valeurs par défaut (visiteur inconnu) ;
 * les valeurs insérées sont légèrement surlignées (éditeur seulement, jamais dans le lecteur).
 */
import { useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { applyVariables, escapeHtml, richTextToHtml } from '@flowdsiml/core';
import type { Tables } from '@flowdsiml/supabase-types';
import { previewValues, useVarCatalog, type CatalogItem } from '../../../lib/varCatalog';
import { ChoiceList } from '../../../components/ChoiceList';

export type PreviewMode = 'examples' | 'fallbacks';
let mode: PreviewMode = 'examples';
const subs = new Set<() => void>();
const setMode = (m: PreviewMode) => {
  mode = m;
  subs.forEach((f) => f());
};
export const usePreviewMode = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => mode,
  );

const OPEN = '';
const CLOSE = '';

/** ED-04 : valeurs données au lecteur de l'Aperçu. Les valeurs calculées (titre, date…) y sont les vraies. */
export const sampleValues = (catalog: CatalogItem[], m: PreviewMode): Record<string, string> =>
  m === 'examples'
    ? Object.fromEntries(catalog.filter((c) => !c.computed).map((c) => [c.key, c.example]))
    : {};

/** Fonctions d'aperçu pour le canevas (selon le mode choisi au-dessus du canevas). */
export function varPreview(
  catalog: CatalogItem[],
  rows: Array<Pick<Tables<'variables'>, 'key' | 'default_value'> & { value?: string | null }>,
  m: PreviewMode,
) {
  const values = previewValues(catalog, m);
  const defaults = Object.fromEntries(
    rows.map((v) => [v.key, (m === 'fallbacks' && v.value) || v.default_value]),
  );
  const marked = (s: string) => s.replaceAll(OPEN, '<mark class="var-val">').replaceAll(CLOSE, '</mark>');
  return {
    /** Texte simple (titre, bouton) : valeurs sans surlignage. */
    text: (s: string) => applyVariables(s, values, m === 'fallbacks' ? defaults : {}),
    /** Texte riche (HTML) avec les valeurs surlignées. */
    html: (s: string) =>
      marked(richTextToHtml(s, { values, defaults: m === 'fallbacks' ? defaults : {}, wrap: [OPEN, CLOSE] })),
    /** Texte simple échappé, valeurs surlignées. */
    plainHtml: (s: string) =>
      marked(escapeHtml(applyVariables(s, values, m === 'fallbacks' ? defaults : {}, [OPEN, CLOSE]))),
  };
}

/**
 * Recette UX d17c1528 (P2) : titre d'étape (liste, fil, checklist) avec ses variables remplacées comme dans le
 * canevas (exemples ou valeurs par défaut), jamais « {{company}} » en brut.
 */
export function useVarText(
  rows: Array<Pick<Tables<'variables'>, 'key' | 'label' | 'default_value'> & { value?: string | null }>,
): (s: string) => string {
  const catalog = useVarCatalog(rows);
  return varPreview(catalog, rows, usePreviewMode()).text;
}

/** Commutateur « Aperçu avec : Exemples | Valeurs par défaut », seulement s'il y a une variable à remplacer. */
export function PreviewSwitch({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  const m = usePreviewMode();
  const id = useId();
  if (!visible) return null;
  return (
    <div className="var-prev-switch">
      <span className="t-caption muted" id={id}>
        {t('variables.previewWith')}
      </span>
      <ChoiceList
        labelledBy={id}
        value={m}
        onChange={setMode}
        options={(['examples', 'fallbacks'] as const).map((x) => ({
          value: x,
          label: t(x === 'examples' ? 'variables.previewExamples' : 'variables.previewFallbacks'),
        }))}
      >
        <div className="segmented" role="radiogroup" aria-labelledby={id}>
          {(['examples', 'fallbacks'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={m === k} onClick={() => setMode(k)}>
              {t(k === 'examples' ? 'variables.previewExamples' : 'variables.previewFallbacks')}
            </button>
          ))}
        </div>
      </ChoiceList>
    </div>
  );
}
