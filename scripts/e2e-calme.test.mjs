// Les pauses des tests e2e (`_calme.cjs`) entre deux écritures à la file : pendant un instant, aucune demande n'est en cours,
// mais la suivante part aussitôt. Une pause qui finit là doit attendre la suite (html-editor, e2e lent du 29/12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(new URL('../apps/web/e2e/_calme.cjs', import.meta.url));
const { installe, sleep } = require('./_calme.cjs');
const HOTE = 'https://serveur.example';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

class Locator {
  waitFor() {
    return Promise.resolve();
  }
}
/** Page réduite à ce que `_calme.cjs` utilise. */
function fausse() {
  const page = Object.assign(new EventEmitter(), {
    locator: () => new Locator(),
    mainFrame: () => null,
    waitForTimeout: pause,
    waitForFunction: async () => undefined,
    waitForSelector: async () => undefined,
  });
  installe(page, HOTE);
  return page;
}
const demande = () => ({
  url: () => `${HOTE}/x`,
  isNavigationRequest: () => false,
  resourceType: () => 'fetch',
  frame: () => null,
});

/** Première écriture finie, la suivante part 20 ms plus tard et dure 100 ms. */
function deuxEcritures(page) {
  const etat = { fini: false };
  const [une, deux] = [demande(), demande()];
  page.emit('request', une);
  page.emit('requestfinished', une);
  setTimeout(() => page.emit('request', deux), 20);
  setTimeout(() => {
    etat.fini = true;
    page.emit('requestfinished', deux);
  }, 120);
  return etat;
}

test('waitForTimeout qui finit entre deux écritures attend la seconde', async () => {
  const page = fausse();
  const etat = deuxEcritures(page);
  await page.waitForTimeout(0);
  assert.equal(etat.fini, true);
  page.emit('close');
});

test('sleep qui finit entre deux écritures attend la seconde', async () => {
  const page = fausse();
  const etat = deuxEcritures(page);
  await sleep(0);
  assert.equal(etat.fini, true);
  page.emit('close');
});

test('sans demande récente, la pause garde sa durée', async () => {
  const page = fausse();
  let attentes = 0;
  page.calme = async () => void attentes++;
  await page.waitForTimeout(10);
  assert.equal(attentes, 0);
  page.emit('close');
});
