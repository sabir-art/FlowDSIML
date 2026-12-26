import { useEffect, useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import { Alert, Button, Modal } from '@flowdsiml/ui';
import { BusyButton } from './BusyButton';

/**
 * Modale de confirmation (remplace confirm/prompt natifs), au format MODAL-01. `requireText` : saisie
 * exigée, aux espaces de début et de fin près. Entrée dans le champ valide ; sans champ, le focus va à « Annuler ».
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  className,
  alert,
  requireText,
  secondary,
  requireLabel,
  icon,
  confirmDisabled,
  busyLabel,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Action définitive qui demande une réponse : annoncée comme `alertdialog`, avec son texte. */
  alert?: boolean;
  requireText?: string;
  /** Action secondaire à la place de « Annuler » (ex. « Voir les plans ») ; Échap annule toujours. */
  secondary?: { label: string; onSelect: () => void };
  /** Libellé du champ de saisie (sinon « Saisissez … pour confirmer »). */
  requireLabel?: ReactNode;
  /** Icône de la tuile d'en-tête (par défaut : point d'interrogation, ou alerte pour `danger`). */
  icon?: ReactNode;
  /** Classe ajoutée à la fenêtre (habillage propre à une zone, ex. tuile « attention »). */
  className?: string;
  /** Bouton principal désactivé (ex. quota insuffisant) ; « Annuler » reste actif. */
  confirmDisabled?: boolean;
  /** Libellé du bouton pendant l'envoi (« Transfert… ») : la fenêtre ne se ferme pas avant la réponse. */
  busyLabel?: string;
  /** Échec de l'action, dit dans la fenêtre. */
  error?: string | null;
  /** Rend `false` pour laisser la fenêtre ouverte (action échouée, voir `error`). */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setText('');
  }, [open]);

  const blocked = (requireText !== undefined && text.trim() !== requireText.trim()) || !!confirmDisabled;
  // Envoi en cours avec `busyLabel` : ni Échap, ni la croix, ni le voile, ni « Annuler » ne ferment
  const held = busy && !!busyLabel;
  useEffect(() => {
    if (!held) return;
    // Un deuxième Échap ferme la fenêtre du navigateur sans demander : la touche est arrêtée avant
    const stop = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.preventDefault();
    };
    document.addEventListener('keydown', stop, true);
    return () => document.removeEventListener('keydown', stop, true);
  }, [held]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      onDismiss={held ? () => undefined : undefined}
      icon={icon ?? (danger ? <TriangleAlert /> : <CircleHelp />)}
      tone={danger ? 'danger' : 'default'}
      title={title}
      closeLabel={t('common.close')}
      className={`dialog-confirm${className ? ` ${className}` : ''}`}
      role={alert ? 'alertdialog' : undefined}
      describedBy={alert && body ? `${formId}-b` : undefined}
      footer={
        <>
          {secondary ? (
            <Button
              onClick={() => {
                onClose();
                secondary.onSelect();
              }}
            >
              {secondary.label}
            </Button>
          ) : (
            <Button onClick={onClose} disabled={held}>
              {t('common.cancel')}
            </Button>
          )}
          {busyLabel ? (
            <BusyButton
              type="submit"
              form={formId}
              variant={danger ? 'danger' : 'primary'}
              busy={busy}
              busyLabel={busyLabel}
              disabled={blocked}
            >
              {busy ? busyLabel : confirmLabel}
            </BusyButton>
          ) : (
            <Button
              type="submit"
              form={formId}
              variant={danger ? 'danger' : 'primary'}
              disabled={blocked || busy}
            >
              {confirmLabel}
            </Button>
          )}
        </>
      }
    >
      <form
        id={formId}
        className="dialog-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (blocked || busy) return;
          setBusy(true);
          try {
            if ((await onConfirm()) !== false) onClose();
          } finally {
            setBusy(false);
          }
        }}
      >
        {body && (
          <div className="dialog-body" id={`${formId}-b`}>
            {body}
          </div>
        )}
        {error && <Alert kind="error">{error}</Alert>}
        {requireText !== undefined && (
          <div className="fd-modal__field dialog-require">
            <label htmlFor={`${formId}-t`}>
              {requireLabel ?? t('common.typeToConfirm', { text: requireText })}
            </label>
            <input
              id={`${formId}-t`}
              className="fd-input"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}
      </form>
    </Modal>
  );
}

interface AskOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  alert?: boolean;
  requireText?: string;
  requireLabel?: ReactNode;
  secondary?: { label: string; onSelect: () => void };
}

/**
 * Remplace confirm()/prompt() : `const [dialog, ask] = useConfirm();` puis `if (await ask({...}))`.
 * Rendre `{dialog}` dans le composant.
 */
export function useConfirm(): [ReactNode, (o: AskOptions) => Promise<boolean>] {
  const [state, setState] = useState<(AskOptions & { resolve: (v: boolean) => void }) | null>(null);
  const ask = (o: AskOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve }));
  const dialog = (
    <ConfirmDialog
      open={!!state}
      title={state?.title ?? ''}
      body={state?.body}
      confirmLabel={state?.confirmLabel ?? ''}
      danger={state?.danger}
      alert={state?.alert}
      requireText={state?.requireText}
      requireLabel={state?.requireLabel}
      secondary={state?.secondary}
      onConfirm={() => {
        state?.resolve(true);
      }}
      onClose={() => {
        state?.resolve(false);
        setState(null);
      }}
    />
  );
  return [dialog, ask];
}
