/** Blocs de données d'une page vivante : gardés s'ils ne peuvent pas s'exécuter, retirés sinon. */
import { describe, expect, it } from 'vitest';
import { dataBlock } from './liveData';
import { buildLiveSrcdoc } from './liveFrame';

const json = '{"basePath":"/app"}';

describe('dataBlock', () => {
  it('application/json et ld+json : gardés avec leurs attributs utiles', () => {
    expect(dataBlock(' type="application/json" data-name="loader-params" id="c"', json)).toBe(
      `<script type="application/json" data-name="loader-params" id="c">${json}</script>`,
    );
    expect(dataBlock(' type="application/ld+json"', '[]')).toBe(
      '<script type="application/ld+json">[]</script>',
    );
  });

  it('type exécutable, déguisé ou douteux : retiré', () => {
    for (const a of [
      '',
      ' type=""',
      ' type="module"',
      ' type="importmap"',
      ' type="text/javascript"',
      ' type="Application/JSON"',
      ' type=" application/json"',
      ' type="application/json "',
      ' type="application/json;charset=utf-8"',
      ' type="application/json&#59;"',
      ' type="module" type="application/json"',
      ' type="application/json" type="module"',
      ' data-x="type=&quot;application/json&quot;" type="module"',
      ` data-x=' type="application/json"' type=module`,
      ' type=application/json',
      ' type="application/json" src="https://site.example/a.js"',
      ' type="application/json" SRC="a.js"',
      ' type="application/json" data-x="',
      '/type="application/json"',
    ])
      expect(dataBlock(a, json), a).toBe('');
  });

  it('gestionnaire d’évènement et nonce : jamais recopiés', () => {
    expect(dataBlock(' type="application/json" onload="x()" nonce="n"', '1')).toBe(
      '<script type="application/json">1</script>',
    );
  });

  it('contenu : JSON seulement ; « < » ne ferme pas la balise ; valeurs intactes', () => {
    expect(dataBlock(' type="application/json"', 'alert(1)')).toBe('');
    expect(dataBlock(' type="application/json"', '')).toBe('');
    // Configuration d'un chargeur (cas EspoCRM) : une clé qui ressemble à un téléphone n'y change rien
    const conf =
      '{"aliasMap":{"intl-tel-input":"lib!intl-tel-input"},"nom":"Ren\\u00e9e","u":"\\/a","n":12345678901234567890,"h":"</b>"}';
    const out = dataBlock(' type="application/json"', conf);
    const text = out.slice(out.indexOf('>') + 1, out.lastIndexOf('</script>'));
    expect(text).not.toContain('<');
    expect(text).toContain('12345678901234567890');
    expect(JSON.parse(text)).toEqual(JSON.parse(conf));
  });

  it('page vivante : le bloc reste à sa place, un script sans marque est toujours retiré', async () => {
    const doc = await buildLiveSrcdoc({
      url: 'https://site.example/',
      html: `<html><head></head><body><script type="application/json" id="conf">${json}</script><script>non()</script><script type="module">non()</script></body></html>`,
      scripts: [],
      responses: [],
    });
    expect(doc).toContain(`<script type="application/json" id="conf">${json}</script>`);
    expect(doc).not.toContain('non()');
  });
});
