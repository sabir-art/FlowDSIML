// AGENT-01, banc d'injection (docs/tech/banc-injection.md) : appels réseau du banc.
//  - Seul https://api.anthropic.com est appelé ; toute autre adresse est refusée avant l'envoi.
//  - `viaHeader` (BENCH_HEADER=x-api-key) : derrière un proxy qui injecte la vraie clé dans `x-api-key`, la valeur
//    factice de ANTHROPIC_API_KEY part dans cet en-tête, et l'en-tête Authorization (SDK 1.x) est retiré pour ne pas
//    envoyer une seconde clé factice.
// Aucun en-tête n'est jamais affiché ni écrit. Testé par benchFetch_test.ts.
export function benchFetch(base: typeof fetch, viaHeader: boolean): typeof fetch {
  return (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.protocol !== 'https:' || url.host !== 'api.anthropic.com')
      return Promise.reject(new Error('HOST'));
    if (!viaHeader) return base(req);
    const headers = new Headers(req.headers);
    const key =
      (headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || headers.get('x-api-key') || '';
    headers.delete('authorization');
    headers.set('x-api-key', key);
    return base(new Request(req, { headers }));
  };
}
