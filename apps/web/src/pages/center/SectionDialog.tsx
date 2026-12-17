import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Search, Tag } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import {
  AUTO_DEFAULT,
  SECTION_LIMITS,
  newSectionId,
  sectionValid,
  type AutoRule,
  type ModuleSection,
} from './centerSections';

/** Fenêtre ouverte : nouvelle section (Collection ou Automatique), modification ou renommage d'une section. */
export type SectionDialogState =
  { mode: 'new'; type: 'collection' | 'auto' } | { mode: 'edit' | 'rename'; section: ModuleSection };

/**
 * Lot 2 (F4 §3) : créer ou modifier une section Collection (liste libre de démos publiées) ou Automatique (règle
 * sur les étiquettes ou la date de publication). Les identifiants proposés sont ceux de l'espace ; la base les
 * revérifie (center_draft_valid).
 */
export function SectionDialog({
  state,
  demos,
  tags,
  onSave,
  onClose,
}: {
  state: SectionDialogState;
  /** Démos publiées et non supprimées de l'espace. */
  demos: Array<{ id: string; title: string }>;
  tags: Array<{ id: string; name: string }>;
  onSave: (s: ModuleSection) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const initial: ModuleSection = useMemo(() => {
    if (state.mode !== 'new') return state.section;
    return state.type === 'collection'
      ? { id: newSectionId(), type: 'collection', title: '', visible: true, demoIds: [] }
      : {
          id: newSectionId(),
          type: 'auto',
          title: '',
          visible: true,
          rule: { by: 'recent', days: AUTO_DEFAULT.days },
          limit: AUTO_DEFAULT.limit,
        };
  }, [state]);
  const [sec, setSec] = useState<ModuleSection>(initial);
  const [q, setQ] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => setSec(initial), [initial]);
  const renameOnly = state.mode === 'rename';
  const titleMissing = !sec.title.trim();
  const ok = sectionValid(sec);
  const heading =
    state.mode === 'new'
      ? t(state.type === 'collection' ? 'center.sections.newCollection' : 'center.sections.newAuto')
      : t(renameOnly ? 'center.sections.renameTitle' : 'center.sections.editTitle', {
          title: state.section.title,
        });
  const shown = demos.filter((d) => d.title.toLowerCase().includes(q.trim().toLowerCase()));
  const save = () => {
    setTried(true);
    if (!ok) return;
    onSave({ ...sec, title: sec.title.trim() });
  };
  const setRule = (rule: AutoRule) => sec.type === 'auto' && setSec({ ...sec, rule });

  return (
    <Modal
      open
      onClose={onClose}
      size={renameOnly ? 'sm' : 'md'}
      className="sec14-modal"
      icon={sec.type === 'collection' ? <FolderOpen /> : <Tag />}
      title={heading}
      closeLabel={t('common.close')}
      footerLead={
        !renameOnly && sec.type === 'collection'
          ? t('center.sections.chosen', { count: sec.demoIds.length })
          : undefined
      }
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" aria-disabled={(tried && !ok) || undefined} onClick={save}>
            {t('center.sections.save')}
          </Button>
        </>
      }
    >
      <div className="sec14-body">
        <div className="fd-field">
          <label className="fd-label" htmlFor="sec14-title">
            {t('center.sections.fieldTitle')}
          </label>
          <input
            id="sec14-title"
            className="fd-input"
            value={sec.title}
            maxLength={SECTION_LIMITS.title}
            aria-invalid={(tried && titleMissing) || undefined}
            aria-describedby={tried && titleMissing ? 'sec14-title-err' : undefined}
            onChange={(e) => setSec({ ...sec, title: e.target.value })}
          />
          {tried && titleMissing && (
            <p className="fd-help sec14-err" id="sec14-title-err">
              {t('center.sections.titleRequired')}
            </p>
          )}
        </div>

        {!renameOnly && sec.type === 'collection' && (
          <fieldset className="sec14-set">
            <legend className="fd-label">{t('center.sections.modules')}</legend>
            {demos.length === 0 ? (
              <p className="fd-help">{t('center.sections.noDemos')}</p>
            ) : (
              <>
                <label className="fd-toolbar__search sec14-search">
                  <Search aria-hidden="true" />
                  <input
                    type="search"
                    aria-label={t('center.sections.search')}
                    placeholder={t('center.sections.search')}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </label>
                <ul className="sec14-list">
                  {shown.map((d) => {
                    const on = sec.demoIds.includes(d.id);
                    const full = !on && sec.demoIds.length >= SECTION_LIMITS.demos;
                    return (
                      <li key={d.id}>
                        <label className="fd-check">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={full}
                            onChange={() =>
                              setSec({
                                ...sec,
                                demoIds: on ? sec.demoIds.filter((x) => x !== d.id) : [...sec.demoIds, d.id],
                              })
                            }
                          />
                          <span>{d.title}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {sec.demoIds.length >= SECTION_LIMITS.demos && (
                  <p className="fd-help">{t('center.sections.tooMany', { max: SECTION_LIMITS.demos })}</p>
                )}
              </>
            )}
          </fieldset>
        )}

        {!renameOnly && sec.type === 'auto' && (
          <>
            <fieldset className="sec14-set">
              <legend className="fd-label">{t('center.sections.rule')}</legend>
              <div className="sec14-rule">
                <label className="fd-check">
                  <input
                    type="radio"
                    name="sec14-rule"
                    checked={sec.rule.by === 'recent'}
                    onChange={() => setRule({ by: 'recent', days: AUTO_DEFAULT.days })}
                  />
                  <span>{t('center.sections.ruleRecent')}</span>
                </label>
                <label className="fd-check">
                  <input
                    type="radio"
                    name="sec14-rule"
                    checked={sec.rule.by === 'tag'}
                    onChange={() => setRule({ by: 'tag', tagIds: [] })}
                  />
                  <span>{t('center.sections.ruleTag')}</span>
                </label>
              </div>
            </fieldset>
            {sec.rule.by === 'recent' ? (
              <div className="fd-field">
                <label className="fd-label" htmlFor="sec14-days">
                  {t('center.sections.days')}
                </label>
                <input
                  id="sec14-days"
                  className="fd-input sec14-num"
                  type="number"
                  min={SECTION_LIMITS.days[0]}
                  max={SECTION_LIMITS.days[1]}
                  value={sec.rule.days}
                  onChange={(e) => setRule({ by: 'recent', days: Math.round(Number(e.target.value)) })}
                />
              </div>
            ) : (
              <fieldset className="sec14-set">
                <legend className="fd-label">{t('center.sections.tags')}</legend>
                <p className="fd-help">
                  {tags.length ? t('center.sections.tagsHelp') : t('center.sections.noTags')}
                </p>
                <ul className="sec14-list sec14-list--tags">
                  {tags.map((g) => {
                    const ids = sec.rule.by === 'tag' ? sec.rule.tagIds : [];
                    const on = ids.includes(g.id);
                    return (
                      <li key={g.id}>
                        <label className="fd-check">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={!on && ids.length >= SECTION_LIMITS.tags}
                            onChange={() =>
                              setRule({
                                by: 'tag',
                                tagIds: on ? ids.filter((x) => x !== g.id) : [...ids, g.id],
                              })
                            }
                          />
                          <span>{g.name}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            )}
            <div className="fd-field">
              <label className="fd-label" htmlFor="sec14-limit">
                {t('center.sections.limit')}
              </label>
              <input
                id="sec14-limit"
                className="fd-input sec14-num"
                type="number"
                min={SECTION_LIMITS.limit[0]}
                max={SECTION_LIMITS.limit[1]}
                value={sec.limit ?? AUTO_DEFAULT.limit}
                onChange={(e) => setSec({ ...sec, limit: Math.round(Number(e.target.value)) })}
              />
            </div>
          </>
        )}
        {!renameOnly && <p className="fd-help">{t('center.sections.help')}</p>}
      </div>
    </Modal>
  );
}
