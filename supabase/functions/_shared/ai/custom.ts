// r103 (retours du 19/12) : actions de la Console sur les fournisseurs « compatibles OpenAI ».
// Réservées aux admins de la Console (lecture comprise). La clé collée part une seule fois, sert à lire la liste
// des modèles (test), et n'est enregistrée qu'en cas de succès ; aucune réponse ne contient de clé, seulement ses
// 4 derniers caractères. Aucun modèle n'est activé à l'ajout : il devient choisissable, sans plus.
import { checkUrl, SafeFetchError } from '../safeFetch.ts';
import type { ConsoleReply } from './console.ts';
import { MAX_MANUAL, upstreamOk, type Probe } from './providers/openaiCompat.ts';

export const CUSTOM_ACTIONS = ['console_custom_list', 'console_custom_probe', 'console_custom_save'];

export interface CustomRow {
  id: string;
  name: string;
  base_url: string;
  key_last4: string | null;
  added_at: string;
  last_test_at: string | null;
  last_test_ok: boolean | null;
  last_test_error: string | null;
  last_test_ms: number | null;
  models: Array<{ id: string; upstream: string }>;
}

export interface CustomDeps {
  /** Compte de la Console (null : pas un compte de la plateforme). */
  role: () => Promise<{ uid: string; admin: boolean } | null>;
  list: () => Promise<CustomRow[]>;
  /** Clé enregistrée d'un fournisseur (coffre) ; null sans clé. */
  keyOf: (id: string) => Promise<string | null>;
  probe: (url: string, key: string) => Promise<Probe>;
  /** Demande minimale à un modèle saisi à la main (fournisseur sans liste /models). */
  ping: (
    url: string,
    key: string,
    model: string,
  ) => Promise<{ ok: true; ms: number } | { ok: false; ms: number; cause: string }>;
  tested: (id: string, r: Probe, uid: string) => Promise<void>;
  save: (p: {
    id: string | null;
    name: string;
    url: string;
    key: string | null;
    models: string[];
    uid: string;
    ms: number;
  }) => Promise<{ id: string; models: Array<{ id: string; upstream: string }> }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Forme d'une clé collée (comme les autres fournisseurs) : 10 à 500 caractères, sans espace. */
const keyOk = (k: unknown): k is string =>
  typeof k === 'string' && k.length >= 10 && k.length <= 500 && !/\s/.test(k);

/** Adresse de l'API : https, sans identifiants, hôte public par sa forme ; normalisée sans « / » final. */
export function baseUrlOf(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  try {
    const u = checkUrl(raw.trim());
    if (u.search || u.hash) return null;
    return (u.origin + u.pathname).replace(/\/+$/, '');
  } catch (e) {
    if (e instanceof SafeFetchError) return null;
    throw e;
  }
}

/** État affiché d'un fournisseur, sans clé. */
const viewOf = (r: CustomRow) => ({
  id: r.id,
  name: r.name,
  url: r.base_url,
  keyLast4: r.key_last4,
  addedAt: r.added_at,
  state: r.last_test_at && !r.last_test_ok ? 'refused' : 'connected',
  lastTest: r.last_test_at
    ? { at: r.last_test_at, ok: !!r.last_test_ok, cause: r.last_test_error, ms: r.last_test_ms }
    : null,
  models: r.models,
});

const fail = (status: number, error: string, extra: Record<string, unknown> = {}): ConsoleReply => ({
  status,
  body: { error, ...extra },
});

export async function customAction(body: Record<string, unknown>, d: CustomDeps): Promise<ConsoleReply> {
  const who = await d.role();
  if (!who) return fail(404, 'NOT_FOUND');
  if (!who.admin) return fail(403, 'READ_ONLY');
  const action = body.action;
  if (action === 'console_custom_list')
    return { status: 200, body: { result: (await d.list()).map(viewOf) } };

  // Fournisseur existant (id) : sa clé enregistrée sert si aucune nouvelle n'est collée
  const id = body.id == null ? null : String(body.id);
  if (id !== null && !UUID.test(id)) return fail(400, 'BAD_REQUEST');
  const known = id ? (await d.list()).find((r) => r.id === id) : null;
  if (id && !known) return fail(404, 'NOT_FOUND');
  const url = body.url === undefined && known ? known.base_url : baseUrlOf(body.url);
  if (!url) return fail(400, 'BAD_URL');
  const pasted = body.key == null || body.key === '' ? null : body.key;
  if (pasted !== null && !keyOk(pasted)) return fail(400, 'BAD_KEY');
  if (!id && pasted === null) return fail(400, 'BAD_KEY');
  // La clé enregistrée ne part jamais vers une autre adresse que celle où elle a été testée
  if (known && pasted === null && url !== known.base_url) return fail(400, 'KEY_REQUIRED');
  const key = pasted ?? (id ? await d.keyOf(id) : null);
  if (!key) return fail(400, 'BAD_KEY');

  if (action === 'console_custom_probe') {
    let r = await d.probe(url, key);
    // Fournisseur enregistré sans liste /models : son premier modèle sert de test de la clé
    if (!r.ok && r.cause === 'NO_LIST' && known?.models.length) {
      const p = await d.ping(url, key, known.models[0]!.upstream);
      r = p.ok ? { ok: true, ms: p.ms, models: [] } : { ...p, status: 0 };
    }
    // Test d'un fournisseur enregistré, avec sa propre clé : l'état affiché suit
    if (id && pasted === null) await d.tested(id, r, who.uid);
    return {
      status: 200,
      body: {
        result: r.ok ? { ok: true, ms: r.ms, models: r.models } : { ok: false, ms: r.ms, cause: r.cause },
      },
    };
  }
  if (action !== 'console_custom_save') return fail(400, 'BAD_REQUEST');

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 40) return fail(400, 'BAD_NAME');
  const models = Array.isArray(body.models) ? [...new Set(body.models)] : [];
  if (!models.length || models.length > 50 || !models.every(upstreamOk)) return fail(400, 'BAD_MODELS');
  // Toujours testé juste avant l'enregistrement ; les modèles retenus doivent figurer dans la liste lue
  const r = await d.probe(url, key);
  let ms = r.ms;
  if (!r.ok && r.cause === 'NO_LIST') {
    // Recette UX (20/12) : sans liste /models, chaque modèle saisi est vérifié par une demande minimale
    if (models.length > MAX_MANUAL) return fail(400, 'BAD_MODELS');
    for (const m of models as string[]) {
      const p = await d.ping(url, key, m);
      if (!p.ok) return fail(422, 'MODEL_REFUSED', { model: m, cause: p.cause });
      ms = p.ms;
    }
  } else if (!r.ok) {
    if (id && pasted === null) await d.tested(id, r, who.uid);
    return fail(422, 'TEST_FAILED', { cause: r.cause });
  } else if (!models.every((m) => r.models.includes(m))) return fail(400, 'BAD_MODELS');
  try {
    const saved = await d.save({ id, name, url, key: pasted, models, uid: who.uid, ms });
    return { status: 200, body: { result: saved } };
  } catch (e) {
    const code = e instanceof Error ? e.message : '';
    if (code === 'NO_VAULT') return fail(503, 'NO_VAULT');
    if (code === 'NOT_FOUND') return fail(404, 'NOT_FOUND');
    return fail(500, 'SERVER');
  }
}
