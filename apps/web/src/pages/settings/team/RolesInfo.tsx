import { CircleHelp, Check } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ROLES, can as roleCan, type Action, type Role } from '@flowdsiml/core';
import { computePosition, getPortal } from '@flowdsiml/ui';

/** Rôles du plus élevé au plus faible, comme le tableau des permissions de la maquette. */
const ROLE_ORDER = [...ROLES].reverse() as Role[];
const PERMISSIONS: Array<{ key: string; action: Action }> = [
  { key: 'view', action: 'analytics.view' },
  { key: 'edit', action: 'demo.publish' },
  { key: 'leads', action: 'leads.view' },
  { key: 'manage', action: 'members.manage' },
  { key: 'owner', action: 'workspace.delete' },
];

/**
 * §11.8 : « Ce que chaque rôle peut faire » dans un popover d'information de 360 px (bouton
 * CircleQuestionMark de 20 px à côté de « Rôle »). Fermé par Échap ou un clic à l'extérieur.
 */
export function RolesInfo() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const r = computePosition(
      btn.current.getBoundingClientRect(),
      { width: 360, height: pop.current.offsetHeight },
      'bottom-start',
      window.innerWidth,
      window.innerHeight,
    );
    setPos({ top: r.top, left: r.left });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (focus: boolean) => {
      setOpen(false);
      setPos(null);
      if (focus) btn.current?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close(true);
    };
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!pop.current?.contains(n) && !btn.current?.contains(n)) close(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="stg-info-btn"
        aria-label={t('members.permsTitle')}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <CircleHelp size={16} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="dialog"
            aria-label={t('members.permsTitle')}
            className="fd-pop stg-info-pop"
            style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
            data-ready={pos ? '' : undefined}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('members.permission')}</th>
                  {ROLE_ORDER.map((r) => (
                    <th key={r} scope="col">
                      {t(`roles.${r}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERMISSIONS.map((p) => (
                  <tr key={p.key}>
                    <th scope="row">{t(`members.perm.${p.key}`)}</th>
                    {ROLE_ORDER.map((r) =>
                      roleCan(r, p.action) ? (
                        <td key={r}>
                          <Check size={16} role="img" aria-label={t('common.yes')} />
                        </td>
                      ) : (
                        <td key={r} className="stg-muted">
                          <span className="sr-only">{t('common.no')}</span>
                          <span aria-hidden="true">—</span>
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
          getPortal(btn.current),
        )}
    </>
  );
}
