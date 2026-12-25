// EXT-CARD-01 : carte « Installez l'extension » en bas de la barre latérale (spec docs/ux/specs/ext-card-01-barre-
// laterale.md). Une invitation, pas une alerte : elle n'apparaît que si l'extension peut s'installer ici, qu'elle
// n'est pas détectée, que la personne peut capturer et qu'elle n'a pas fermé la carte.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Puzzle, X } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { EXTENSION_ID, EXTENSION_URL } from '../lib/env';
import { pingExtension } from '../lib/extensionLink';
import { useMediaQuery } from '../lib/useMediaQuery';
import { useWorkspace } from '../workspace/WorkspaceProvider';
import { useToast } from './Toast';

const DISMISS_KEY = 'fd.extCard';

/** §4.1 : Chrome ou Edge sur ordinateur (rien sur Firefox, Safari, téléphone ou tablette). */
export function canInstallHere(nav: Navigator = navigator, coarseOnly = false): boolean {
  const data = (
    nav as Navigator & { userAgentData?: { mobile?: boolean; brands?: Array<{ brand: string }> } }
  ).userAgentData;
  if (data) {
    if (data.mobile) return false;
    return !!data.brands?.some((b) => /Chrom|Edge/.test(b.brand));
  }
  const ua = nav.userAgent;
  if (coarseOnly || /Mobi|Android|iPhone|iPad/.test(ua)) return false;
  return /Chrome\/|Edg\//.test(ua) && !/Firefox|OPR\//.test(ua);
}

function dismissedLocally(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

/**
 * Conditions §4 et §5, hors place disponible : la barre décide de la carte (place) ou de la mise en avant de
 * l'entrée « Extension » (rail). `missing` n'est vrai qu'une fois le test de l'extension terminé (jamais pendant).
 */
export function useExtensionInvite(path: string) {
  const { prefs, savePrefs } = useAuth();
  const { can } = useWorkspace();
  // Écran tactile sans souris (tablette) : pas de carte
  const touch = useMediaQuery('(pointer: coarse)');
  const mouse = useMediaQuery('(any-pointer: fine)');
  const coarse = touch && !mouse;
  const [missing, setMissing] = useState(false);
  const [gone, setGone] = useState(dismissedLocally);
  useEffect(() => {
    if (!EXTENSION_ID) return;
    let live = true;
    const check = () => {
      let done = false;
      // Réponse, ou 1,5 s sans réponse : la carte ne s'affiche jamais pendant la vérification
      const timer = window.setTimeout(() => {
        if (!done && live) setMissing(true);
      }, 1500);
      void pingExtension().then((r) => {
        done = true;
        window.clearTimeout(timer);
        if (live) setMissing(!r);
      });
    };
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const show =
    // Sans lien d'installation, rien à installer : pas d'invitation (arbitrage UX du 25/12, lot B)
    !!EXTENSION_URL &&
    missing &&
    !gone &&
    !prefs.extensionCardDismissedAt &&
    canInstallHere(navigator, coarse) &&
    can('demo.edit') &&
    path !== '/extension';
  const dismiss = () => {
    setGone(true);
    try {
      localStorage.setItem(DISMISS_KEY, 'dismissed');
    } catch {
      /* stockage indisponible : le profil garde le choix */
    }
    savePrefs({ extensionCardDismissedAt: new Date().toISOString() });
  };
  return { show, dismiss };
}

// Ligne affichée ou non : la page Démos masque alors son bouton « Installer l'extension » (une seule invitation)
let shown = false;
const listeners = new Set<() => void>();
export function setExtensionCardShown(v: boolean) {
  if (v === shown) return;
  shown = v;
  listeners.forEach((l) => l());
}
export function useExtensionCardShown(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => shown,
    () => false,
  );
}

/**
 * Variante compacte (révision du 13/12, §0) : une ligne de 48 px à la place de l'entrée « Extension » (même
 * destination). Lien sur toute la ligne, phrase en infobulle, « Masquer » en bouton frère ; après « Masquer »,
 * l'entrée « Extension » revient à sa place et reçoit le focus.
 */
export function ExtensionCard({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <div className="ext-card">
      <Link to="/extension" className="ext-card__link" data-tip={t('extension.card.tip')}>
        <span className="ext-card__tile" aria-hidden="true">
          <Puzzle size={16} />
        </span>
        {t('extension.card.cta')}
      </Link>
      <button
        type="button"
        className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm ext-card__close"
        aria-label={t('extension.card.dismiss')}
        data-tip={t('extension.card.dismiss')}
        onClick={() => {
          onDismiss();
          toast(t('extension.card.dismissed'));
          requestAnimationFrame(() =>
            document.querySelector<HTMLElement>('.fd-nav--utils a[href$="/extension"]')?.focus(),
          );
        }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
