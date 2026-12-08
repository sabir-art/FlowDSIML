import { describe, expect, it } from 'vitest';
import { inline, parseReply } from './agentReply';

describe('AGENT-01 §3.2 : réponse en étapes', () => {
  it('gras pour les libellés, italique pour le titre d’article, sans fermeture : texte', () => {
    expect(inline('Cliquez sur **Partager**, puis *Accès*.')).toEqual([
      { text: 'Cliquez sur ' },
      { text: 'Partager', strong: true },
      { text: ', puis ' },
      { text: 'Accès', em: true },
      { text: '.' },
    ]);
    expect(inline('2 * 3 et **ouvert')).toEqual([{ text: '2 * 3 et **ouvert' }]);
  });

  it('scénario de référence : phrase, liste numérotée de 4 étapes, source, proposition', () => {
    const r = parseReply(
      'Pour publier cette démo avec un mot de passe :\n1. En haut de l’éditeur, cliquez sur **Partager**.\n2. Dans l’onglet **Accès**, choisissez **Avec un mot de passe**.\n3. Tapez le mot de passe, puis cliquez sur **Enregistrer**.\n4. Cliquez sur **Publier**.\n\nD’après l’aide : *Partager une démo avec un lien*.',
    );
    expect(r.map((b) => b.kind)).toEqual(['p', 'ol', 'p']);
    expect(r[1]).toMatchObject({ kind: 'ol', start: 1 });
    expect((r[1] as { items: unknown[] }).items).toHaveLength(4);
  });

  it('aucun lien ni HTML : le texte reste du texte', () => {
    const r = parseReply('Voir [Partager](https://example.test) <b>ici</b>');
    expect(r).toEqual([{ kind: 'p', parts: [{ text: 'Voir [Partager](https://example.test) <b>ici</b>' }] }]);
  });

  it('puces et texte arrivé morceau par morceau', () => {
    expect(parseReply('- Sous-titres : désactivés\n- Voix off : activée').map((b) => b.kind)).toEqual(['ul']);
    expect(parseReply('1. Ouvrez **Parta')).toEqual([
      { kind: 'ol', start: 1, items: [[{ text: 'Ouvrez **Parta' }]] },
    ]);
  });
});
