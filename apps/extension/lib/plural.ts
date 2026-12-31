/**
 * Singulier ou pluriel, selon la règle du français : 0 et 1 prennent le singulier (« 0 script », « 1 script »,
 * « 2 scripts »). Revue du 31/12 (X2-02) : l'extension écrivait « 0 scripts ».
 */
const rules = new Intl.PluralRules('fr-FR');
export const isOne = (n: number): boolean => rules.select(n) === 'one';
