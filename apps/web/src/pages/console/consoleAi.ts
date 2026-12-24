import { invokeAi } from './api';

export type Provider = 'anthropic' | 'openai' | 'elevenlabs';
export interface ProviderState {
  provider: Provider;
  label: string;
  state: 'connected' | 'refused' | 'missing';
  source: 'vault' | 'env' | null;
  addedAt: string | null;
  lastTest: { at: string; ok: boolean; cause: string | null; ms: number | null } | null;
}

export type Fn = 'assistant' | 'write' | 'suggest' | 'translate' | 'voice' | 'captions';
export interface FnState {
  fn: Fn;
  status: 'active' | 'fallback' | 'cut' | 'off';
  chosen: string;
  model: string | null;
  provider: Provider | null;
  explicit: boolean;
  choices: Array<{
    id: string;
    label: string;
    /** r103 : « custom » pour un modèle de fournisseur compatible (nom du fournisseur dans `via`). */
    provider: Provider | 'custom';
    speed: number;
    cost: number;
    available: boolean;
    via?: string;
  }>;
}
export const PROVIDER_LABEL: Record<Provider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  elevenlabs: 'ElevenLabs',
};

/** r103 : fournisseur « compatible OpenAI » ajouté depuis la Console (jamais de clé, seulement ses 4 derniers caractères). */
export interface CustomProvider {
  id: string;
  name: string;
  url: string;
  keyLast4: string | null;
  addedAt: string;
  state: 'connected' | 'refused';
  lastTest: { at: string; ok: boolean; cause: string | null; ms: number | null } | null;
  models: Array<{ id: string; upstream: string }>;
}
/** Réponse de « Tester la connexion » et « Charger la liste » (console_custom_probe). */
export type CustomProbe =
  { ok: true; ms: number; models: string[] } | { ok: false; ms: number; cause: string };

/** Appel d'une action de la Console sur l'Edge Function `ai` ; erreur : code et cause seulement. */
export async function consoleAi<T>(action: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await invokeAi({ action, ...extra });
  if (!error) return { ok: true as const, result: (data as { result: T }).result };
  let body: { error?: string; cause?: string; status?: number; model?: string } = {};
  const ctx = (error as { context?: Response }).context;
  try {
    if (ctx && typeof ctx.json === 'function') body = await ctx.json();
  } catch {
    /* corps illisible : erreur générique */
  }
  return {
    ok: false as const,
    error: body.error ?? 'NETWORK',
    cause: body.cause,
    status: body.status,
    // r103 : modèle saisi refusé par le fournisseur (MODEL_REFUSED)
    model: body.model,
  };
}
