import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { usePlan } from '../../lib/plan';

/** Noms des plans (noms propres, comme dans public.plans) et plan suivant proposé à la limite. */
const NAMES: Record<string, { name: string; next: string }> = {
  free: { name: 'Free', next: 'Pro' },
  pro: { name: 'Pro', next: 'Business' },
};

/** Limite d'étapes par démo de l'espace, et droit d'aller voir les plans. */
export function useLivePlan() {
  const { current, can } = useWorkspace();
  const { stepsPerDemo } = usePlan();
  const p = NAMES[current?.plan_code ?? 'free'] ?? NAMES.free!;
  return { ...p, limit: stepsPerDemo, admin: can('workspace.settings') };
}
