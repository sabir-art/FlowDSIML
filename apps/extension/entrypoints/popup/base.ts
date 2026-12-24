import { browser } from 'wxt/browser';
import { APP_NAME } from '@flowdsiml/core';
import { APP_URL } from '@/lib/config';
import type { PopupRequest } from '@/lib/messages';
import { lang, strings } from '@/lib/i18n';
import { enhancePassword } from '@flowdsiml/ui/password';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudOff,
  CircleCheck,
  CircleQuestionMark,
  Crop,
  Ellipsis,
  ExternalLink,
  EyeOff,
  Folder,
  Globe,
  Info,
  Layers,
  ListPlus,
  LoaderCircle,
  LogIn,
  LogOut,
  Mic,
  Monitor,
  Pause,
  Play,
  RotateCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TriangleAlert,
  Webcam,
  createIcons,
} from 'lucide';

/**
 * Socle du popup : accès aux éléments, icônes, textes de la page, message au service. Les autres fichiers du
 * popup s'appuient dessus ; il ne dépend d'aucun d'eux.
 */

// ===== Icônes de la page (balises data-lucide du HTML) =====
export const ICONS = {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudOff,
  CircleCheck,
  CircleQuestionMark,
  Crop,
  Ellipsis,
  ExternalLink,
  EyeOff,
  Folder,
  Globe,
  Info,
  Layers,
  ListPlus,
  LoaderCircle,
  LogIn,
  LogOut,
  Mic,
  Monitor,
  Pause,
  Play,
  RotateCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TriangleAlert,
  Webcam,
};

// ===== Accès aux éléments, adresse de l'app, message au service =====
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const show = (id: string, visible: boolean) => ($(id).hidden = !visible);
export const app = APP_URL.replace(/\/$/, '');

export function send<T>(req: PopupRequest): Promise<T> {
  return browser.runtime.sendMessage(req) as Promise<T>;
}

// ===== Mise en place : langue, textes, icônes, champ du mot de passe =====
/**
 * Popup de l'extension, variante B (EXT-02 §1.2) : titre, type de capture en liste décrite, espace,
 * options repliables résumées en une ligne, « Démarrer » dans le pied. Contrôles maison (COMP-01).
 */
export function initBase() {
  document.documentElement.lang = lang;
  document.title = APP_NAME;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]'))
    el.textContent = strings[el.dataset.i18n as keyof typeof strings];
  createIcons({ icons: ICONS, attrs: { width: 16, height: 16, 'stroke-width': 2, 'aria-hidden': 'true' } });
  for (const svg of document.querySelectorAll<SVGElement>('.pph .ib svg')) {
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
  }
  // Connexion : champ de mot de passe commun (composants.md §20), œil après frappe
  $<HTMLInputElement>('password').classList.remove('inp');
  enhancePassword($<HTMLInputElement>('password'), { lang });
}
