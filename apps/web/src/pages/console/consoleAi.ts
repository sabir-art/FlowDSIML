import { supabase } from '../../lib/supabase';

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
    provider: Provider;
    speed: number;
    cost: number;
    available: boolean;
  }>;
}
export const PROVIDER_LABEL: Record<Provider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  elevenlabs: 'ElevenLabs',
};

/** Appel d'une action de la Console sur l'Edge Function `ai` ; erreur : code et cause seulement. */
export async function consoleAi<T>(action: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('ai', { body: { action, ...extra } });
  if (!error) return { ok: true as const, result: (data as { result: T }).result };
  let body: { error?: string; cause?: string; status?: number } = {};
  const ctx = (error as { context?: Response }).context;
  try {
    if (ctx && typeof ctx.json === 'function') body = await ctx.json();
  } catch {
    /* corps illisible : erreur générique */
  }
  return { ok: false as const, error: body.error ?? 'NETWORK', cause: body.cause, status: body.status };
}
