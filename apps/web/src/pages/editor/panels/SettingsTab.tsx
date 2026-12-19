import { VarChip } from '../../../components/VarChip';
import { Flag } from '../../../components/inspector/Flag';
import { FormatSection } from '../format/FormatSection';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { CircleAlert, Languages, Plus, Tags, Trash2, X } from 'lucide-react';
import { ONE_LANGUAGE } from '../../../lib/uneLangue';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { VarTextField } from '../vars/VarTextField';
import { useVarCatalog } from '../../../lib/varCatalog';
import type { DemoEditor } from '../useDemoEditor';
import { asSettings, type DemoSettings } from '../types';
import {
  Braces,
  ClipboardList,
  Database,
  ListChecks,
  ListTree,
  Lock,
  Play,
  Presentation,
  Users,
} from 'lucide-react';
import { Fold, SectionTitle } from '../../../components/inspector/Inspector';
import { ReadingModePanel } from './GuidedDemoPanels';
import { DATASET_OPEN } from '../html/ChartFields';
import { publishedColumns, useDataset } from '../data/datasetStore';
import { DEMO_TAG_LIMIT, TAG_COLORS, TAG_LIMIT, useWorkspaceTags } from '../../../components/Tags';
import { Select } from '@flowdsiml/ui';

/** Interrupteur de la maquette (.setting + .switch). */
function SettingSwitch({
  id,
  label,
  checked,
  disabled,
  onChange,
  badge,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
  badge?: ReactNode;
}) {
  return (
    <div className="setting">
      <label className="t-label" htmlFor={id}>
        {label} {badge}
      </label>
      <span className="switch">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          readOnly={!onChange}
          onChange={(e) => onChange?.(e.target.checked)}
        />
        <span />
      </span>
    </div>
  );
}

/** Onglet Réglages de l'éditeur (maquette editeur.html, EDT-11) + formulaire de lead (EDT-08). */
export function SettingsTab({
  editor,
  readOnly,
  onOpenForm,
  showCursors = true,
  onShowCursors,
}: {
  editor: DemoEditor;
  readOnly: boolean;
  /** L22-08 : curseurs des autres personnes (préférence de ce navigateur). */
  showCursors?: boolean;
  onShowCursors?: (on: boolean) => void;
  /** EDT-08 : ouvre le formulaire dans le rail (onglet Étape). */
  onOpenForm: (stepIndex: number, formId: string) => void;
}) {
  const { t } = useTranslation();
  const catalog = useVarCatalog(editor.variables);
  const { current: ws } = useWorkspace();
  const settings = asSettings(editor.demo!.settings);
  const set = (patch: Partial<DemoSettings>) =>
    editor.updateDemo({ settings: { ...settings, ...patch } as DemoSettings as never });
  const autoplay = { enabled: false, delayMs: 4000, ...settings.autoplay };
  const checklist = { enabled: false, title: '', position: 'right' as const, ...settings.checklist };
  const wsGlossary =
    (ws?.settings as { glossary?: { underline?: boolean } } | null)?.glossary?.underline !== false;
  const form = editor.forms[0];
  const gateIndex = form ? editor.steps.findIndex((s) => s.gate_form_id === form.id) : -1;
  const [key, setKey] = useState('');
  const valid = /^[a-z][a-z0-9_]{0,39}$/.test(key);

  async function addVariable(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    await editor.addVariable(key);
    setKey('');
  }

  return (
    <div className="st-panel">
      {/* INSPECTOR-01 v1.1 (Hick, Miller) : 2 sections ouvertes (Langue et étiquettes, Format des écrans), les
          réglages rares repliés avec leur résumé */}
      <div className="sec">
        {/* D23 (r105) : une seule langue ; la rubrique devient « Étiquettes » (icône tags), sans menu de langue. Une
            démo réglée dans une autre langue garde sa valeur enregistrée, sans la montrer ni la modifier */}
        {ONE_LANGUAGE ? (
          <SectionTitle icon={<Tags aria-hidden="true" />}>{t('tags.title')}</SectionTitle>
        ) : (
          <SectionTitle icon={<Languages aria-hidden="true" />}>{t('editor.settings.langTags')}</SectionTitle>
        )}
        {!ONE_LANGUAGE && (
          <div className="field">
            <label htmlFor="th-locale">{t('editor.settings.languageShort')}</label>
            {/* Planche v1.1 : drapeau devant le nom de la langue */}
            <span className="insp-flagsel">
              <Flag lang={settings.locale ?? 'fr'} />
              <Select
                id="th-locale"
                size="sm"
                aria-label={t('editor.settings.language')}
                disabled={readOnly}
                value={settings.locale ?? 'fr'}
                onChange={(e) => set({ locale: e.target.value as NonNullable<DemoSettings['locale']> })}
              >
                {/* L30-03 : langues des copies traduites, chaque nom dans sa langue */}
                <option value="fr">Français</option>
                <option value="en" lang="en">
                  English
                </option>
                <option value="es" lang="es">
                  Español
                </option>
                <option value="de" lang="de">
                  Deutsch
                </option>
                <option value="it" lang="it">
                  Italiano
                </option>
                <option value="pt" lang="pt">
                  Português
                </option>
                <option value="ar" lang="ar" dir="rtl">
                  {'\u0627\u0644\u0639\u0631\u0628\u064a\u0629'}
                </option>
              </Select>
            </span>
          </div>
        )}
        <div className="field">
          <span className="label" id="tg-label">
            {t('tags.title')}
            {/* Recette du lot 6 : pas de « ? » ; les limites restent lues par le lecteur d'écran */}
            <span className="sr-only"> {t('tags.fieldHelp', { ws: TAG_LIMIT, demo: DEMO_TAG_LIMIT })}</span>
          </span>
          <TagsField demoId={editor.demo!.id} wsId={editor.demo!.workspace_id} readOnly={readOnly} />
        </div>
      </div>
      {/* L28-04 : format des écrans après capture */}
      <FormatSection editor={editor} readOnly={readOnly} />
      <Fold
        icon={<Play />}
        title={t('editor.settings.reading')}
        summary={[
          autoplay.enabled
            ? t('editor.settings.sumAuto', { s: String(autoplay.delayMs / 1000).replace('.', ',') })
            : t('editor.settings.sumAutoOff'),
          wsGlossary && settings.glossary !== false ? t('editor.settings.glossary').toLowerCase() : null,
        ]
          .filter(Boolean)
          // Recette du lot 6 : 2 éléments au plus, jamais coupé par « … »
          .slice(0, 2)
          .join(' · ')}
      >
        {/* Recette du lot 6 : le mode lecture vient de Design */}
        <ReadingModePanel editor={editor} readOnly={readOnly} />
        {/* L45 (E6) : une ligne par réglage, aide collée à son interrupteur, sans filet */}
        <div className="fd-stack">
          <SettingSwitch
            id="ap-on"
            label={t('editor.autoplay')}
            checked={autoplay.enabled}
            disabled={readOnly}
            onChange={(v) => set({ autoplay: { ...autoplay, enabled: v } })}
          />
          {autoplay.enabled && (
            <div className="field">
              <label htmlFor="ap-delay">{t('editor.autoplayDelay')}</label>
              <input
                id="ap-delay"
                className="input input-sm"
                type="number"
                min={1.5}
                max={30}
                step={0.5}
                disabled={readOnly}
                value={autoplay.delayMs / 1000}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v))
                    set({
                      autoplay: { ...autoplay, delayMs: Math.round(Math.min(30, Math.max(1.5, v)) * 1000) },
                    });
                }}
              />
              <span className="help">{t('editor.autoplayHelp')}</span>
            </div>
          )}
          {/* L17 : soulignement des termes du glossaire (désactivable par démo) */}
          <div className="fd-stack fd-stack--help">
            <SettingSwitch
              id="gl-on"
              label={t('editor.settings.glossary')}
              checked={wsGlossary && settings.glossary !== false}
              disabled={readOnly || !wsGlossary}
              onChange={(v) => set({ glossary: v })}
            />
            <p className="help">
              {t(wsGlossary ? 'editor.settings.glossaryHelp' : 'editor.settings.glossaryOff')}
            </p>
          </div>
          {/* Barre de progression du lecteur (réglage de la démo, rangé dans son thème) */}
          <div className="fd-stack fd-stack--help">
            <SettingSwitch
              id="pg-on"
              label={t('editor.settings.progress')}
              checked={settings.theme?.progress !== false}
              disabled={readOnly}
              onChange={(v) => set({ theme: { ...settings.theme, progress: v } })}
            />
            <p className="help">
              {t(
                settings.theme?.progress !== false
                  ? 'editor.settings.progressHelp'
                  : 'editor.settings.progressOffHelp',
              )}
            </p>
          </div>
        </div>
      </Fold>

      <Fold
        icon={<Braces />}
        title={t('editor.settings.variablesShort')}
        summary={
          editor.variables.length
            ? t('editor.settings.varsCount', { count: editor.variables.length })
            : t('editor.settings.sumNone_f')
        }
      >
        {editor.variables.length === 0 && <p className="help">{t('editor.variablesHint')}</p>}
        {editor.variables.map((v) => (
          <div key={v.id} className="field-row var-row">
            {/* L46 : la pastille (nom seul, jamais la clé) ; le résumé dit le nombre de variables */}
            <VarChip label={v.label || v.key} />
            <label className="sr-only" htmlFor={`v-d-${v.id}`}>
              {t('editor.variableDefault')}
            </label>
            <span className="grow muted t-caption var-default">
              {t('editor.settings.defaultIs')}
              <input
                id={`v-d-${v.id}`}
                className="input input-sm"
                maxLength={200}
                disabled={readOnly}
                value={v.default_value}
                onChange={(e) => editor.updateVariable(v.id, { default_value: e.target.value })}
              />
            </span>
            {!readOnly && (
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-icon"
                aria-label={t('editor.settings.deleteVariable', { key: v.key })}
                onClick={() => void editor.deleteVariable(v.id)}
              >
                <Trash2 aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {!readOnly && (
          <form onSubmit={addVariable} className="row-3 var-add">
            <input
              className="input input-sm t-mono grow"
              placeholder="company"
              aria-label={t('editor.variableKey')}
              value={key}
              onChange={(e) => setKey(e.target.value.toLowerCase())}
            />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={!valid}>
              <Plus aria-hidden="true" />
              {t('editor.addVariable')}
            </button>
          </form>
        )}
      </Fold>

      {/* L25-09 : jeu de données CSV (données fictives ou agrégées) */}
      <DatasetSection editor={editor} readOnly={readOnly} />

      <Fold
        icon={<ClipboardList />}
        title={t('editor.leadForm')}
        summary={
          form && gateIndex >= 0
            ? t('editor.settings.sumBefore', { n: gateIndex + 1 })
            : form
              ? t('editor.settings.sumNotPlaced')
              : t('editor.settings.sumNone_m')
        }
      >
        <p className="help sec-help">
          {form && gateIndex >= 0
            ? t('editor.form.inRail', { n: gateIndex + 1 })
            : form
              ? t('editor.form.notPlaced')
              : t('editor.leadFormHint')}
        </p>
        {!readOnly && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              void (async () => {
                const f = form ?? (await editor.createForm(ws?.name ?? ''));
                if (!f) return;
                // Nouveau formulaire : avant la 2e étape (ou la seule étape)
                let i = editor.steps.findIndex((s) => s.gate_form_id === f.id);
                if (i < 0) {
                  i = Math.min(1, editor.steps.length - 1);
                  const target = editor.steps[i];
                  if (!target) return;
                  editor.updateStep(target.id, { gate_form_id: f.id });
                }
                onOpenForm(i, f.id);
              })()
            }
          >
            <ClipboardList aria-hidden="true" />
            {form ? t('editor.form.open') : t('editor.createForm')}
          </button>
        )}
      </Fold>

      <Fold
        icon={<ListTree />}
        title={t('editor.chapters')}
        summary={
          editor.chapters.length
            ? t('editor.settings.sumChapters', { count: editor.chapters.length })
            : t('editor.settings.sumNone_m')
        }
      >
        <div className="insp-fold__acts">
          {!readOnly && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void editor.addChapter(t('editor.chapterN', { n: editor.chapters.length + 1 }))}
            >
              <Plus aria-hidden="true" />
              {t('editor.settings.add')}
            </button>
          )}
        </div>
        <p className="help sec-help">{t('editor.chaptersHint')}</p>
        {editor.chapters.map((c) => (
          <div key={c.id} className="field-row">
            <input
              className="input input-sm grow"
              aria-label={t('editor.chapter')}
              maxLength={120}
              disabled={readOnly}
              value={c.title}
              onChange={(e) => editor.updateChapter(c.id, { title: e.target.value })}
            />
            {!readOnly && (
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-icon"
                aria-label={t('common.delete')}
                onClick={() => void editor.deleteChapter(c.id)}
              >
                <Trash2 aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </Fold>

      <Fold
        icon={<ListChecks />}
        title={t('editor.advanced.checklist.title')}
        summary={checklist.enabled ? t('editor.settings.sumShown_f') : t('editor.settings.sumHidden_f')}
      >
        <SettingSwitch
          id="cl-on"
          label={t('editor.advanced.checklist.show')}
          checked={checklist.enabled}
          disabled={readOnly}
          onChange={(v) => set({ checklist: { ...checklist, enabled: v } })}
        />
        {checklist.enabled && (
          <>
            <VarTextField
              singleLine
              id="cl-heading"
              label={t('editor.advanced.checklist.heading')}
              maxLength={80}
              catalog={catalog}
              canManage={!readOnly}
              disabled={readOnly}
              value={checklist.title}
              placeholder={t('editor.advanced.checklist.headingPlaceholder')}
              onChange={(v) => set({ checklist: { ...checklist, title: v } })}
            />
            <div className="field">
              <span className="label" id="cl-pos">
                {t('editor.advanced.checklist.position')}
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="cl-pos">
                {(['left', 'right', 'collapsed'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    disabled={readOnly}
                    aria-checked={checklist.position === p}
                    onClick={() => set({ checklist: { ...checklist, position: p } })}
                  >
                    {t(`editor.advanced.checklist.${p}`)}
                  </button>
                ))}
              </div>
            </div>
            <p className="help">
              {t('editor.advanced.checklist.itemsHelp')}
              {editor.chapters.length === 0 && ` ${t('editor.checklistNoChapter')}`}
            </p>
          </>
        )}
      </Fold>

      {onShowCursors && (
        <Fold
          icon={<Users />}
          title={t('presence.collab')}
          summary={showCursors ? t('editor.settings.sumCursorsOn') : t('editor.settings.sumCursorsOff')}
        >
          <SettingSwitch
            id="show-cursors"
            label={t('presence.showCursors')}
            checked={showCursors}
            onChange={onShowCursors}
          />
        </Fold>
      )}

      {/* L26-09 : notes du présentateur pour toute la démo (jamais publiées ni exportées) */}
      <Fold
        icon={<Presentation />}
        title={t('editor.settings.notesShort')}
        summary={
          editor.demo?.presenter_notes?.trim()
            ? t('editor.settings.sumChars', { count: editor.demo.presenter_notes.length })
            : t('editor.settings.sumEmpty')
        }
      >
        <div className="notes-sec">
          <p className="insp-scope notes-lock">
            <Lock aria-hidden="true" />
            {t('editor.notes.private')}
          </p>
          <div className="field">
            <label className="sr-only" htmlFor="demo-notes">
              {t('editor.notes.demoLabel')}
            </label>
            <textarea
              id="demo-notes"
              className="textarea"
              maxLength={2000}
              rows={4}
              aria-describedby="demo-notes-h"
              readOnly={readOnly}
              value={editor.demo?.presenter_notes ?? ''}
              onChange={(e) => editor.updateDemo({ presenter_notes: e.target.value.slice(0, 2000) })}
            />
          </div>
          <p className="help" id="demo-notes-h">
            {t('editor.notes.demoHelp')}
          </p>
        </div>
      </Fold>
    </div>
  );
}

/** Champ à pastilles : retrait par pastille, ajout (ou création) par saisie puis Entrée. */
function TagsField({ demoId, wsId, readOnly }: { demoId: string; wsId: string; readOnly: boolean }) {
  const { t } = useTranslation();
  const store = useWorkspaceTags(wsId);
  const [q, setQ] = useState('');
  const mine = store.tagsOf(demoId);
  const add = async () => {
    const name = q.trim();
    if (!name) return;
    let tag = store.tags.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
    if (!tag) {
      // Nouvelle étiquette : couleur suivante de la palette
      const color = TAG_COLORS[store.tags.length % TAG_COLORS.length]!;
      tag = (await store.create(name, color)) ?? undefined;
    }
    if (tag && !mine.some((x) => x.id === tag!.id)) await store.toggle(demoId, tag.id, true);
    setQ('');
  };
  return (
    <div className="tg-wrap">
      <div className="tg-field" role="group" aria-labelledby="tg-label">
        {mine.map((x) => (
          <span key={x.id} className={`tg tg--${x.color} tg--removable`}>
            {x.name}
            {!readOnly && (
              <button
                type="button"
                aria-label={t('tags.remove', { name: x.name })}
                onClick={() => void store.toggle(demoId, x.id, false)}
              >
                <X aria-hidden="true" />
              </button>
            )}
          </span>
        ))}
        {!readOnly && mine.length < DEMO_TAG_LIMIT && (
          <input
            list="tg-suggest"
            value={q}
            maxLength={32}
            aria-label={t('tags.add')}
            placeholder={t('tags.addPlaceholder')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void add();
              }
            }}
          />
        )}
        <datalist id="tg-suggest">
          {store.tags
            .filter((x) => !mine.some((m) => m.id === x.id))
            .map((x) => (
              <option key={x.id} value={x.name} />
            ))}
        </datalist>
      </div>
      {store.error && (
        <p className="error-msg" role="alert">
          <CircleAlert aria-hidden="true" />
          {store.error}
        </p>
      )}
    </div>
  );
}

function DatasetSection({ editor, readOnly }: { editor: DemoEditor; readOnly: boolean }) {
  const { t } = useTranslation();
  const { dataset } = useDataset(editor.demo?.id);
  return (
    <Fold
      icon={<Database />}
      title={t('editor.dataset.title')}
      summary={dataset ? dataset.name : t('editor.settings.sumNone_m')}
    >
      {/* L45 (E4) : texte → son bouton à 12 px */}
      <div className="fd-stack fd-stack--action">
        {dataset ? (
          <p className="help">
            <b>{dataset.name}</b>
            {' · '}
            {t('editor.dataset.summary', {
              rows: dataset.rows.length,
              cols: dataset.columns.length,
              bound: publishedColumns(dataset).length,
            })}
          </p>
        ) : (
          <p className="help">{t('editor.dataset.none')}</p>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={readOnly}
          onClick={() => window.dispatchEvent(new CustomEvent(DATASET_OPEN))}
        >
          <Database aria-hidden="true" />
          {dataset ? t('editor.dataset.edit') : t('editor.dataset.import')}
        </button>
      </div>
    </Fold>
  );
}
