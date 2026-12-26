import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { useAuth } from '../../auth/AuthProvider';
import { formatDate } from '../../lib/format';
import { importedCount, setVerified, verification } from './importedImages';
import type { StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';

/** CR-02 : en tête de « Flou ou masque », pour une image importée. « Voir » (Publier, avis d'import) y mène. */
export function ImportedNote({ step }: { step: StepRow }) {
  const { t } = useTranslation();
  if (!importedCount(step)) return null;
  return (
    <div className="flo-sec">
      <p className="flo-help flo-imported" tabIndex={-1} data-imported-note="">
        <TriangleAlert aria-hidden="true" />
        <span>{t(step.kind === 'video' ? 'editor.imported.noteVideo' : 'editor.imported.note')}</span>
      </p>
    </div>
  );
}

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
const HOUR: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

/** « Vérifiée par Alice Martin le 26 déc. à 15:10 » (vide : pas encore vérifiée). */
export function VerifiedBy({
  step,
  names,
  id,
  className,
}: {
  step: StepRow;
  names: Record<string, string>;
  id?: string;
  className: string;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const seen = verification(step);
  const year = seen && new Date(seen.at).getFullYear() !== new Date().getFullYear();
  const when = seen && {
    date: formatDate(seen.at, year ? { ...DAY, year: 'numeric' } : DAY).replace(/ /g, '\u00a0'),
    time: formatDate(seen.at, HOUR),
  };
  const name = seen?.by ? (names[seen.by] ?? (seen.by === user?.id ? user?.email : undefined)) : undefined;
  return (
    <p className={className} id={id} role="status">
      {when && (name ? t('editor.imported.by', { name, ...when }) : t('editor.imported.byNobody', when))}
    </p>
  );
}

/** CR-02 : « J'ai vérifié cette image », avec qui et quand. Poser un flou ne la coche pas. */
export function ImportedCheck({
  editor,
  step,
  names,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  names: Record<string, string>;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const count = importedCount(step);
  if (!count) return null;
  const seen = verification(step);
  const label = step.kind === 'video' ? 'editor.imported.checkVideo' : 'editor.imported.check';
  return (
    <div className="flo-sec flo-verify">
      <label className="check">
        <input
          type="checkbox"
          checked={!!seen}
          disabled={readOnly}
          aria-describedby={seen ? 'flo-verify-by' : undefined}
          onChange={(e) =>
            editor.batch(() =>
              editor.updateStep(step.id, {
                element_meta: setVerified(step, e.target.checked ? (user?.id ?? null) : null),
              }),
            )
          }
        />
        <span>{t(label, { count })}</span>
      </label>
      <VerifiedBy step={step} names={names} id="flo-verify-by" className="flo-verify__by" />
    </div>
  );
}
