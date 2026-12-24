import { browser } from 'wxt/browser';
import { asFrameMode, type FrameMode } from './frame';
import type { PxRect } from './geometry';
import { asCamLook } from './webcamLook';

/**
 * Revue de sécurité, S7 : le stockage local de l'extension (où vit la session du compte) est fermé aux
 * scripts placés dans les pages (`setAccessLevel('TRUSTED_CONTEXTS')`, posé par le service). La barre de
 * capture, qui tourne dans la page, ne lit et n'écrit donc plus le stockage : elle demande au service, par
 * message, les seules préférences dont elle a besoin.
 *
 * Liste FERMÉE : une clé absente d'ici n'est ni lue ni écrite pour une page. Chaque valeur est remise en
 * forme à la lecture comme à l'écriture ; rien de ce qu'envoie une page n'est rangé tel quel.
 */

// ===== Les préférences ouvertes à la barre, et leur forme =====
export type FrameState = { mode: FrameMode; zone: PxRect | null };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function asZone(v: unknown): PxRect | null {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  if (!o || !num(o.left) || !num(o.top) || !num(o.width) || !num(o.height)) return null;
  if (o.width <= 0 || o.height <= 0) return null;
  return { left: o.left, top: o.top, width: o.width, height: o.height };
}
export function asFrameState(v: unknown): FrameState {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return { mode: asFrameMode(o.mode), zone: asZone(o.zone) };
}

interface Spec {
  /** Forme rendue à la barre, et forme rangée quand elle écrit. */
  shape: (raw: unknown) => unknown;
  /** La barre peut-elle l'écrire ? Sinon lecture seule. */
  write: boolean;
}
const PREFS: Record<string, Spec> = {
  // Cadre des prochaines captures (EXT-02 §5), partagé entre les onglets suivis
  'fd.frameState': { shape: asFrameState, write: true },
  // Type de capture HTML choisi dans le popup : la barre adapte son nom
  'fd.htmlKind': { shape: (v) => (v === 'sandbox' || v === 'guided' ? v : null), write: false },
  // Apparence (Système, Clair, Sombre), choisie dans le popup
  'fd.appearance': { shape: (v) => (v === 'light' || v === 'dark' ? v : 'system'), write: false },
  // Petits états d'une capture (lib/captureFlags.ts)
  'fd.barMin': { shape: (v) => v === true, write: true },
  'fd.sameScreenTold': { shape: (v) => v === true, write: true },
  // Position et taille de la bulle webcam (lib/webcamLook.ts)
  'fd.webcamLook': { shape: asCamLook, write: true },
};
export const PREF_KEYS = Object.keys(PREFS);

// ===== Messages : schéma =====
export type PrefRequest =
  { type: 'fd:pref-get'; key: string } | { type: 'fd:pref-set'; key: string; value: unknown };

/** Message d'une barre : clé de la liste, écriture permise, valeur remise en forme. Sinon `null`. */
export function parsePref(msg: unknown): PrefRequest | null {
  const m = msg && typeof msg === 'object' ? (msg as Record<string, unknown>) : {};
  if (typeof m.key !== 'string' || !Object.hasOwn(PREFS, m.key)) return null;
  const spec = PREFS[m.key];
  if (m.type === 'fd:pref-get') return { type: 'fd:pref-get', key: m.key };
  if (m.type === 'fd:pref-set' && spec.write)
    return { type: 'fd:pref-set', key: m.key, value: spec.shape(m.value) };
  return null;
}

// ===== Côté service =====
/** Répond à une barre. Une demande hors liste ne touche pas le stockage. */
export async function servePref(msg: unknown): Promise<unknown> {
  const req = parsePref(msg);
  if (!req) return null;
  if (req.type === 'fd:pref-get')
    return PREFS[req.key].shape((await browser.storage.local.get(req.key))[req.key]);
  // Un drapeau éteint est retiré, comme avant
  if (req.value === false) await browser.storage.local.remove(req.key);
  else await browser.storage.local.set({ [req.key]: req.value });
  return true;
}

/** Changements du stockage à annoncer aux barres : seulement les clés de la liste, remises en forme. */
export function prefChanges(
  changes: Record<string, { newValue?: unknown }>,
): Array<{ key: string; value: unknown }> {
  return Object.keys(changes)
    .filter((k) => Object.hasOwn(PREFS, k))
    .map((key) => ({ key, value: PREFS[key].shape(changes[key]?.newValue) }));
}

// ===== Côté lecteur : page de l'extension (stockage direct) ou barre dans une page (messages) =====
const inExtensionPage = () => globalThis.location?.protocol === 'chrome-extension:';

export async function readPref<T>(key: string): Promise<T> {
  const spec = PREFS[key];
  if (inExtensionPage()) return spec.shape((await browser.storage.local.get(key))[key]) as T;
  const got = await browser.runtime.sendMessage({ type: 'fd:pref-get', key }).catch(() => undefined);
  return spec.shape(got) as T;
}

export function writePref(key: string, value: unknown): void {
  const shaped = PREFS[key].shape(value);
  const done = inExtensionPage()
    ? shaped === false
      ? browser.storage.local.remove(key)
      : browser.storage.local.set({ [key]: shaped })
    : browser.runtime.sendMessage({ type: 'fd:pref-set', key, value: shaped });
  void Promise.resolve(done).catch(() => undefined);
}

/** Suit une préférence. Rend de quoi arrêter. */
export function watchPref<T>(key: string, onChange: (value: T) => void): () => void {
  const spec = PREFS[key];
  if (inExtensionPage()) {
    const l = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && key in changes) onChange(spec.shape(changes[key]?.newValue) as T);
    };
    browser.storage.onChanged.addListener(l);
    return () => browser.storage.onChanged.removeListener(l);
  }
  const l = (msg: unknown) => {
    const m = msg as { type?: unknown; key?: unknown; value?: unknown } | null;
    if (m?.type === 'fd:pref-changed' && m.key === key) onChange(spec.shape(m.value) as T);
    return undefined;
  };
  browser.runtime.onMessage.addListener(l);
  return () => browser.runtime.onMessage.removeListener(l);
}
