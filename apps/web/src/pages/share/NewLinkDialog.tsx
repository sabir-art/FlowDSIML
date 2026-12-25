import { CircleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tables } from '@flowdsiml/supabase-types';
import { formatDate } from '../../lib/format';
import {
  PersonalPageFields,
  emptyPersonalPage,
  personalPageErrors,
  type PersonalPageDraft,
} from './PersonalPageFields';
import { LinkVarFields } from './LinkVarFields';
import { COHORT_MAX } from './linksCsv';
import { Select } from '@flowdsiml/ui';

/** Modale « Nouveau lien personnalisé » (PRT-05). */
export function NewLinkDialog({
  variables,
  publicPage,
  members,
  datasetRows,
  demoTitle,
  cohortList,
  onEnablePublicPage,
  onClose,
  onCreate,
}: {
  variables: Tables<'variables'>[];
  cohortList: string[];
  publicPage: { enabled: boolean; cta: { label: string; url: string } | null };
  members: Array<{ id: string; name: string }>;
  datasetRows: string[] | null;
  demoTitle: string;
  onEnablePublicPage: () => void;
  onClose: () => void;
  onCreate: (
    name: string,
    vars: Record<string, string>,
    days: number | null,
    pp: PersonalPageDraft,
    cohort: string,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [cohort, setCohort] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [expires, setExpires] = useState(false);
  const [days, setDays] = useState(30);
  const [err, setErr] = useState<Record<string, string>>({});
  // L25-13 : activée par défaut si la page publique l'est
  const [pp, setPp] = useState<PersonalPageDraft>(() => emptyPersonalPage(publicPage.enabled));
  // La page publique peut être lue après l'ouverture (réseau lent) : le défaut la suit, tant que la personne n'a
  // pas choisi elle-même
  const chosen = useRef(false);
  useEffect(() => {
    if (!chosen.current) setPp((d) => ({ ...d, enabled: publicPage.enabled }));
  }, [publicPage.enabled]);
  const ppErr = personalPageErrors(pp);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t('validation.required');
    for (const v of variables) {
      const val = (values[v.key] ?? '').trim();
      if (v.key.includes('email') && val && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val))
        errs[v.key] = t('share.invalidEmail');
    }
    setErr(errs);
    if (Object.keys(errs).length || Object.keys(ppErr).length) return;
    const vars = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()));
    await onCreate(name.trim(), vars, expires ? days : null, pp, cohort.trim().replace(/\s+/g, ' '));
  }
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal modal-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sh-link-t"
        onSubmit={submit}
        noValidate
      >
        <div className="modal-head">
          <h2 id="sh-link-t">{t('share.newLinkTitle')}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label htmlFor="sh-ln">{t('share.linkName')}</label>
            <input
              id="sh-ln"
              className="input"
              autoFocus
              maxLength={120}
              placeholder={t('share.linkNamePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={err.name ? true : undefined}
              aria-describedby={err.name ? 'sh-ln-e sh-ln-h' : 'sh-ln-h'}
            />
            {err.name && (
              <span className="error-msg" id="sh-ln-e">
                <CircleAlert aria-hidden="true" />
                {err.name}
              </span>
            )}
            <span className="help" id="sh-ln-h">
              {t('share.linkNameHelp')}
            </span>
          </div>
          {/* L38-3 : groupe (session de formation), avec les groupes existants en suggestion */}
          <div className="field">
            <label htmlFor="sh-cohort">
              {t('share.cohort')} <span className="opt">{t('plans.optional')}</span>
            </label>
            <input
              id="sh-cohort"
              className="input"
              list="sh-cohort-l"
              maxLength={COHORT_MAX}
              placeholder={t('share.cohortPlaceholder')}
              value={cohort}
              onChange={(e) => setCohort(e.target.value)}
            />
            <datalist id="sh-cohort-l">
              {cohortList.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <LinkVarFields variables={variables} values={values} errors={err} onChange={setValues} />
          <PersonalPageFields
            draft={pp}
            onChange={(d) => {
              if (d.enabled !== pp.enabled) chosen.current = true;
              setPp(d);
            }}
            publicPage={publicPage}
            members={members}
            datasetRows={datasetRows}
            values={values}
            variables={variables}
            demoTitle={demoTitle}
            onEnablePublicPage={onEnablePublicPage}
            errors={ppErr}
          />
          <div className="setting sh-exp">
            <span className="t-label">{t('share.expiration')}</span>
            <span className="switch">
              <input
                type="checkbox"
                aria-label={t('share.expiration')}
                checked={expires}
                onChange={(e) => setExpires(e.target.checked)}
              />
              <span />
            </span>
          </div>
          {expires && (
            <div className="field">
              <label htmlFor="sh-days">{t('share.expiresAfter')}</label>
              <Select id="sh-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[7, 30, 90].map((d) => (
                  <option key={d} value={d}>
                    {t('share.expiresIn', {
                      count: d,
                      date: formatDate(new Date(Date.now() + d * 86400_000).toISOString()),
                    })}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary">
            {t('share.createAndCopy')}
          </button>
        </div>
      </form>
    </div>
  );
}
