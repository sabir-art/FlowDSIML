/**
 * r103 (spec retours-proprietaire-1912 §r103) : fournisseurs « compatibles OpenAI » dans la carte Fournisseurs.
 * Une ligne par fournisseur ajouté (« Clé enregistrée », « Remplacer la clé »), puis la ligne en pointillés
 * « + Ajouter un fournisseur compatible », qui ouvre la fenêtre. La clé est envoyée une seule fois à l'Edge
 * Function `ai` (actions console_custom_*), testée côté serveur, jamais renvoyée au navigateur.
 */
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plug, Plus, X } from 'lucide-react';
import { Modal } from '@flowdsiml/ui';
import { PasswordInput } from '@flowdsiml/ui/password-react';
import { useToast } from '../../components/Toast';
import { WriteButton } from './shared';
import { consoleAi, type CustomProbe, type CustomProvider } from './consoleAi';
import { BusyButton } from '../../components/BusyButton';

type T = (k: string, o?: Record<string, unknown>) => string;

/** Causes nommées par le serveur (safeFetch, adaptateur compatible) ; les autres : erreur du fournisseur. */
const CAUSES = [
  'KEY_REFUSED',
  'KEY_FORBIDDEN',
  'BUSY',
  'PROVIDER_DOWN',
  'TIMEOUT',
  'NETWORK',
  'DNS',
  'NOT_COMPATIBLE',
  'NO_MODELS',
  'PRIVATE_ADDRESS',
  'INTERNAL_HOST',
  'NOT_HTTPS',
  'BAD_PORT',
  'TOO_LARGE',
  'TOO_MANY_REDIRECTS',
  'MODEL_UNKNOWN',
];
export const customCause = (t: T, cause?: string | null) =>
  t(`console.ai.custom.cause.${CAUSES.includes(cause ?? '') ? cause : 'PROVIDER'}`);

const ERRORS = ['BAD_URL', 'BAD_KEY', 'BAD_NAME', 'BAD_MODELS', 'KEY_REQUIRED', 'NO_VAULT', 'READ_ONLY'];
const errorText = (t: T, error: string) =>
  t(`console.ai.custom.error.${ERRORS.includes(error) ? error : 'SERVER'}`);

// ===== Lignes de la carte Fournisseurs =====

export function CustomRows({
  list,
  onAdd,
  onReplace,
}: {
  list: CustomProvider[];
  onAdd: () => void;
  onReplace: (p: CustomProvider) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {list.map((p) => (
        <li key={p.id} className="console-ai-row">
          <span className="console-ai-tile" aria-hidden="true">
            {p.name[0]?.toUpperCase()}
          </span>
          <div className="console-ai-name">
            <b>{p.name}</b>
            <small className="console-ai-cmp-url">
              {t('console.ai.custom.rowSub', { url: p.url, count: p.models.length })}
            </small>
          </div>
          <span className="console-ai-state">
            {p.state === 'connected' ? (
              <span className="console-ai-pill is-ok">
                <Check aria-hidden="true" />
                {t('console.ai.connected')}
              </span>
            ) : (
              <span className="console-ai-pill is-bad">{t('console.ai.refused')}</span>
            )}
          </span>
          <div className="console-ai-acts">
            <small className="fd-muted">
              {p.state === 'refused' ? customCause(t, p.lastTest?.cause) : t('console.ai.custom.keySaved')}
            </small>
            <WriteButton
              className="fd-btn fd-btn--sm"
              label={t('console.ai.custom.replaceOf', { name: p.name })}
              onClick={() => onReplace(p)}
            >
              {t('console.ai.custom.replace')}
            </WriteButton>
          </div>
        </li>
      ))}
      <li className="console-ai-cmp-add-row">
        <WriteButton className="console-ai-cmp-add" onClick={onAdd}>
          <Plus aria-hidden="true" />
          <span>{t('console.ai.custom.add')}</span>
          <small>{t('console.ai.custom.addAside')}</small>
        </WriteButton>
      </li>
    </>
  );
}

// ===== Fenêtre « Ajouter un fournisseur compatible » (et « Remplacer la clé ») =====

export function CustomDialog({
  replace,
  onClose,
  onSaved,
}: {
  /** Fournisseur dont on remplace la clé ; absent : ajout. */
  replace?: CustomProvider;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [name, setName] = useState(replace?.name ?? '');
  const [url, setUrl] = useState(replace?.url ?? '');
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[]>(replace?.models.map((m) => m.upstream) ?? []);
  const [draft, setDraft] = useState('');
  const [listed, setListed] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<'test' | 'load' | 'save' | null>(null);
  const [probe, setProbe] = useState<{ ok: boolean; info?: boolean; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const ready = !!name.trim() && !!url.trim() && !!key.trim() && models.length > 0;
  const target = () => ({
    ...(replace ? { id: replace.id } : {}),
    url: url.trim(),
    key: key.trim(),
  });

  const addModel = (m: string) => {
    const v = m.trim();
    if (!v || /\s/.test(v) || models.includes(v)) return;
    setModels([...models, v]);
  };
  const onDraftKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addModel(draft);
    setDraft('');
  };

  /** « Tester la connexion » et « Charger la liste » : même appel, /models côté serveur. */
  async function runProbe(kind: 'test' | 'load') {
    if (!url.trim() || !key.trim()) return setErr(t('console.ai.custom.needUrlKey'));
    setErr(null);
    setProbe(null);
    setBusy(kind);
    const r = await consoleAi<CustomProbe>('console_custom_probe', target());
    setBusy(null);
    if (!r.ok) return setErr(errorText(t, r.error));
    // Recette UX (20/12) : pas de liste /models, la saisie à la main est acceptée (information, pas une erreur)
    if (!r.result.ok && r.result.cause === 'NO_LIST')
      return setProbe({ ok: true, info: true, text: t('console.ai.custom.noList') });
    if (!r.result.ok) return setProbe({ ok: false, text: customCause(t, r.result.cause) });
    setProbe({ ok: true, text: t('console.ai.custom.testOk', { count: r.result.models.length }) });
    if (kind === 'load') setListed(r.result.models);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setErr(null);
    setBusy('save');
    const r = await consoleAi<{ id: string }>('console_custom_save', {
      ...target(),
      name: name.trim(),
      models,
    });
    setBusy(null);
    // La clé ne reste pas dans la page, quel que soit le résultat
    setKey('');
    if (r.ok) {
      toast(t(replace ? 'console.ai.custom.replaced' : 'console.ai.custom.added', { name: name.trim() }));
      onSaved();
    } else if (r.error === 'TEST_FAILED') setErr(customCause(t, r.cause));
    else if (r.error === 'MODEL_REFUSED')
      setErr(
        t('console.ai.custom.error.MODEL_REFUSED', { model: r.model ?? '', cause: customCause(t, r.cause) }),
      );
    else setErr(errorText(t, r.error));
  }

  const unlisted = listed ? listed.filter((m) => !models.includes(m)) : [];
  return (
    <Modal
      open
      onClose={onClose}
      icon={<Plug />}
      className="console-ai-cmp-dlg"
      title={
        replace ? t('console.ai.custom.replaceTitle', { name: replace.name }) : t('console.ai.custom.title')
      }
      subtitle={t('console.ai.custom.sub')}
      closeLabel={t('common.close')}
      onDismiss={busy ? () => undefined : undefined}
      footer={
        <>
          {/* Dans le pied, pas en « footerLead » : celui-ci est masqué sous 480 px */}
          {/* Retiré pendant l'enregistrement, qui teste lui-même : son texte en cours prend la place */}
          {busy !== 'save' && (
            <BusyButton
              className="console-ai-cmp-test"
              busy={busy === 'test'}
              busyLabel={t('console.ai.custom.testing')}
              disabled={!!busy}
              onClick={() => void runProbe('test')}
            >
              {t('console.ai.custom.test')}
            </BusyButton>
          )}
          <button type="button" className="fd-btn" onClick={onClose} disabled={busy === 'save'}>
            {t('common.cancel')}
          </button>
          <BusyButton
            type="submit"
            form="cmp-f"
            variant="primary"
            busy={busy === 'save'}
            reserve={false}
            busyLabel={t('console.ai.testing')}
            disabled={!ready || !!busy}
          >
            {t(replace ? 'console.ai.custom.save' : 'console.ai.custom.submit')}
          </BusyButton>
        </>
      }
    >
      <form id="cmp-f" className="console-ai-cmp-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="cmp-name">{t('console.ai.custom.name')}</label>
          <input
            id="cmp-name"
            className="fd-input"
            maxLength={40}
            readOnly={!!replace}
            aria-describedby="cmp-name-h"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <span className="help" id="cmp-name-h">
            {t('console.ai.custom.nameHelp')}
          </span>
        </div>
        <div className="field">
          <label htmlFor="cmp-url">{t('console.ai.custom.url')}</label>
          <input
            id="cmp-url"
            className="fd-input"
            type="url"
            inputMode="url"
            spellCheck={false}
            placeholder="https://api.example.com/v1"
            readOnly={!!replace}
            aria-describedby="cmp-url-h"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <span className="help" id="cmp-url-h">
            {t('console.ai.custom.urlHelp')}
          </span>
        </div>
        <div className="field">
          <label htmlFor="cmp-key">{t('console.ai.custom.key')}</label>
          <PasswordInput
            id="cmp-key"
            secret
            autoComplete="off"
            spellCheck={false}
            aria-describedby="cmp-key-h"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <span className="help" id="cmp-key-h">
            {t('console.ai.custom.keyHelp')}
          </span>
        </div>
        <fieldset className="field console-ai-cmp-models">
          <legend>{t('console.ai.custom.models')}</legend>
          <div className="console-ai-cmp-chips">
            {models.map((m) => (
              <span key={m} className="console-ai-cmp-chip">
                {m}
                <button
                  type="button"
                  aria-label={t('console.ai.custom.removeModel', { name: m })}
                  onClick={() => setModels(models.filter((x) => x !== m))}
                >
                  <X aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              className="console-ai-cmp-chip-in"
              aria-label={t('console.ai.custom.modelInput')}
              placeholder={t('console.ai.custom.modelPlaceholder')}
              aria-describedby="cmp-models-h"
              spellCheck={false}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onDraftKey}
            />
            <BusyButton
              className="fd-btn--sm"
              busy={busy === 'load'}
              busyLabel={t('console.ai.custom.testing')}
              disabled={!!busy}
              onClick={() => void runProbe('load')}
            >
              {t('console.ai.custom.load')}
            </BusyButton>
          </div>
          <span className="help" id="cmp-models-h">
            {t('console.ai.custom.modelsHelp')}
          </span>
          {unlisted.length > 0 && (
            <div className="console-ai-cmp-listed" role="group" aria-label={t('console.ai.custom.listed')}>
              {unlisted.map((m) => (
                <button key={m} type="button" className="console-ai-cmp-pick" onClick={() => addModel(m)}>
                  <Plus aria-hidden="true" />
                  {m}
                </button>
              ))}
            </div>
          )}
        </fieldset>
        {probe && (
          <p
            className={
              probe.info
                ? 'console-ai-cmp-probe'
                : probe.ok
                  ? 'console-ai-cmp-probe is-ok'
                  : 'console-ai-cmp-probe is-bad'
            }
            role="status"
          >
            {probe.text}
          </p>
        )}
        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}
      </form>
    </Modal>
  );
}
