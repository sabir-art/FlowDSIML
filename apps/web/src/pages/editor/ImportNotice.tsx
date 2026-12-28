/**
 * Avis « 2 images importées : aucune détection automatique… » (arbitrage UX du 25/12, point 14). Il se place dans le
 * flux, au-dessus de la liste des étapes : un toast couvrait la barre des commentaires. L'import peut partir d'une
 * autre page (Démos, accueil) : l'avis est gardé en mémoire, le temps d'ouvrir l'éditeur, jamais dans l'adresse.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert, X } from 'lucide-react';
import { useToast } from '../../components/Toast';

let current: { demoId: string; count: number } | null = null;
const listeners = new Set<() => void>();
const set = (v: typeof current) => {
  current = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Images importées dans une démo ; plusieurs imports à la suite s'additionnent tant que l'avis est affiché. */
export function noteImport(demoId: string, count = 1) {
  set({ demoId, count: count + (current?.demoId === demoId ? current.count : 0) });
}

export function ImportNotice({
  demoId,
  asToast = false,
  onSee,
  left,
}: {
  demoId: string | undefined;
  /** Images importées pas encore vérifiées : l'avis les compte, et part avec la dernière (vérifiée ou publiée). */
  left: number;
  /** CR-02 : première image à vérifier (son numéro d'étape). Absent sur téléphone : l'éditeur s'utilise sur ordinateur. */
  onSee?: { n: number; open: () => void };
  /** Colonne des étapes repliée (48 px) : l'avis n'y tient pas, il passe en toast. */
  asToast?: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const note = useSyncExternalStore(subscribe, () => current);
  const count = note && note.demoId === demoId ? Math.min(note.count, left) : 0;
  const shown = count > 0;
  useEffect(() => {
    if (!shown || !asToast) return;
    set(null);
    toast(
      t('editor.importWarnMany', { count }),
      onSee && { label: t('editor.todo.see'), onClick: onSee.open, durationMs: 10000 },
      { tone: 'warning' },
    );
  }, [shown, count, asToast, toast, t, onSee]);
  return (
    // Région toujours présente : l'avis est annoncé quand il arrive
    <div className="rail-import" role="status">
      {shown && !asToast && (
        <div className="fd-alert fd-alert--warning rail-import__box">
          <TriangleAlert aria-hidden="true" />
          <div className="fd-alert__body">
            {t('editor.importWarnMany', { count })}
            {onSee && (
              <>
                {' '}
                <button
                  type="button"
                  className="mk-link-inline"
                  aria-label={t('editor.todo.seeStep', { n: onSee.n })}
                  onClick={onSee.open}
                >
                  {t('editor.todo.see')}
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
            aria-label={t('common.close')}
            onClick={() => set(null)}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
