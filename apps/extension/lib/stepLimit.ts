import { strings } from './i18n';
import { supabase } from './supabase';
import { isOne } from './plural';

/**
 * Limite d'étapes par démo de l'offre (docs/ux/specs/extension-echecs.md, D4). L'envoi était refusé par le
 * serveur en plein milieu ; l'écran de vérification la connaît maintenant avant d'envoyer : il dit combien
 * d'étapes retirer, et « Envoyer » attend le bon compte. La capture reste entière dans le navigateur.
 * Limite illisible (réseau, droits) : aucun contrôle ici, le serveur garde le dernier mot.
 */

/** Nombre d'étapes permis par démo dans cet espace ; null si l'offre n'en fixe pas, ou si elle n'a pas pu être lue. */
export async function stepLimit(workspaceId: string): Promise<number | null> {
  try {
    const ws = await supabase.from('workspaces').select('plan_code').eq('id', workspaceId).maybeSingle();
    const code = (ws.data as { plan_code?: unknown } | null)?.plan_code;
    if (typeof code !== 'string') return null;
    const plan = await supabase.from('plans').select('limits').eq('code', code).maybeSingle();
    const max = (plan.data as { limits?: Record<string, unknown> | null } | null)?.limits?.steps_per_demo;
    return typeof max === 'number' && max > 0 ? max : null;
  } catch {
    return null;
  }
}

/** Étapes déjà dans la démo visée par un ajout (0 si elles n'ont pas pu être comptées). */
export async function stepsInDemo(demoId: string): Promise<number> {
  try {
    const got = await supabase
      .from('steps')
      .select('id', { count: 'exact', head: true })
      .eq('demo_id', demoId);
    return got.count ?? 0;
  } catch {
    return 0;
  }
}

/** Étapes à retirer pour tenir dans la limite (0 : l'envoi peut partir). */
export function stepsOver(limit: number | null, existing: number, adding: number): number {
  return limit === null ? 0 : Math.max(0, existing + adding - limit);
}

const steps = (n: number) => `${n} ${isOne(n) ? strings.limitStep_one : strings.limitStep_other}`;

/** Bandeau : la limite, le compte de la capture, et combien retirer. `existing` > 0 : ajout à une démo. */
export function limitText(limit: number, existing: number, adding: number): string {
  const over = stepsOver(limit, existing, adding);
  return (existing > 0 ? strings.limitOverAdd : strings.limitOver)
    .replace('{max}', steps(limit))
    .replace('{n}', String(existing + adding))
    .replace('{over}', steps(over));
}

/** Compteur mis à jour à chaque retrait : « Encore 3 étapes à retirer ». */
export function limitLeft(over: number): string {
  return (isOne(over) ? strings.limitLeft_one : strings.limitLeft_other).replace('{n}', String(over));
}

/** Refus en cours d'envoi (limite inconnue avant, ou démo complétée entre-temps) : ce qui est parti, ce qui reste. */
export function limitReached(sent: number, total: number): string {
  const left = total - sent;
  return strings.limitReached
    .replace('{sent}', steps(sent))
    .replace('{total}', String(total))
    .replace('{are}', isOne(sent) ? strings.limitAre_one : strings.limitAre_other)
    .replace(
      '{rest}',
      isOne(left) ? strings.limitRest_one : strings.limitRest_other.replace('{left}', String(left)),
    );
}
