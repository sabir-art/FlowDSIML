// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { watchScripts } from './pendingScripts';

const perf = (loaded: string[]) => ({
  getEntriesByName: (name: string) => (loaded.includes(name) ? [{} as PerformanceEntry] : []),
});
const add = (src: string) => {
  const s = document.createElement('script');
  s.setAttribute('src', src);
  // jsdom ne charge rien : le script reste « en route » tant que le test ne dit pas le contraire
  document.head.appendChild(s);
  return s;
};

describe('fichiers de code encore en route', () => {
  it('un script dont le chargement n’est pas fini retient la capture, puis plus', () => {
    document.head.innerHTML = '';
    const loaded: string[] = [];
    const t = 0;
    const loading = watchScripts(document, perf(loaded), () => t);
    expect(loading()).toBe(false);
    add('https://site.example/app.js');
    expect(loading()).toBe(true);
    loaded.push('https://site.example/app.js');
    expect(loading()).toBe(false);
  });

  it('arrivée ou échec signalés par le script : il ne retient plus', () => {
    document.head.innerHTML = '';
    const t = 0;
    const loading = watchScripts(document, perf([]), () => t);
    const a = add('https://site.example/a.js');
    const b = add('https://site.example/b.js');
    expect(loading()).toBe(true);
    a.dispatchEvent(new Event('load'));
    expect(loading()).toBe(true);
    b.dispatchEvent(new Event('error'));
    expect(loading()).toBe(false);
  });

  it('un fichier bloqué ou perdu ne retient jamais plus de 5 secondes', () => {
    document.head.innerHTML = '';
    let t = 1000;
    const loading = watchScripts(document, perf([]), () => t);
    add('https://pub.example/bloque.js');
    expect(loading()).toBe(true);
    t += 4900;
    expect(loading()).toBe(true);
    t += 200;
    expect(loading()).toBe(false);
    t += 10;
    expect(loading()).toBe(false);
  });

  it('un script sans adresse ou écrit dans la page ne compte pas', () => {
    document.head.innerHTML = '<script>var a = 1;</script><script src="data:text/javascript,1"></script>';
    expect(watchScripts(document, perf([]), () => 0)()).toBe(false);
  });
});
