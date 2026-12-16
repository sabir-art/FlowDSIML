import { useTranslation } from 'react-i18next';
import { PanelEmpty } from '@flowdsiml/ui';
import { Plus, Target } from 'lucide-react';
import { ListRow, SectionTitle } from '../../../components/inspector/Inspector';
import type { DemoEditor } from '../useDemoEditor';
import type { Selection, StepRow } from '../types';
import { HotspotPanel } from './HotspotPanel';
import { GuideBubblePanel } from './GuideBubblePanel';

/**
 * L48-E §2 : outil « Points d'intérêt ». Un point choisi (clic sur le canevas ou dans la liste) :
 * ses réglages (HotspotPanel). Sinon, la liste des points de l'étape et « Ajouter un point », qui
 * met le canevas en mode « placer un point ».
 */
/** Dernier point d'intérêt ouvert depuis la liste ou le canevas (surligné au retour à la liste). */
let lastOpened: string | null = null;

export function HotspotsTool({
  editor,
  step,
  selection,
  setSelection,
  readOnly,
  onAdd,
}: {
  editor: DemoEditor;
  step: StepRow;
  selection: Selection;
  setSelection: (s: Selection) => void;
  readOnly: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const hotspot =
    selection.kind === 'hotspot' ? editor.hotspots.find((h) => h.id === selection.id) : undefined;
  if (selection.kind === 'hotspot') lastOpened = selection.id;
  // A8 : sur une page de Sandbox, les points sont les bulles du guide (posées sur un élément de la page)
  const html = step.kind === 'html';
  if (hotspot)
    return html ? (
      <GuideBubblePanel editor={editor} hotspot={hotspot} readOnly={readOnly} setSelection={setSelection} />
    ) : (
      <HotspotPanel editor={editor} hotspot={hotspot} readOnly={readOnly} setSelection={setSelection} />
    );
  const hotspots = editor.hotspots
    .filter((h) => h.step_id === step.id)
    .sort((a, b) => a.position - b.position);
  if (html)
    return (
      <div className="sp-panel">
        <div className="sec sec--list">
          <div className="sec-title">
            {editor.demo?.kind === 'sandbox' ? t('editor.sandbox.guideListTitle') : t('editor.html.bubbles')}
          </div>
          {hotspots.length > 0 && (
            <div className="sec-list">
              {hotspots.map((h, i) => (
                <button
                  key={h.id}
                  type="button"
                  className="field-row sp-item"
                  onClick={() => {
                    lastOpened = h.id;
                    setSelection({ kind: 'hotspot', id: h.id });
                  }}
                >
                  <Target aria-hidden="true" />
                  <span className="grow">
                    {i + 1}. {h.title || t('editor.sandbox.guideNoTitle')}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!readOnly && editor.demo?.kind === 'sandbox' && (
            <p className="help">{t('editor.sandbox.guideListHelp')}</p>
          )}
        </div>
      </div>
    );
  // P1-4 : aucun point sur l'étape, l'état vide du panneau ; « Ajouter un point » le pose au centre
  if (hotspots.length === 0)
    return (
      <div className="sp-panel">
        <PanelEmpty
          icon={<Target />}
          title={t('editor.panelEmpty.pointsTitle')}
          body={readOnly ? undefined : t('editor.panelEmpty.pointsBody')}
          actions={
            readOnly ? undefined : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  void editor.addHotspot(step.id, 0.5, 0.5, '').then((h) => {
                    if (h) setSelection({ kind: 'hotspot', id: h.id });
                  })
                }
              >
                <Plus aria-hidden="true" />
                {t('editor.panelEmpty.pointsAdd')}
              </button>
            )
          }
        />
      </div>
    );
  return (
    <div className="sp-panel">
      {/* INSPECTOR-01 v1.1 : lignes de 36 px avec la pastille du canevas ; « Ajouter » à contour, 12 px dessous */}
      <div className="sec sec--list">
        <SectionTitle scope={hotspots.length}>{t('editor.hs.onStep')}</SectionTitle>
        <div className="insp-list">
          {hotspots.map((h, i) => (
            <ListRow
              key={h.id}
              num={i + 1}
              // Planche v1.1 : le dernier point ouvert reste surligné au retour à la liste (‹)
              selected={h.id === lastOpened}
              meta={h.style === 'spotlight' ? t('editor.hs.typeZone') : t('editor.hs.typeHotspot')}
              onClick={() => setSelection({ kind: 'hotspot', id: h.id })}
            >
              {h.title || t('editor.untitled')}
            </ListRow>
          ))}
        </div>
        {!readOnly && (
          <button type="button" className="btn btn-sm line btn-block insp-act" onClick={onAdd}>
            <Plus aria-hidden="true" />
            {t('editor.addHotspot')}
          </button>
        )}
      </div>
    </div>
  );
}
