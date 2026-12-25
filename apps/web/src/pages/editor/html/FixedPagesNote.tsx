import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { StepRow } from '../types';
import type { Held } from './heldPages';
import { htmlMasked } from './htmlModel';

/**
 * Spec vivant-repli §9, fenêtre « Publier » d'un Sandbox : combien de pages seront en copie fixe à cause d'un contenu
 * masqué ou remplacé, sur la page elle-même ou sur une autre. Information seulement, jamais bloquante. Pendant la
 * recherche rien ne s'écrit, mais la place est tenue : les boutons ne bougent pas à l'arrivée de la ligne.
 */
export function FixedPagesNote({
  steps,
  held,
  ready,
  onOpen,
}: {
  steps: readonly StepRow[];
  held: Held;
  ready: boolean;
  /** Ouvre la page dans l'éditeur (numéro d'étape, à partir de 0). */
  onOpen: (index: number) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const title = (i: number) => steps[i]?.title || t('editor.html.fixedPageN', { n: i + 1 });
  const pages = steps.flatMap((s, i) => {
    if (s.kind !== 'html') return [];
    if (htmlMasked(s)) return [{ i, why: t('editor.html.fixedPageMasked') }];
    if (!held.has(s.id)) return [];
    const from = steps.findIndex((x) => x.id === held.get(s.id));
    return [
      {
        i,
        why:
          from < 0
            ? t('editor.html.fixedPageOtherUnknown')
            : t('editor.html.fixedPageOther', { page: title(from) }),
      },
    ];
  });
  if (!pages.length) return null;
  return (
    <div className="publish-fixed" role="status">
      {ready && (
        <>
          <p>
            <Info aria-hidden="true" />
            {t('editor.html.fixedPages', { count: pages.length })}
          </p>
          <button
            type="button"
            className="mk-link-inline publish-fixed__see"
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            onClick={() => setOpen((v) => !v)}
          >
            {t(open ? 'editor.html.fixedPagesHide' : 'editor.html.fixedPagesSee')}
          </button>
          {open && (
            <ul id={id}>
              {pages.map((p) => (
                <li key={p.i}>
                  <button type="button" className="mk-link-inline" onClick={() => onOpen(p.i)}>
                    {title(p.i)}
                  </button>
                  <span>{p.why}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
