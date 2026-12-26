import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../../auth/AuthProvider';
import { VerifiedBy } from '../ImportedCheck';
import { importedCount, setVerified, verification } from '../importedImages';
import type { StepRow } from '../types';
import type { DemoEditor } from '../useDemoEditor';

/**
 * Étape vidéo à vérifier par l'équipe (spec bandeau-republier-recadrage §7), en tête du panneau Étape. « J'ai vérifié cette
 * vidéo » ferme le signalement pour tous et laisse qui et quand (même mécanisme que les images importées, CR-02).
 */
export function VideoCheck({
  editor,
  step,
  toCheck,
  names,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  /** Étapes vidéo signalées par la base. */
  toCheck: string[];
  names: Record<string, string>;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const seen = !!verification(step);
  // Le bouton pressé disparaît : le focus passe sur la ligne qui le remplace, jamais sur la page
  const line = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (seen && pressed.current) line.current?.focus();
    pressed.current = false;
  }, [seen]);
  if (step.kind !== 'video' || importedCount(step)) return null;
  if (seen)
    return (
      <div className="vid-checked" ref={line} tabIndex={-1}>
        <Check aria-hidden="true" />
        <VerifiedBy step={step} names={names} className="vid-checked__by" />
      </div>
    );
  if (!toCheck.includes(step.id)) return null;
  return (
    <div className="vid-check" role="status">
      <TriangleAlert aria-hidden="true" />
      <div>
        <p className="vid-check__title">{t('editor.videoCheck.title')}</p>
        <p>{t(readOnly ? 'editor.videoCheck.bodyReadOnly' : 'editor.videoCheck.body')}</p>
        {!readOnly && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              pressed.current = true;
              editor.batch(() =>
                editor.updateStep(step.id, { element_meta: setVerified(step, user?.id ?? null) }),
              );
            }}
          >
            {t('editor.videoCheck.done')}
          </button>
        )}
      </div>
    </div>
  );
}
