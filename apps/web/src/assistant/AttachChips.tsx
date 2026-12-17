import { CircleAlert, FileSpreadsheet, FileText, Image, LoaderCircle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { middleName, sizeLabel, type FileKind } from './attachFiles';
import type { Attachment } from './useAttachments';

/**
 * AGENT-01 §4.1 (c), §4.2 de la spec agent-01-fichier-joint : une puce par fichier joint, au-dessus du champ.
 * 32 px de haut, 240 px au plus ; « Vérification… », « Prêt » (icône du type, nom coupé au milieu, taille) ou
 * « Refusé » (bordure et icône en danger, raison sur une 2e ligne, annoncée). La croix et Suppr retirent la puce.
 */
const icon = (kind?: FileKind) =>
  kind === 'png' || kind === 'jpeg' || kind === 'webp' ? Image : kind === 'csv' ? FileSpreadsheet : FileText;

export function AttachChips({
  items,
  onRemove,
  focusField,
}: {
  items: Attachment[];
  onRemove: (id: string) => void;
  focusField: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (!items.length) return null;
  const remove = (a: Attachment) => {
    onRemove(a.id);
    focusField();
  };
  return (
    <ul className="ai-ctx-files" aria-label={t('agent.file.list')}>
      {items.map((a) => {
        const Icon =
          a.state === 'checking' ? LoaderCircle : a.state === 'refused' ? CircleAlert : icon(a.kind);
        return (
          <li
            key={a.id}
            className={`ai-ctx-file is-${a.state}`}
            tabIndex={0}
            title={a.name}
            onKeyDown={(e) => {
              if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                remove(a);
              }
            }}
          >
            <Icon className="ai-ctx-file__ic" aria-hidden="true" />
            <span className="ai-ctx-file__tx">
              <span className="ai-ctx-file__row">
                <span className="ai-ctx-file__name">{middleName(a.name)}</span>
                {a.state === 'checking' && (
                  <span className="ai-ctx-file__meta">{t('agent.file.checking')}</span>
                )}
                {a.state === 'ready' && (
                  <span className="ai-ctx-file__meta">{sizeLabel(a.size, i18n.language)}</span>
                )}
              </span>
              {a.state === 'refused' && (
                <span className="ai-ctx-file__why" role="status">
                  {t(`agent.file.refused.${a.reason}`)}
                </span>
              )}
            </span>
            <button
              type="button"
              className="ai-ctx-file__x"
              aria-label={t('agent.file.remove', { name: a.name })}
              onClick={() => remove(a)}
            >
              <X aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
