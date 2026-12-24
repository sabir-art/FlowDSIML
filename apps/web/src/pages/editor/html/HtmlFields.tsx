import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  BarChart3,
  Droplet,
  ExternalLink,
  EyeOff,
  Image,
  ImageOff,
  ImageUp,
  Link2,
  Paintbrush,
  PenLine,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { HtmlOp } from '@flowdsiml/core';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { ChartFields } from './ChartFields';
import { StyleFields } from './StyleFields';
import { HtmlSecurity } from './HtmlSecurity';
import { ExternalLinks } from './ExternalLinks';
import {
  asOps,
  frameSend,
  htmlSteps,
  opOn,
  removeOp,
  setHtmlEdit,
  shortTrail,
  upsertOp,
  useHtmlEdit,
} from './htmlModel';

import { useVarCatalog } from '../../../lib/varCatalog';
import { VarTextField } from '../vars/VarTextField';
import { enPhrase, nomDepuisSelecteur, nomSelection } from './elementName';

const ICON = { size: 16, 'aria-hidden': true } as const;
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname;
  } catch {
    return u;
  }
};
const OP_ICON: Record<HtmlOp['op'], typeof PenLine> = {
  text: PenLine,
  hide: EyeOff,
  blur: Droplet,
  link: Link2,
  image: Image,
  remove: Trash2,
  style: Paintbrush,
  chart: BarChart3,
  mask: ImageOff,
  extlink: ExternalLink,
};

/**
 * A8 (L20-01) : panneau « Élément · {{sélecteur}} » (texte avec variables, portée « Cette étape » /
 * « Toutes les étapes (n) »), « Modifications de l'étape · n » (une ligne par opération, avec son
 * bouton d'annulation nommé ; élément introuvable signalé sans bloquer) et rappel de sécurité.
 */
export function HtmlFields({
  editor,
  step,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const ed = useHtmlEdit(step.id);
  const multi = ed.multi.length > 1;
  const sel = multi ? null : ed.selected;
  const ops = asOps(step.html_ops);
  const textOp = sel ? opOn(step, sel.sel, 'text') : undefined;
  const [text, setText] = useState('');
  const catalog = useVarCatalog(editor.variables);
  const n = htmlSteps(editor).length;
  /** Seul le Sandbox rejoue la page (D16) ; une démo HTML guidée montre la copie fixe (html-guidee-copie-fixe). */
  const sandbox = editor.demo?.kind === 'sandbox';

  useEffect(() => {
    setText(typeof textOp?.value === 'string' ? textOp.value : (sel?.text.trim() ?? ''));
  }, [sel?.sel, textOp?.value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (ed.focusText) document.getElementById('html-text')?.focus();
  }, [ed.focusText]);

  function commit() {
    if (!sel || readOnly) return;
    const original = textOp?.before ?? sel.text.trim();
    if (text === (typeof textOp?.value === 'string' ? textOp.value : original)) return;
    if (text === original && textOp) return removeOp(editor, step, textOp.id);
    upsertOp(
      editor,
      step,
      { sel: sel.sel, op: 'text', value: text, before: original.slice(0, 200) },
      ed.scope,
    );
  }

  const stepNumber = (id?: string) => editor.steps.findIndex((s) => s.id === id) + 1;
  function describe(o: HtmlOp): string {
    switch (o.op) {
      case 'text':
        return t('editor.html.modText', {
          before: o.before ?? '',
          after: typeof o.value === 'string' ? o.value : '',
        });
      case 'hide':
        return o.before ? t('editor.html.modHidden', { before: o.before }) : t('editor.html.modHiddenEmpty');
      case 'blur':
        return t('editor.html.modBlur');
      case 'link':
        return t('editor.html.modLink', { n: stepNumber(typeof o.value === 'string' ? o.value : '') });
      case 'style':
        return t('editor.data.modStyle', { count: o.sels?.length ?? 1 });
      case 'chart':
        return t('editor.data.modChart', {
          title:
            (o.value && typeof o.value === 'object' && 'rows' in o.value && o.value.title) || o.before || '',
        });
      case 'remove':
        return t('editor.html.modRemove');
      case 'image':
        return t('editor.html.modImage');
      case 'mask':
        return t('editor.html.modMask');
      case 'extlink':
        return t('extLinks.mod', { domain: hostOf(typeof o.value === 'string' ? o.value : '') });
      default:
        return '';
    }
  }

  return (
    <>
      {multi && <StyleFields editor={editor} step={step} readOnly={readOnly} />}
      {sel?.chart && <ChartFields editor={editor} step={step} chart={sel.chart} readOnly={readOnly} />}
      {sel && !sel.chart && sel.img && (
        <ImageSection
          editor={editor}
          step={step}
          sel={sel.sel}
          short={sel.short}
          name={nomSelection(sel, t)}
          readOnly={readOnly}
        />
      )}
      {sel && !sel.chart && !sel.img && (
        <div className="sec">
          <div className="sec-title" title={sel.short}>
            {t('editor.html.element', { sel: nomSelection(sel, t) })}
          </div>
          {/* r109 B1 (Z2-04) : même contrôle que la bulle, « + Variable » et pastilles ; enregistré à la sortie du
              champ ou avec Entrée. Recette du lot B : même présentation que la bulle (libellé au-dessus, champ en
              pleine largeur, « + Variable » en haut à droite), jamais un champ écrasé dans la colonne du libellé */}
          <div
            className="st-bubble__fields"
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              e.stopPropagation();
            }}
          >
            <VarTextField
              singleLine
              id="html-text"
              label={t('editor.html.text')}
              maxLength={4000}
              catalog={catalog}
              canManage={!readOnly}
              disabled={readOnly || sel.canvas || sel.img}
              describedBy={sel.canvas ? 'html-text-help' : undefined}
              value={text}
              onChange={setText}
            />
            {sel.canvas && (
              <span className="help" id="html-text-help">
                {t('editor.html.canvasHelp')}
              </span>
            )}
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <span className="label" id="html-apply">
              {t('editor.html.apply')}
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="html-apply">
              {(['step', 'all'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={ed.scope === s}
                  disabled={readOnly}
                  onClick={() => setHtmlEdit({ scope: s })}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      e.stopPropagation();
                      setHtmlEdit({ scope: ed.scope === 'step' ? 'all' : 'step' });
                    }
                  }}
                  tabIndex={ed.scope === s ? 0 : -1}
                >
                  {s === 'step' ? t('editor.html.applyStep') : t('editor.html.applyAll', { n })}
                </button>
              ))}
            </div>
            <span className="help">{t('editor.html.applyHelp')}</span>
          </div>
          {/* L25-07 : sélection multiple (Maj + clic ou les semblables) */}
          {sel.similar > 1 && !readOnly && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 10 }}
              onClick={() => frameSend.current?.({ t: 'similar' })}
            >
              {t('editor.data.similar', { count: sel.similar })}
            </button>
          )}
          <p className="help">{t('editor.data.shiftHelp')}</p>
        </div>
      )}
      <div className="sec">
        <div className="sec-title">{t('editor.html.mods', { count: ops.length })}</div>
        {!ops.length && <p className="muted">{t('editor.html.noMods')}</p>}
        <ul className="mods">
          {ops.map((o) => {
            const nf = ed.notFound.includes(o.id);
            const Icon = nf ? AlertTriangle : OP_ICON[o.op];
            // r109 B1 : l'élément nommé pour un humain, le sélecteur en info-bulle
            const name =
              o.op === 'style' ? (o.before ?? shortTrail(o.sel)) : nomDepuisSelecteur(o.sel, o.before, t);
            return (
              <li key={o.id} className={`mod${nf ? ' nf' : ''}`}>
                <Icon {...ICON} />
                <span title={shortTrail(o.sel)}>
                  {nf ? (
                    t('editor.html.notFoundNamed', { name: enPhrase(name) })
                  ) : (
                    <>
                      <b className="mod-name">{name}</b> {describe(o)}
                    </>
                  )}
                  {o.group && <span className="badge">{t('editor.html.badgeAll')}</span>}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-icon"
                  disabled={readOnly}
                  aria-label={
                    nf
                      ? t('editor.html.deleteMod', { sel: enPhrase(name) })
                      : t(`editor.html.undo_${o.op}`, { sel: enPhrase(name) })
                  }
                  onClick={() => removeOp(editor, step, o.id)}
                >
                  {nf ? <Trash2 {...ICON} /> : <Undo2 {...ICON} />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {/* Scripts rejoués : Sandbox seulement, une démo HTML guidée lit la copie fixe (html-guidee-copie-fixe) */}
      <HtmlSecurity key={step.id} step={step} replay={sandbox} />
      <ExternalLinks editor={editor} step={step} readOnly={readOnly} />
      <div className="sec">
        <p className="help" style={{ margin: 0 }}>
          {t(sandbox ? 'editor.html.reminder' : 'editor.html.reminderGuided')}
        </p>
      </div>
    </>
  );
}

/**
 * L28-05 : section « Image » d'un élément image de la capture : remplacer (médiathèque), Ajuster ou
 * Remplir à la taille d'origine, revenir à l'image d'origine, masquer (aplat de la couleur de fond).
 */
function ImageSection({
  editor,
  step,
  sel,
  short,
  name,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  sel: string;
  short: string;
  /** r109 B1 : nom pour un humain (« Image « Logo » ») ; le sélecteur reste en info-bulle. */
  name: string;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const image = opOn(step, sel, 'image');
  const mask = opOn(step, sel, 'mask');
  const fit = image?.fit ?? 'contain';
  const setFit = (f: 'contain' | 'cover') => {
    if (!image || typeof image.value !== 'string' || f === fit) return;
    upsertOp(editor, step, { sel, op: 'image', value: image.value, fit: f }, 'step');
  };
  return (
    <div className="sec html-image-sec">
      <div className="sec-title" title={short}>
        {t('editor.html.element', { sel: name })}
      </div>
      <span className="label" id="html-img-t">
        {t('editor.html.imageSec')}
      </span>
      <div className="row wrap" role="group" aria-labelledby="html-img-t">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={readOnly}
          onClick={() => setHtmlEdit({ library: sel })}
        >
          <ImageUp {...ICON} />
          {t('editor.html.replaceImage')}
        </button>
        {(image || mask) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={readOnly}
            onClick={() => removeOp(editor, step, (image ?? mask)!.id)}
          >
            <Undo2 {...ICON} />
            {t('editor.html.restoreImage')}
          </button>
        )}
      </div>
      <div className="field" style={{ marginTop: 10 }}>
        <span className="label" id="html-fit">
          {t('editor.html.fit')}
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="html-fit" aria-describedby="html-fit-h">
          {(['contain', 'cover'] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={fit === f}
              disabled={readOnly || !image}
              tabIndex={fit === f ? 0 : -1}
              onClick={() => setFit(f)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  e.stopPropagation();
                  setFit(fit === 'contain' ? 'cover' : 'contain');
                }
              }}
            >
              {f === 'contain' ? t('editor.html.fitContain') : t('editor.html.fitCover')}
            </button>
          ))}
        </div>
        <span className="help" id="html-fit-h">
          {t('editor.html.fitHelp')}
        </span>
      </div>
      <div className="field" style={{ marginTop: 10 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-pressed={!!mask}
          aria-describedby="html-mask-h"
          disabled={readOnly}
          onClick={() =>
            mask ? removeOp(editor, step, mask.id) : upsertOp(editor, step, { sel, op: 'mask' }, 'step')
          }
        >
          <ImageOff {...ICON} />
          {t('editor.html.maskImage')}
        </button>
        <span className="help" id="html-mask-h">
          {t('editor.html.maskHelp')}
        </span>
      </div>
    </div>
  );
}
