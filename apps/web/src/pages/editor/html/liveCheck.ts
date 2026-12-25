import { htmlMasked } from './htmlModel';
import { useEffect, useState } from 'react';
import {
  FRAME_SANDBOX,
  LIVE_CHILD_DELAY,
  buildLiveHost,
  htmlText,
  liveVerdict,
  mergeChunks,
  mergeFrames,
  mergeResponses,
  parseFromFrame,
  type LivePage,
} from '@flowdsiml/player-core';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';

/**
 * r076 (spec ext-038-retours §r076) : la page vivante de l'étape montre-t-elle l'écran capturé ? Le lecteur montre la
 * copie fixe quand elle ne le montre pas (page qui demande une connexion : la session de l'auteur n'est jamais
 * publiée ; site qui ne fonctionne pas hors de chez lui, spec vivant-repli). L'éditeur rejoue la page comme le lecteur, dans un cadre caché à origine opaque (mêmes règles : aucune
 * écriture ne part), et applique la même règle (liveVerdict) pour prévenir l'auteur.
 */

/** Ce que montrera le lecteur : la copie fixe, ou la page vivante, ses contenus non affichés et ses vidéos à lire. */
export interface LiveCheck {
  fixed: boolean;
  /** Copie fixe imposée : un contenu de la page est masqué (spec vivant-repli §8). */
  masked: boolean;
  /** Copie fixe : la page demande une connexion (partie ailleurs, ou champ de mot de passe). */
  login: boolean;
  /** Copie fixe : le site a redemandé des données absentes de l'enregistrement. */
  data: boolean;
  notes: number;
  videos: number;
}
const FINE: LiveCheck = { fixed: false, masked: false, login: false, data: false, notes: 0, videos: 0 };

/** Résultat par étape et par enregistrement, gardé pour la visite de l'éditeur. */
const results = new Map<string, Promise<LiveCheck>>();

/** Attente maximale de la mesure de la page (elle l'envoie vers 6 s). */
const WAIT_MS = 12000;

async function json(url: string): Promise<LivePage> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as LivePage;
}

/** Rejoue la page dans un cadre caché et attend ses mesures. */
async function probe(liveUrl: string, fixedUrl: string, others: readonly string[]): Promise<LiveCheck> {
  const own = await json(liveUrl);
  const all = (await Promise.allSettled(others.map(json)))
    .filter((x): x is PromiseFulfilledResult<LivePage> => x.status === 'fulfilled')
    .map((x) => x.value);
  const doc = await buildLiveHost({
    ...own,
    responses: mergeResponses(own, all),
    chunks: mergeChunks(own, all),
    frames: mergeFrames<LivePage, LivePage>(own, all),
  });
  const fixed = fetch(fixedUrl).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', FRAME_SANDBOX);
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.title = '';
  frame.style.cssText =
    'position:fixed;left:-10000px;top:0;width:1280px;height:800px;border:0;visibility:hidden';
  const fixedText = htmlText(await fixed);
  try {
    // Recette UX r076 : mesures toutes les 300 ms, la page vivante passe dès qu'elle a rendu l'écran
    return await new Promise<LiveCheck>((done) => {
      let rendered = false;
      let data = false;
      let first = 0;
      const timer = window.setTimeout(() => finish(FINE), WAIT_MS);
      function finish(v: LiveCheck) {
        window.clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        done(v);
      }
      function onMsg(e: MessageEvent) {
        if (e.source !== frame.contentWindow) return;
        const m = parseFromFrame(e.data);
        if (m?.t === 'gone') return finish({ ...FINE, fixed: true, login: true });
        if (m?.t === 'live') data = m.unreplayed > 0;
        if (m?.t !== 'health') return;
        first ||= performance.now();
        const v = liveVerdict(m, fixedText);
        if (v === 'fixed') finish({ ...FINE, fixed: true, login: m.away || m.login === true, data });
        // Page vivante : on laisse le temps à un cadre d'arriver après le premier rendu
        // Écran rendu puis perdu (morceau absent) : il ne compte plus
        else rendered = v === 'live';
        if (rendered && (m.last || performance.now() - first >= LIVE_CHILD_DELAY))
          finish({ ...FINE, notes: m.notes ?? 0, videos: m.videos ?? 0 });
      }
      window.addEventListener('message', onMsg);
      frame.srcdoc = doc;
      document.body.append(frame);
    });
  } finally {
    frame.remove();
  }
}

/** Ce que montrera le lecteur pour cette étape HTML (voir LiveCheck). */
export function useLiveCheck(editor: DemoEditor, step: StepRow | undefined): LiveCheck {
  // Un contenu masqué : la page reste en copie fixe, il n'y a rien à mesurer
  const live =
    step?.kind === 'html' && step.html_live_path && !htmlMasked(step)
      ? editor.imageUrls[step.html_live_path]
      : undefined;
  const fixedUrl = step?.kind === 'html' && step.html_path ? editor.imageUrls[step.html_path] : undefined;
  const [check, setCheck] = useState(FINE);
  useEffect(() => {
    setCheck(FINE);
    if (!step || !live || !fixedUrl) return;
    let alive = true;
    const key = `${step.id}|${step.html_live_path}`;
    let p = results.get(key);
    if (!p) {
      const others = editor.steps
        .filter((s) => s.kind === 'html' && s.html_live_path && s.id !== step.id && !htmlMasked(s))
        .map((s) => editor.imageUrls[s.html_live_path!])
        .filter((u): u is string => !!u);
      p = probe(live, fixedUrl, others);
      results.set(key, p);
      p.catch(() => results.delete(key));
    }
    p.then((v) => alive && setCheck(v)).catch(() => undefined);
    return () => {
      alive = false;
    };
    // Les autres pages ne servent qu'aux réponses rejouées : la mesure ne dépend que de l'étape et de ses fichiers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id, step?.html_live_path, live, fixedUrl]);
  // Passe avant toute autre raison
  return step?.kind === 'html' && htmlMasked(step) ? { ...FINE, fixed: true, masked: true } : check;
}
