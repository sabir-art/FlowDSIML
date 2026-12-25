// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pageEmpty, watchScripts } from './pendingScripts';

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

describe('page encore vide', () => {
  it('gabarit brut sans texte : vide ; du texte lisible : plus vide', () => {
    document.body.innerHTML = '<main id="vue"><gabarit-brut data-etat="attente"></gabarit-brut></main>';
    expect(pageEmpty(document)).toBe(true);
    document.body.innerHTML = '<main><h1>Bilan</h1><p>Bilan : 12 lignes de compte</p></main>';
    expect(pageEmpty(document)).toBe(false);
  });
  it('le texte d’un script, d’un style ou de l’interface de l’extension ne compte pas', () => {
    document.body.innerHTML =
      '<script>var texte = "une longue phrase dans un script";</script><style>.a{color:red}</style>' +
      '<div data-fd-ui><p>Capture de la page… Attendez la fin avant de cliquer</p></div><div id="app"></div>';
    expect(pageEmpty(document)).toBe(true);
  });
});
