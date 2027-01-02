import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, KeyRound } from 'lucide-react';
import { Modal } from '@flowdsiml/ui';
import { formatRecordDate } from '../../lib/format';
import { useToast } from '../../components/Toast';
import { WriteButton } from './shared';
import { PasswordInput } from '@flowdsiml/ui/password-react';
import { type ProviderState, consoleAi } from './consoleAi';
import { BusyButton } from '../../components/BusyButton';

/** Libellé d'une cause nommée (« Le fournisseur refuse la clé (401) »). */
export function causeText(
  t: (k: string, o?: Record<string, unknown>) => string,
  cause?: string | null,
  status?: number,
) {
  const known = [
    'KEY_REFUSED',
    'KEY_FORBIDDEN',
    'MODEL_UNKNOWN',
    'BUSY',
    'PROVIDER_DOWN',
    'TIMEOUT',
    'NETWORK',
  ];
  return t(`console.ai.cause.${known.includes(cause ?? '') ? cause : 'PROVIDER'}`, { status: status ?? '' });
}

export function ProviderRow({
  p,
  quiet,
  onKey,
  onTested,
}: {
  p: ProviderState;
  /** État vide : « Ajouter la clé » en secondaire, « Ajouter une clé » reste le seul bouton primaire. */
  quiet: boolean;
  onKey: () => void;
  onTested: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const has = p.state !== 'missing';
  const test = async () => {
    setBusy(true);
    const r = await consoleAi<{ ok: boolean; ms: number; cause?: string; status?: number }>(
      'console_key_test',
      {
        provider: p.provider,
      },
    );
    setBusy(false);
    if (r.ok && r.result.ok) toast(t('console.ai.testOk', { name: p.label, ms: r.result.ms }));
    else if (r.ok)
      toast(
        t('console.ai.testKo', { name: p.label, cause: causeText(t, r.result.cause, r.result.status) }),
        undefined,
        { tone: 'warning' },
      );
    else
      toast(
        t('console.ai.testKo', { name: p.label, cause: causeText(t, r.cause ?? r.error, r.status) }),
        undefined,
        { tone: 'warning' },
      );
    onTested();
  };
  const helpId = `ai-${p.provider}-h`;
  return (
    <li className="console-ai-row">
      <span className="console-ai-tile" aria-hidden="true">
        {p.label[0]}
      </span>
      <div className="console-ai-name">
        <b>{p.label}</b>
        <small>{t(`console.ai.use.${p.provider}`)}</small>
      </div>
      <span className="console-ai-state">
        {p.state === 'connected' ? (
          <span className="console-ai-pill is-ok">
            <Check aria-hidden="true" />
            {t('console.ai.connected')}
          </span>
        ) : p.state === 'refused' ? (
          <span className="console-ai-pill is-bad">{t('console.ai.refused')}</span>
        ) : (
          <span className="console-ai-pill is-warn">{t('console.ai.missing')}</span>
        )}
      </span>
      <div className="console-ai-acts">
        <small className="fd-muted" id={helpId}>
          {p.state === 'refused'
            ? causeText(t, p.lastTest?.cause, undefined)
            : p.source === 'vault' && p.addedAt
              ? t('console.ai.addedOn', { date: formatRecordDate(p.addedAt) })
              : p.source === 'env'
                ? t('console.ai.deployed')
                : ''}
        </small>
        {has && (
          <WriteButton
            className="fd-btn fd-btn--sm"
            label={t('console.ai.testOf', { name: p.label })}
            disabled={busy}
            onClick={() => void test()}
          >
            {t('console.ai.test')}
          </WriteButton>
        )}
        <WriteButton
          className={`fd-btn fd-btn--sm${has || quiet ? '' : ' fd-btn--primary'}`}
          label={t(has ? 'console.ai.replaceOf' : 'console.ai.addOf', { name: p.label })}
          onClick={onKey}
        >
          {!has && <KeyRound aria-hidden="true" />}
          {t(has ? 'console.ai.replace' : 'console.ai.add')}
        </WriteButton>
      </div>
    </li>
  );
}

export function KeyDialog({
  p,
  onClose,
  onSaved,
}: {
  p: ProviderState;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const has = p.state !== 'missing';
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = key.trim();
    setErr(null);
    if (value.length < 10 || /\s/.test(value)) return setErr(t('console.ai.badKey'));
    setBusy(true);
    const r = await consoleAi<{ ok: true; ms: number; replaced: boolean }>('console_key_save', {
      provider: p.provider,
      key: value,
    });
    setBusy(false);
    // La clé ne reste pas dans la page, quel que soit le résultat
    setKey('');
    if (r.ok) {
      toast(
        t(r.result.replaced ? 'console.ai.replaced' : 'console.ai.added', { name: p.label, ms: r.result.ms }),
      );
      onSaved();
    } else if (r.error === 'KEY_TEST') setErr(causeText(t, r.cause, r.status));
    else if (r.error === 'BAD_KEY') setErr(t('console.ai.badKey'));
    else setErr(t('console.ai.saveError'));
  }
  return (
    <Modal
      open
      onClose={onClose}
      icon={<KeyRound />}
      title={t(has ? 'console.ai.replaceTitle' : 'console.ai.addTitle', { name: p.label })}
      closeLabel={t('common.close')}
      onDismiss={busy ? () => undefined : undefined}
      footer={
        <>
          <button type="button" className="fd-btn" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <BusyButton
            type="submit"
            form="ai-key-f"
            variant="primary"
            busy={busy}
            busyLabel={t('console.ai.testing')}
          >
            {t('console.ai.testSave')}
          </BusyButton>
        </>
      }
    >
      <form id="ai-key-f" className="field" onSubmit={submit} noValidate>
        <label htmlFor="ai-key">{t('console.ai.keyLabel')}</label>
        <PasswordInput
          id="ai-key"
          secret
          autoComplete="off"
          spellCheck={false}
          aria-invalid={err ? true : undefined}
          aria-describedby={`ai-key-h${err ? ' ai-key-e' : ''}`}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        {err && (
          <span className="field-error" id="ai-key-e" role="alert">
            {err}
          </span>
        )}
        <span className="help" id="ai-key-h">
          {t('console.ai.keyHelp')}
        </span>
      </form>
    </Modal>
  );
}
