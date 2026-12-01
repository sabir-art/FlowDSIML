import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXCEPTIONS, latestFunctions, migrations, offenders } from './check-live-steps.mjs';

test('migrations réelles : aucune lecture de public.steps hors live_steps() ou exception', () => {
  assert.deepEqual(offenders(latestFunctions(migrations())), []);
});

test('chaque exception a une raison et désigne une fonction existante', () => {
  const latest = latestFunctions(migrations());
  for (const [name, why] of Object.entries(EXCEPTIONS)) {
    assert.ok(why.length > 5, name);
    assert.ok(latest[name], `${name} : fonction inconnue`);
  }
});

test('une nouvelle version de publish_demo sans le filtre est refusée ; la dernière définition fait foi', () => {
  const ok =
    'create or replace function public.publish_demo(p uuid) returns void as $$ select 1 from public.live_steps() $$;';
  const ko =
    'create or replace function public.publish_demo(p uuid) returns void as $fn$ select 1 from public.steps s $fn$;';
  assert.deepEqual(
    offenders(
      latestFunctions([
        ['a.sql', ko],
        ['b.sql', ok],
      ]),
    ),
    [],
  );
  assert.deepEqual(
    offenders(
      latestFunctions([
        ['a.sql', ok],
        ['b.sql', ko],
      ]),
    ),
    ['public.publish_demo (b.sql)'],
  );
  // Écritures permises : insert / update ne sont pas des lectures
  const w =
    'create or replace function public.f() returns void as $$ insert into public.steps (id) values (null); update public.steps set x = 1 $$;';
  assert.deepEqual(offenders(latestFunctions([['c.sql', w]])), []);
});
