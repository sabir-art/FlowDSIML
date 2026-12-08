// Assistant agent : faux fournisseur, pour le développement local et la recette sans clé (décision du chef, 08/12 :
// « uniquement le faux fournisseur » tant que le propriétaire n'a pas posé de clé). Activé seulement par la variable
// AGENT_FAKE_PROVIDER=1 de la fonction ; jamais d'appel réseau. Réponses déterministes, découpées en morceaux.
import type { AgentProvider, Block, ProviderEvent } from '../agent.ts';

const words = (s: string) => s.match(/\S+\s*/g) ?? [];

export const fakeAgentProvider: AgentProvider = async function* (req, signal) {
  const last = req.messages[req.messages.length - 1]!;
  const ask = last.content.find((b) => b.type === 'text')?.text;
  const afterHelp = last.content.some((b) => b.type === 'tool_result');
  const help = req.tools.some((t) => t.name === 'search_help');
  let content: Block[];
  // Première demande d'aide : chercher dans l'aide, puis répondre au tour suivant
  if (typeof ask === 'string' && /\?/.test(ask) && help && !afterHelp) {
    yield { type: 'tool_start', id: 'fake_help', name: 'search_help' };
    content = [
      { type: 'tool_use', id: 'fake_help', name: 'search_help', input: { query: ask.slice(0, 200) } },
    ];
    yield { type: 'stop', stopReason: 'tool_use', usage: { input: 20, output: 8 }, content };
    return;
  }
  const text =
    'Voici comment faire :\n\n1. Ouvrez **Partager** en haut à droite.\n2. Choisissez **Copier le lien**.\n\nJe ne change rien à votre écran.';
  for (const w of words(text)) {
    if (signal.aborted) return;
    await new Promise((r) => setTimeout(r, 15));
    yield { type: 'text', text: w } satisfies ProviderEvent;
  }
  content = [{ type: 'text', text }];
  yield { type: 'stop', stopReason: 'end_turn', usage: { input: 40, output: words(text).length }, content };
};
