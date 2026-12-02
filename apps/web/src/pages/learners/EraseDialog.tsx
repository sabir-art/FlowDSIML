import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Button } from '@flowdsiml/ui';
import { supabase } from '../../lib/supabase';
import { check, useAction } from '../../lib/useAction';
import { type LearnerRow } from './progress';
import { useOverlayFocus } from './useOverlayFocus';

// ---------------------------------------------------------------------------
// L13-05 : suppression RGPD
// ---------------------------------------------------------------------------
export function EraseDialog({
  row,
  onCancel,
  onErased,
}: {
  row: LearnerRow;
  onCancel: () => void;
  onErased: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const ref = useOverlayFocus(onCancel);
  const [text, setText] = useState('');
  const { error, run, busy } = useAction();
  const expected = (row.raw.email ?? row.raw.name).trim();
  const ok = text.trim().toLowerCase() === expected.toLowerCase() && expected !== '';
  const display = row.raw.name.trim() || row.raw.email || t('learners.anonymousLink');
  return createPortal(
    <div className="mk l13-layer l13-layer--top">
      <div className="l13-scrim" aria-hidden="true" />
      <div
        className="l13-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="l13-rg-t"
        aria-describedby="l13-rg-d"
        ref={ref as React.RefObject<HTMLDivElement>}
      >
        <header>
          <h2 id="l13-rg-t">{t('learners.erase.title', { name: display })}</h2>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!ok) return;
            void run(async () => {
              check(await supabase.rpc('erase_learner', { p_learner: row.raw.id, p_confirm: text.trim() }));
              await onErased();
            });
          }}
        >
          <div className="body">
            <p id="l13-rg-d">{t('learners.erase.intro')}</p>
            <ul className="l13-danger-list">
              <li>{t('learners.erase.item1', { count: row.paths.length })}</li>
              <li>{t('learners.erase.item2')}</li>
              <li>{t('learners.erase.item3')}</li>
            </ul>
            <p>{t('learners.erase.kept')}</p>
            {error && <Alert kind="error">{error}</Alert>}
            <label className="fd-field">
              <span className="fd-label">
                {t(row.raw.email ? 'learners.erase.typeEmail' : 'learners.erase.typeName')} <b>{expected}</b>{' '}
                {t('learners.erase.toConfirm')}
              </span>
              <input
                className="fd-input"
                type="text"
                autoComplete="off"
                value={text}
                data-autofocus
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          </div>
          <footer>
            <Button onClick={onCancel}>{t('common.cancel')}</Button>
            <Button type="submit" variant="danger" disabled={!ok || busy}>
              {t('learners.erase.confirm')}
            </Button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  );
}
