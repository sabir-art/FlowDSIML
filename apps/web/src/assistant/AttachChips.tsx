import {
  CircleAlert,
  FileSpreadsheet,
  FileText,
  Image,
  LoaderCircle,
  RotateCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SentFile } from './agentRun';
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
  onRetry,
  focusField,
}: {
  items: Attachment[];
  onRemove: (id: string) => void;
  /** Échec réseau : « Réessayer » dans la puce (§5). */
  onRetry: (id: string) => void;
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
                  <span className="ai-ctx-file__meta">
                    {sizeLabel(a.size, i18n.language)}
                    {!!a.masked && ` ${t('agent.file.masked', { count: a.masked })}`}
                  </span>
                )}
              </span>
              {a.state === 'refused' && (
                <span className="ai-ctx-file__why" role="status">
                  {t(`agent.file.refused.${a.reason}`)}
                </span>
              )}
            </span>
            {a.state === 'refused' && a.reason === 'network' && (
              <button type="button" className="ai-ctx-file__retry" onClick={() => onRetry(a.id)}>
                <RotateCw aria-hidden="true" />
                {t('agent.file.retry')}
              </button>
            )}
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

/**
 * Après l'envoi (§4.2, §4.3) : le fichier apparaît dans la bulle du message, en puce non modifiable (icône, nom,
 * taille), puis le journal dit « Fichier lu : « offre-2026.pdf » (12 pages) » et, si des données ont été masquées,
 * « Données personnelles masquées avant l'envoi (3) ».
 */
export function SentFiles({ files }: { files: SentFile[] }) {
  const { t, i18n } = useTranslation();
  const masked = files.reduce((n, f) => n + f.masked, 0);
  return (
    <>
      <ul className="ai-ctx-files is-sent" aria-label={t('agent.file.list')}>
        {files.map((f) => {
          const Icon = icon(f.kind as FileKind);
          return (
            <li key={f.id} className="ai-ctx-file is-ready" title={f.name}>
              <Icon className="ai-ctx-file__ic" aria-hidden="true" />
              <span className="ai-ctx-file__tx">
                <span className="ai-ctx-file__row">
                  <span className="ai-ctx-file__name">{middleName(f.name)}</span>
                  <span className="ai-ctx-file__meta">{sizeLabel(f.size, i18n.language)}</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {files.map((f) => (
        <p key={f.id} className="ai-ctx-read">
          <FileText aria-hidden="true" />
          {f.pages
            ? t('agent.file.readPages', { name: f.name, count: f.pages })
            : t('agent.file.read', { name: f.name })}
        </p>
      ))}
      {masked > 0 && (
        <p className="ai-ctx-read">
          <ShieldCheck aria-hidden="true" />
          {t('agent.file.maskedLine', { count: masked })}
        </p>
      )}
    </>
  );
}
