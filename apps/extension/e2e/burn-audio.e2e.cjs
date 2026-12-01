/**
 * Diagnostic vidéo 2d : la vidéo gravée (masques incrustés, lib/videoBurn.ts) garde un son audible.
 * Sans geste de la personne, le navigateur crée l'AudioContext de la gravure à l'état « suspended » : la piste
 * audio du fichier gravé sortait muette. Banc : une vidéo de 2 s avec un son de 440 Hz est fabriquée dans la page,
 * gravée avec un masque, puis le son du résultat est décodé et mesuré (RMS).
 * Usage : node e2e/burn-audio.e2e.cjs
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { realpathSync } = require('node:fs');
// esbuild : celui de vite (dépendance de wxt), sans dépendance de plus
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(join(realpathSync(join(__dirname, '../node_modules/wxt')), '../vite'))],
  }),
);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const bundle = buildSync({
    entryPoints: [join(__dirname, '../lib/videoBurn.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'Burn',
    target: 'chrome120',
  }).outputFiles[0].text;
  // Politique du navigateur par défaut pour une page sans geste : l'audio ne démarre pas tout seul
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const p = await b.newPage();
  await p.setContent('<!doctype html><title>banc</title><body></body>');
  await p.addScriptTag({ content: bundle });
  const r = await p.evaluate(async () => {
    // 1. Source : 2 s de vidéo (canvas) et de son (oscillateur 440 Hz)
    const make = async () => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const g = c.getContext('2d');
      let n = 0;
      const t = setInterval(() => {
        g.fillStyle = n++ % 2 ? '#334' : '#445';
        g.fillRect(0, 0, 320, 180);
      }, 50);
      const ac = new OfflineAudioContext(1, 48000 * 2, 48000);
      const osc = ac.createOscillator();
      osc.frequency.value = 440;
      osc.connect(ac.destination);
      osc.start();
      const buf = await ac.startRendering();
      // Lecture du son généré par une balise audio : elle aussi peut être bloquée sans geste. On passe donc
      // par un graphe hors haut-parleurs démarré depuis une source tampon.
      const live = new AudioContext();
      await live.resume().catch(() => {});
      const src = live.createBufferSource();
      src.buffer = buf;
      const dest = live.createMediaStreamDestination();
      src.connect(dest);
      src.start();
      const rec = new MediaRecorder(
        new MediaStream([...c.captureStream(20).getVideoTracks(), ...dest.stream.getAudioTracks()]),
        {
          mimeType: 'video/webm;codecs=vp8,opus',
        },
      );
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise((res) => (rec.onstop = res));
      rec.start(200);
      await new Promise((res) => setTimeout(res, 2000));
      rec.stop();
      await done;
      clearInterval(t);
      void live.close();
      return { blob: new Blob(chunks, { type: 'video/webm' }), liveState: live.state };
    };
    const rms = async (blob) => {
      const ac = new OfflineAudioContext(1, 48000, 48000);
      try {
        const buf = await ac.decodeAudioData(await blob.arrayBuffer());
        const d = buf.getChannelData(0);
        let s = 0;
        for (let i = 0; i < d.length; i++) s += d[i] * d[i];
        return Math.sqrt(s / d.length);
      } catch (e) {
        return -1;
      }
    };
    const src = await make();
    const before = await rms(src.blob);
    // Comme une page sans geste de la personne : tout AudioContext créé ensuite démarre « suspended »
    // (Chromium sans interface ne le reproduit pas de lui-même)
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(...a) {
        super(...a);
        void this.suspend();
      }
    };
    const masks = [
      {
        id: 'm1',
        type: 'manual',
        excerpt: '',
        by: 'manual',
        live: false,
        on: true,
        frames: [{ t: 0, rects: [{ x: 0.1, y: 0.1, w: 0.3, h: 0.3 }] }],
      },
    ];
    const t0 = performance.now();
    const out = await Promise.race([
      window.Burn.burnVideo(src.blob, masks, 2000, () => {}),
      new Promise((_, rej) => setTimeout(() => rej(new Error('TIMEOUT')), 20000)),
    ]);
    const after = await rms(out);
    // Graphe audio qui ne démarre jamais : la gravure se termine quand même (sans son), sans bloquer
    window.AudioContext = class extends Native {
      constructor(...a) {
        super(...a);
        void this.suspend();
        this.resume = () => new Promise(() => {});
      }
    };
    const stuck = await Promise.race([
      window.Burn.burnVideo(src.blob, masks, 2000, () => {}).then((b) => b.size),
      new Promise((res) => setTimeout(() => res(-1), 20000)),
    ]);
    return { before, after, bytes: out.size, ms: Math.round(performance.now() - t0), stuck };
  });
  ok(r.before > 0.05, `source : son audible (RMS ${r.before.toFixed(3)})`);
  ok(r.bytes > 0, `vidéo gravée produite (${r.bytes} octets, ${r.ms} ms)`);
  ok(r.after > 0.05, `vidéo gravée : son audible après incrustation (RMS ${r.after.toFixed(3)})`);
  ok(r.stuck > 0, `graphe audio bloqué : gravure terminée quand même, sans son (${r.stuck} octets)`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
