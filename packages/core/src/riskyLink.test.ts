import { describe, expect, it } from 'vitest';
import { isRisky, riskReason } from './riskyLink';

describe('isRisky', () => {
  it('déconnexion, suppression, désabonnement : par le chemin ou le libellé', () => {
    expect(isRisky('https://acme.example/deconnexion')).toBe(true);
    expect(isRisky('https://acme.example/compte/supprimer')).toBe(true);
    expect(isRisky('https://acme.example/newsletter?action=unsubscribe')).toBe(true);
    expect(isRisky('https://acme.example/session/fin', 'Se déconnecter')).toBe(true);
  });
  it('fichiers à télécharger', () => {
    expect(isRisky('https://acme.example/guide.pdf')).toBe(true);
    expect(isRisky('https://acme.example/export.csv')).toBe(true);
  });
  it('pages ordinaires ; adresse illisible refusée', () => {
    expect(isRisky('https://acme.example/produits/crm', 'ExempleCRM')).toBe(false);
    expect(isRisky('https://acme.example/aide/faq')).toBe(false);
    expect(isRisky('pas une adresse')).toBe(true);
  });
});

describe('riskReason : raison affichée dans le résumé des liens', () => {
  const site = 'https://acme.example';
  it('e-mail, avec ou sans espace avant mailto', () => {
    expect(riskReason('mailto:aide@acme.example')).toBe('email');
    expect(riskReason('  MAILTO:aide@acme.example')).toBe('email');
  });
  it('protocole autre que http(s) ou adresse illisible : aucune raison', () => {
    expect(riskReason('tel:+33100000000')).toBeNull();
    expect(riskReason('javascript:void(0)')).toBeNull();
    expect(riskReason('pas une adresse')).toBeNull();
  });
  it('autre site : externe, avant toute autre raison', () => {
    expect(riskReason('https://autre.example/deconnexion', '', site)).toBe('external');
    expect(riskReason('https://acme.example/aide', '', site)).toBeNull();
  });
  it('déconnexion, par le chemin ou par le libellé', () => {
    expect(riskReason('https://acme.example/logout', '', site)).toBe('logout');
    expect(riskReason('https://acme.example/session/fin', 'Se déconnecter', site)).toBe('logout');
    expect(riskReason('https://acme.example/compte?action=sign-out')).toBe('logout');
  });
  it('désabonnement', () => {
    expect(riskReason('https://acme.example/newsletter?unsubscribe=1')).toBe('unsubscribe');
    expect(riskReason('https://acme.example/n', 'Se désabonner')).toBe('unsubscribe');
  });
  it('fichier à télécharger, puis suppression', () => {
    expect(riskReason('https://acme.example/docs/guide.pdf')).toBe('file');
    expect(riskReason('https://acme.example/compte/supprimer')).toBe('delete');
    expect(riskReason('https://acme.example/cles', 'Révoquer la clé')).toBe('delete');
  });
  it('chemin encodé lu en clair ; page ordinaire sans raison', () => {
    expect(riskReason('https://acme.example/se%20d%C3%A9connecter')).toBe('logout');
    expect(riskReason('https://acme.example/produits/crm', 'ExempleCRM', site)).toBeNull();
  });
});
