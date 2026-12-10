/**
 * Non-régression du manifeste : sorties du corpus et schéma JSON de chaque schéma, figés dans deux
 * instantanés (src/testing/*.snap.json). Un écart fait échouer le test ; si le changement est voulu
 * (nouveau champ, nouvelle règle), on relit le diff de l'instantané puis on le régénère avec
 * `pnpm --filter @flowdsiml/manifest exec vitest run -u`.
 */
import { expect, it } from 'vitest';
import * as z from 'zod/mini';
import * as schemas from './index';
import { SCHEMA_BASES } from './testing/corpus';
import { corpusResults, formatResults } from './testing/snapshot';

type Parser = Parameters<typeof corpusResults>[0][string];
const named = schemas as unknown as Record<string, Parser>;
/** Une ligne par schéma, pour un diff lisible. */
const jsonLines = (o: Record<string, unknown>) =>
  `{\n${Object.entries(o)
    .map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    .join(',\n')}\n}\n`;

it('sorties du corpus inchangées', async () => {
  await expect(formatResults(corpusResults(named, SCHEMA_BASES))).toMatchFileSnapshot(
    './testing/corpus-sorties.snap.json',
  );
}, 60_000);

it('schéma JSON de chaque schéma inchangé (bornes, formats, valeurs permises, valeurs par défaut)', async () => {
  const out: Record<string, unknown> = {};
  for (const name of Object.keys(SCHEMA_BASES))
    for (const io of ['input', 'output'] as const)
      out[`${name} (${io})`] = z.toJSONSchema(named[name] as never, { unrepresentable: 'any', io });
  await expect(jsonLines(out)).toMatchFileSnapshot('./testing/schemas-json.snap.json');
});
