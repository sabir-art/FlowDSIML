// Accueil du panneau Assistant (audit de conformité du 12/12, planche agent-01-hd, état « accueil ») : commun à
// l'assistant classique et à l'agent. Orbe, salutation au prénom, question ; suggestions contre le composeur.
import type { OrbState } from '@flowdsiml/orb';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthProvider';
import { Orb } from '../components/Orb';

/** Prénom affiché dans « Bonjour Camille » : premier mot du nom du profil, rien sans nom. */
export function firstNameOf(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

/** Bloc vide centré dans l'espace libre du panneau (écarts 1, 3 et 4). */
export function AssistantWelcome({ orb }: { orb: OrbState }) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const name = firstNameOf(profile?.full_name);
  return (
    <div className="ai-as-empty">
      <Orb state={orb} size={96} className="ai-as-orb" />
      {name && <p className="ai-as-hello">{t('ai.assistant.hello', { name })}</p>}
      <p className="ai-as-empty-t">{t('ai.assistant.emptyTitle')}</p>
    </div>
  );
}

/** Suggestions en lignes pleine largeur, juste au-dessus du composeur (écart 2). */
export function AssistantStarters({
  items,
  disabled,
  onPick,
}: {
  items: string[];
  disabled?: boolean;
  onPick: (s: string) => void;
}) {
  return (
    <div className="ai-as-starters">
      {items.map((s) => (
        <button
          key={s}
          type="button"
          className="ai-as-starter"
          aria-disabled={disabled || undefined}
          onClick={() => !disabled && onPick(s)}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
