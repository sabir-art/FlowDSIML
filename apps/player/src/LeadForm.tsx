import { Fragment } from 'preact';
import { safeExternalUrl } from '@flowdsiml/manifest';
import { useRef, useState } from 'preact/hooks';
import { useModalFocus } from './modalFocus';
import type { LeadForm as LeadFormT } from '@flowdsiml/manifest';
import { ArrowRight } from 'lucide-preact';
import { fmt, type Dict } from './i18n';
import { autoCompleteOf, labelInSentence } from './leadFields';

/** Case du consentement : son nom dans le formulaire (les clés des champs n'ont pas de deux-points). */
const CONSENT = ':consent';

export function LeadForm({
  form,
  privacyUrl,
  workspaceName,
  t,
  sub,
  onSubmit,
  onSkip,
  rich,
}: {
  form: LeadFormT;
  privacyUrl?: string | null;
  /** PY-5 : « Données traitées par … » (toujours affiché). */
  workspaceName?: string;
  t: Dict;
  sub: (s: string) => string;
  onSubmit: (d: { email: string; fields: Record<string, string>; consent: boolean }) => Promise<void>;
  onSkip: () => void;
  /** Texte riche avec variables, en HTML sûr (richTextToHtml). */
  rich: (s: string) => string;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const fields = form.fields.some((f) => f.type === 'email')
    ? form.fields
    : [{ key: 'email', label: t.emailPro, type: 'email' as const, required: true }, ...form.fields];

  /** VT-08 : nos messages, sous chaque champ en faute (clé du champ, ou CONSENT), au lieu de la bulle du navigateur. */
  const [faults, setFaults] = useState<Record<string, string>>({});
  /** Nombre de champs en faute au dernier envoi, annoncé. */
  const [left, setLeft] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const tr = t as unknown as Record<string, string>;
  const labelOf = (f: (typeof fields)[number]) =>
    f.type === 'email' && /^e-?mail( professionnel)?$/i.test(f.label.trim()) ? t.emailPro : sub(f.label);
  const inputOf = (key: string) => formRef.current?.elements.namedItem(key) as HTMLInputElement | null;

  function faultOf(f: (typeof fields)[number]): string | null {
    const value = (values[f.key] ?? '').trim();
    if (!value) {
      if (!f.required && f.type !== 'email') return null;
      const label = labelInSentence(labelOf(f));
      return label ? fmt(tr, 'fieldMissing', { label }) : t.fieldEmpty;
    }
    return f.type === 'email' && inputOf(f.key)?.validity.typeMismatch ? t.emailBad : null;
  }
  /** Un message s'efface dès que son champ est corrigé. */
  const clear = (key: string) =>
    setFaults((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));

  /** VT-09 : « Entrée » passe au champ suivant ; sur le dernier, elle envoie. */
  function onEnter(e: KeyboardEvent, i: number) {
    const next = fields[i + 1];
    if (e.key !== 'Enter' || e.isComposing || !next) return;
    e.preventDefault();
    inputOf(next.key)?.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();
    const found: Record<string, string> = {};
    for (const f of fields) {
      const fault = faultOf(f);
      if (fault) found[f.key] = fault;
    }
    if (form.consentText && !consent) found[CONSENT] = t.consentMissing;
    setFaults(found);
    const keys = Object.keys(found);
    setLeft(keys.length ? fmt(tr, 'fieldsLeft', { count: keys.length }) : '');
    if (keys.length) return inputOf(keys[0]!)?.focus();
    setBusy(true);
    setError(false);
    try {
      const emailField = fields.find((f) => f.type === 'email')!;
      const { [emailField.key]: email = '', ...rest } = values;
      await onSubmit({ email, fields: rest, consent });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const modal = useModalFocus<HTMLDivElement>();
  return (
    <div ref={modal} class="p-overlay" role="dialog" aria-modal="true" aria-labelledby="p-form-title">
      <form ref={formRef} class="p-form" onSubmit={submit} noValidate>
        <h2 id="p-form-title">{sub(form.title)}</h2>
        {/* L46-bis : introduction en texte riche (variables remplacées, HTML sûr par construction) */}
        {form.description && <p dangerouslySetInnerHTML={{ __html: rich(form.description) }} />}
        {fields.map((f, i) => (
          <Fragment key={f.key}>
            <label class="p-field">
              <span>
                {labelOf(f)}
                {(f.required || f.type === 'email') && <span aria-hidden="true"> *</span>}
              </span>
              <input
                type={f.type}
                name={f.key}
                required={f.required || f.type === 'email'}
                maxLength={200}
                autoComplete={autoCompleteOf(
                  f,
                  fields.map((x) => x.label),
                )}
                enterKeyHint={i < fields.length - 1 ? 'next' : 'send'}
                aria-invalid={faults[f.key] ? true : undefined}
                aria-describedby={faults[f.key] ? `p-fault-${i}` : undefined}
                value={values[f.key] ?? ''}
                onKeyDown={(e) => onEnter(e, i)}
                onInput={(e) => {
                  const el = e.target as HTMLInputElement;
                  setValues({ ...values, [f.key]: el.value });
                  if (faults[f.key] && el.value.trim() && !el.validity.typeMismatch) clear(f.key);
                }}
              />
            </label>
            {faults[f.key] && (
              <p class="p-error" id={`p-fault-${i}`}>
                {faults[f.key]}
              </p>
            )}
          </Fragment>
        ))}
        {form.consentText && (
          <>
            <label class="p-consent">
              <input
                type="checkbox"
                name={CONSENT}
                required
                checked={consent}
                aria-invalid={faults[CONSENT] ? true : undefined}
                aria-describedby={faults[CONSENT] ? 'p-fault-consent' : undefined}
                onChange={(e) => {
                  setConsent((e.target as HTMLInputElement).checked);
                  clear(CONSENT);
                }}
              />
              <span>{sub(form.consentText)}</span>
            </label>
            {faults[CONSENT] && (
              <p class="p-error" id="p-fault-consent">
                {faults[CONSENT]}
              </p>
            )}
          </>
        )}
        <p class="sr-only" role="alert">
          {left}
        </p>
        <p class="p-privacy">
          {workspaceName
            ? fmt(t as unknown as Record<string, string>, 'processedBy', { ws: workspaceName })
            : t.processedByUnknown}
          {privacyUrl && (
            <>
              {' '}
              <a href={safeExternalUrl(privacyUrl) ?? undefined} target="_blank" rel="noopener noreferrer">
                {t.privacy}
              </a>
            </>
          )}
        </p>
        {error && <p class="p-error">{t.formError}</p>}
        <div class="p-actions">
          {form.skippable && (
            <button type="button" class="p-btn p-btn-ghost" onClick={onSkip}>
              {t.skip}
            </button>
          )}
          <button type="submit" class="p-btn p-btn-primary" disabled={busy}>
            {busy ? t.sending : sub(form.submitLabel)}
            {!busy && <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </div>
      </form>
    </div>
  );
}
