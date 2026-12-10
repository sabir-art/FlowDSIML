import { agent as core } from '@flowdsiml/core';
import { DEFAULT_FRAME, themeSchema } from '@flowdsiml/manifest';
import { CUSTOM_FONT } from '@flowdsiml/player-core';
import { adjustToContrast, contrastRatio } from '../lib/contrast';
import { FONTS } from '../pages/editor/styles/presets';
import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 A3d : thème de la démo ouverte (spec agent-01-confirmations.md §3.4, décision du 10/12). Fonction pure : les
 * clés données remplacent celles de `settings.theme` (le reste des réglages est gardé), en classe M, réversible.
 *  - 6 couleurs, avec le contrôle de contraste avant d'appliquer : texte sur bulles 4,5:1, texte des boutons sur la couleur
 *    principale 4,5:1, points d'intérêt sur le fond 3:1. Une paire qui échoue : la couleur demandée est remplacée par la
 *    plus proche qui passe (même teinte, assombrie ou éclaircie), et une ligne des détails le dit ;
 *  - police (une des polices de l'onglet Design, ou une police déjà importée dans la médiathèque), arrondis, « Pilule », fond dégradé, cadre du navigateur, logo (image
 *    déjà dans la médiathèque). Le thème de l'espace et les autres démos ne sont jamais touchés.
 * Testé par agentTheme.test.ts.
 */
export const THEME_TOOLS: ReadonlySet<string> = new Set(['set_theme']);

type Patch = Record<string, unknown>;
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-fA-F]{6}$/;
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });

// ===== Champs =====
/** Couleurs : clé du thème → champ de l'aperçu. */
const COLORS: Record<string, PreviewLine['field']> = {
  primary: 'primary',
  hotspot: 'hotspotColor',
  background: 'background',
  surface: 'surface',
  text: 'textColor',
  onPrimary: 'onPrimary',
};
/** Paires contrôlées : [premier plan, arrière-plan, seuil]. */
const PAIRS: Array<[string, string, number]> = [
  ['text', 'surface', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['hotspot', 'background', 3],
];
const FRAME_FIELDS: Record<string, PreviewLine['field']> = {
  style: 'frameStyle',
  addressBar: 'addressBar',
  address: 'address',
  tabs: 'tabs',
  tabTitle: 'tabTitle',
  windowButtons: 'windowButtons',
  phone: 'phone',
};
const FRAME_STYLES = ['light', 'dark', 'minimal', 'none'];
const KEYS = new Set([
  ...Object.keys(COLORS),
  'font',
  'fontMedia',
  'radius',
  'buttonRadius',
  'pillButtons',
  'gradient',
  'frame',
  'logo',
]);
/** Arrondi des boutons « Pilule » (thème). */
const PILL = 999;

const fontName = (theme: { fontFamily: string; fontUrl: string | null }) => {
  if (theme.fontUrl) return 'media';
  const i = FONTS.indexOf(theme.fontFamily);
  return i >= 0 ? (core.THEME_FONTS[i] ?? theme.fontFamily) : theme.fontFamily;
};
/** Nom d'une police de la médiathèque dans la carte : sans l'extension du fichier (recette UX) ; vide → libellé. */
const fontLabel = (name: string) => name.replace(/\.(woff2?|ttf|otf)$/i, '').trim() || 'media';
const intIn = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

export function planTheme(input: Patch, snap: EditSnapshot): EditResult {
  const demo = snap.demo;
  if (!demo) return bad('UNKNOWN_TARGET');
  for (const k of Object.keys(input)) if (!KEYS.has(k)) return bad('BAD_INPUT');
  if (input.pillButtons === true && input.buttonRadius !== undefined) return bad('BAD_INPUT');
  const settings = isObj(demo.settings) ? demo.settings : {};
  const cur = isObj(settings.theme) ? settings.theme : {};
  const shown = themeSchema.parse(cur);
  const next: Patch = { ...cur };
  const preview: PreviewLine[] = [];
  const line = (field: PreviewLine['field'], before: unknown, after: unknown) =>
    preview.push({
      field,
      kind: 'setting',
      before: String(before ?? ''),
      after: String(after ?? ''),
      step: 0,
    });

  // ----- Couleurs, puis contraste -----
  const asked: Record<string, string> = {};
  for (const k of Object.keys(COLORS)) {
    const v = input[k];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !HEX.test(v)) return bad('BAD_INPUT');
    asked[k] = v.toUpperCase();
  }
  const color = (k: string) => asked[k] ?? String(shown[k as keyof typeof shown]).toUpperCase();
  const applied: Record<string, string> = { ...asked };
  const notes: PreviewLine[] = [];
  for (const [fg, bg, target] of PAIRS) {
    if (!(fg in asked) && !(bg in asked)) continue;
    const a = applied[fg] ?? color(fg);
    const b = applied[bg] ?? color(bg);
    const ratio = contrastRatio(a, b);
    if (ratio >= target) continue;
    // La couleur demandée est corrigée (la principale seule : contre le texte des boutons, exemple de la spec) ;
    // les deux couleurs de la paire demandées : le premier plan (texte, texte des boutons, points d'intérêt)
    const fix = fg in asked ? fg : bg;
    const other = fix === fg ? b : a;
    const out = adjustToContrast(applied[fix]!, other, target);
    if (!out) continue;
    applied[fix] = out;
    notes.push({
      field: 'contrast',
      kind: 'setting',
      before: '',
      after: [
        COLORS[fix],
        asked[fix],
        ratio.toFixed(1),
        out,
        contrastRatio(out, other).toFixed(1),
        COLORS[fix === fg ? bg : fg],
      ].join('|'),
      step: 0,
    });
  }
  for (const [k, v] of Object.entries(applied)) {
    const before = String(shown[k as keyof typeof shown]).toUpperCase();
    if (before === v) continue;
    next[k] = v;
    line(COLORS[k]!, before, v);
  }

  // ----- Police : une des polices de l'onglet Design, ou une police déjà importée dans la médiathèque -----
  if (input.font !== undefined && input.fontMedia !== undefined) return bad('BAD_INPUT');
  const fontWas = () => {
    if (!shown.fontUrl) return fontName(shown);
    const f = (snap.fonts ?? []).find((x) => snap.publicUrl?.(x.path) === shown.fontUrl);
    return f ? fontLabel(f.name) : 'media';
  };
  if (input.font !== undefined) {
    const i = core.THEME_FONTS.indexOf(input.font as (typeof core.THEME_FONTS)[number]);
    if (i < 0 || !FONTS[i]) return bad('BAD_INPUT');
    if (shown.fontUrl || fontName(shown) !== input.font) {
      next.fontFamily = FONTS[i];
      next.fontUrl = null;
      line('font', fontWas(), input.font);
    }
  }
  if (input.fontMedia !== undefined) {
    const f = (snap.fonts ?? []).find((x) => x.id === input.fontMedia);
    const url = f && snap.publicUrl?.(f.path);
    if (!f || !url) return bad('UNKNOWN_TARGET');
    if (shown.fontUrl !== url) {
      // Même réglage que l'onglet Design : la police importée sous le nom CUSTOM_FONT
      next.fontUrl = url;
      next.fontFamily = `'${CUSTOM_FONT}', system-ui, sans-serif`;
      line('font', fontWas(), fontLabel(f.name));
    }
  }

  // ----- Arrondis, fond -----
  if (input.radius !== undefined) {
    if (!intIn(input.radius, 32)) return bad('BAD_INPUT');
    if (shown.radius !== input.radius) {
      next.radius = input.radius;
      line('radius', shown.radius, input.radius);
    }
  }
  const buttons = input.pillButtons === true ? PILL : input.buttonRadius;
  if (input.pillButtons !== undefined && typeof input.pillButtons !== 'boolean') return bad('BAD_INPUT');
  if (buttons !== undefined) {
    if (buttons !== PILL && !intIn(buttons, 32)) return bad('BAD_INPUT');
    if (shown.buttonRadius !== buttons) {
      next.buttonRadius = buttons;
      line(
        'buttonRadius',
        shown.buttonRadius >= PILL ? 'pill' : shown.buttonRadius,
        buttons === PILL ? 'pill' : buttons,
      );
    }
  }
  if (input.gradient !== undefined) {
    if (typeof input.gradient !== 'boolean') return bad('BAD_INPUT');
    if (shown.backgroundGradient !== input.gradient) {
      next.backgroundGradient = input.gradient;
      line('gradient', shown.backgroundGradient, input.gradient);
    }
  }

  // ----- Cadre du navigateur (l'adresse est un texte saisi, jamais celle d'une capture) -----
  if (input.frame !== undefined) {
    if (!isObj(input.frame)) return bad('BAD_INPUT');
    const frame = { ...DEFAULT_FRAME, ...(shown.frame ?? {}) } as Record<string, unknown>;
    const out = { ...frame };
    for (const [k, v] of Object.entries(input.frame)) {
      const field = FRAME_FIELDS[k];
      if (!field) return bad('BAD_INPUT');
      const valid =
        k === 'style'
          ? typeof v === 'string' && FRAME_STYLES.includes(v)
          : k === 'address' || k === 'tabTitle'
            ? typeof v === 'string' && v.length <= (k === 'address' ? 120 : 80)
            : typeof v === 'boolean';
      if (!valid) return bad('BAD_INPUT');
      if (frame[k] === v) continue;
      out[k] = v;
      line(field, frame[k], v);
    }
    next.frame = out;
  }

  // ----- Logo : une image déjà dans la médiathèque -----
  if (input.logo !== undefined) {
    const m = (snap.media ?? []).find((x) => x.id === input.logo);
    if (!m) return bad('UNKNOWN_TARGET');
    const url = snap.publicUrl?.(m.path);
    if (!url) return bad('UNKNOWN_TARGET');
    if (shown.logoUrl !== url) {
      next.logoUrl = url;
      const was = (snap.media ?? []).find((x) => snap.publicUrl?.(x.path) === shown.logoUrl);
      line('logo', shown.logoUrl ? (was?.name ?? '…') : '', m.name);
    }
  }

  if (!preview.length) return bad('NO_CHANGE');
  const lines = [...preview, ...notes];
  return {
    ok: true,
    edit: {
      tool: 'set_theme',
      step: 0,
      part: 'theme',
      count: preview.length,
      changes: [
        {
          table: 'demos',
          id: demo.id,
          before: { settings },
          after: { settings: { ...settings, theme: next } },
        },
      ],
      preview: lines,
    },
  };
}
