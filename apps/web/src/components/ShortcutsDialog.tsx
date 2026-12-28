import { Fragment, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';

/** ⌘ sur Mac, Ctrl ailleurs. */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * L12-06 : modale « Raccourcis clavier » (touche ? ou menu « … »). Quatre groupes en deux colonnes ;
 * seuls les raccourcis réellement disponibles sont listés.
 */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const ctrl = isMac ? '⌘' : 'Ctrl';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const k = (...keys: string[]) =>
    keys.map((x, i) => (
      <Fragment key={i}>
        {x === '+' ? <span className="kb-sep">{t('editor.keys.then')}</span> : <kbd>{x}</kbd>}
      </Fragment>
    ));
  const groups: Array<{ title: string; rows: Array<[string, ReturnType<typeof k>]> }> = [
    {
      title: t('editor.keys.general'),
      rows: [
        [t('editor.keys.show'), k('?')],
        // L26-02 : aide intégrée
        [t('help.title'), k('F1')],
        [t('editor.keys.undo'), k(ctrl, 'Z')],
        [t('editor.keys.redo'), k(ctrl, t('editor.keys.shift'), 'Z')],
        [t('editor.keys.find'), k(ctrl, 'F')],
        [t('editor.keys.preview'), k(ctrl, t('editor.keys.enter'))],
        // Retours client 21/11 §1 : panneau Commentaires sous le canevas
        [t('editor.keys.comments'), k(isMac ? '⌥' : 'Alt', 'C')],
      ],
    },
    {
      title: t('editor.keys.steps'),
      rows: [
        [t('editor.keys.prevNext'), k('↑', '↓')],
        [t('editor.keys.moveStep'), k(t('editor.keys.space'), '+', '↑', '↓')],
        // P1-1 : actions d'une étape, quand le focus est sur sa vignette
        [t('editor.keys.moveStepAlt'), k('Alt', '↑', '↓')],
        [t('editor.keys.copyStep'), k(ctrl, 'C')],
        [t('editor.keys.pasteStep'), k(ctrl, 'V')],
        [t('editor.keys.cutStep'), k(ctrl, 'X')],
        [t('editor.keys.duplicateStep'), k(ctrl, 'D')],
        // SEL-M : plusieurs étapes
        [t('editor.keys.pickStep'), k(ctrl, t('editor.keys.enter'))],
        [t('editor.keys.pickMore'), k(t('editor.keys.shift'), '↑', '↓')],
        [t('editor.keys.pickAll'), k(ctrl, 'A')],
        [t('editor.keys.pickNone'), k(t('editor.keys.esc'))],
        [t('editor.keys.hideStep'), k(ctrl, t('editor.keys.shift'), 'H')],
        [t('editor.keys.deleteStep'), k(t('editor.keys.del'))],
      ],
    },
    {
      title: t('editor.keys.canvas'),
      rows: [
        [t('editor.keys.hotspot'), k('H')],
        [t('editor.keys.blur'), k('B')],
        [t('editor.keys.zoom'), k('Z')],
        [t('editor.keys.moveItem'), k('←', '→', '↑', '↓')],
        [t('editor.keys.moveFast'), k(t('editor.keys.shift'), '←', '→')],
        [t('editor.keys.deleteItem'), k(t('editor.keys.del'))],
        [t('editor.keys.deselect'), k(t('editor.keys.esc'))],
        // VIDEO-ZOOM-01 §5 : zoom du canevas
        [t('editor.keys.canvasZoomStep'), k(ctrl, '+ / −')],
        [t('editor.keys.canvasZoomFit'), k(ctrl, '0')],
        [t('editor.keys.canvasZoom100'), k(ctrl, '1')],
        [t('editor.keys.canvasZoomWheel'), k(ctrl, t('editor.keys.wheel'))],
        [t('editor.keys.canvasPan'), k(t('editor.keys.space'), t('editor.keys.drag'))],
      ],
    },
    {
      title: t('editor.keys.text'),
      rows: [
        [t('editor.keys.bold'), k(ctrl, 'B')],
        [t('editor.keys.italic'), k(ctrl, 'I')],
      ],
    },
  ];

  return createPortal(
    <div className="mk">
      <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="modal kb-modal" role="dialog" aria-modal="true" aria-labelledby="kb-t">
          <div className="modal-head">
            <h2 id="kb-t">{t('editor.shortcuts')}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label={t('common.close')}
              onClick={onClose}
              autoFocus
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="modal-body">
            <div className="kb-grid">
              {groups.map((g) => (
                <section key={g.title}>
                  <h3>{g.title}</h3>
                  <dl>
                    {g.rows.map(([label, keys]) => (
                      <Fragment key={label}>
                        <dt>{label}</dt>
                        <dd>{keys}</dd>
                      </Fragment>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            <p className="help kb-help">{t('editor.keys.help')}</p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
