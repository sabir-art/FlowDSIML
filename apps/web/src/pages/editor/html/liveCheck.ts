import { useEffect, useState } from 'react';
import {
  FRAME_SANDBOX,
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
 * publiée). L'éditeur rejoue la page comme le lecteur, dans un cadre caché à origine opaque (mêmes règles : aucune
 * écriture ne part), et applique la même règle (liveVerdict) pour prévenir l'auteur.
 */

/** Résultat par étape et par enregistrement (true : copie fixe), gardé pour la visite de l'éditeur. */
const results = new Map<string, Promise<boolean>>();

/** Attente maximale de la mesure de la page (elle l'envoie vers 2,5 s). */
const WAIT_MS = 8000;

async function json(url: string): Promise<LivePage> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as LivePage;
}

/** Rejoue la page dans un cadre caché et attend sa mesure ; true si le lecteur montrera la copie fixe. */
async function probe(liveUrl: string, fixedUrl: string, others: readonly string[]): Promise<boolean> {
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
    return await new Promise<boolean>((done) => {
      const timer = window.setTimeout(() => finish(false), WAIT_MS);
      function finish(v: boolean) {
        window.clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        done(v);
      }
      function onMsg(e: MessageEvent) {
        if (e.source !== frame.contentWindow) return;
        const m = parseFromFrame(e.data);
        if (m?.t === 'gone') return finish(true);
        if (m?.t !== 'health') return;
        const v = liveVerdict(m, fixedText);
        if (v !== 'wait') finish(v === 'fixed');
      }
      window.addEventListener('message', onMsg);
      frame.srcdoc = doc;
      document.body.append(frame);
    });
  } finally {
    frame.remove();
  }
}

/** true quand le lecteur montrera la copie fixe de cette étape HTML (page qui demande une connexion). */
export function useLiveFixed(editor: DemoEditor, step: StepRow | undefined): boolean {
  const live =
    step?.kind === 'html' && step.html_live_path ? editor.imageUrls[step.html_live_path] : undefined;
  const fixedUrl = step?.kind === 'html' && step.html_path ? editor.imageUrls[step.html_path] : undefined;
  const [fixedOn, setFixedOn] = useState(false);
  useEffect(() => {
    setFixedOn(false);
    if (!step || !live || !fixedUrl) return;
    let alive = true;
    const key = `${step.id}|${step.html_live_path}`;
    let p = results.get(key);
    if (!p) {
      const others = editor.steps
        .filter((s) => s.kind === 'html' && s.html_live_path && s.id !== step.id)
        .map((s) => editor.imageUrls[s.html_live_path!])
        .filter((u): u is string => !!u);
      p = probe(live, fixedUrl, others);
      results.set(key, p);
      p.catch(() => results.delete(key));
    }
    p.then((v) => alive && setFixedOn(v)).catch(() => undefined);
    return () => {
      alive = false;
    };
    // Les autres pages ne servent qu'aux réponses rejouées : la mesure ne dépend que de l'étape et de ses fichiers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id, step?.html_live_path, live, fixedUrl]);
  return fixedOn;
}
