# Recette du 13/12 : lot 8, ATT-01, et P3 de PUB-02 — claude/dev-mvp 343ad0e1

## 1. ATT-01 : date longue et plusieurs pages (96289ee5, 5ce23e49, cf613d34, 695335a2). Verdict : OK

- Référence : spec 92870db9, §2 et §2 bis.
- J'ai rendu de vrais PDF avec `planCertificate` et `renderTaggedPdf`, de 6 à 12 modules à titres longs, plus 9 modules courts. Données fictives : Acme, Camille Durand.
- Je les ai lus avec pdftotext et pdftoppm.

| Point | Résultat |
|---|---|
| Date longue | « Formation validée le **1er décembre 2026**. » et « Document généré le 17 novembre 2026 » |
| 9 modules courts | 1 page, « Page 1 / 1 » ; sans date de validation, la phrase s'arrête après « … ses modules. » (`att-9-courts-1.png`) |
| Seuil | Avec des titres longs, 9 modules tiennent sur 1 page, 10 passent sur 2 |
| 10 modules (`att-10-1.png`, `att-10-2.png`) | 8 lignes en page 1, 2 en page 2 avec la signature : la signature n'est jamais seule. Aucune ligne coupée |
| Page 2 | Rappel « Attestation de suivi · Camille Durand (suite) » et en-tête Module · Statut · Quiz répété en haut. Bandeau, titre et phrase non répétés |
| Dernière page seulement | « Pour Acme », date de génération, n° 000042, mention légale, pied « Acme · centre de formation » |
| Pagination | « Page 1 / 2 » et « Page 2 / 2 » sur chaque page |
| PDF balisé | Un seul `/S /H1`, et le rappel et l'en-tête répété en artefacts (21 artefacts à 10 modules contre 15 sur 1 page). `/Lang (fr-FR)` |

**Remarque, sans écart.** À la limite (10 modules), la page 1 garde environ un quart de page vide sous la ligne 8. C'est voulu par la règle « au moins 2 lignes avec la signature », et cela reste correct pour une attestation.

## 2. P3 de PUB-02 (447377d6, 343ad0e1). Verdict : OK

- `pub-02.e2e` relancé :
  - à 768 px, les trois actions tiennent sur une ligne (même hauteur 202 pour les trois) ;
  - « Publier » depuis Leads et depuis Visiteurs mène à `?publier=1`, la fenêtre s'ouvre et le paramètre quitte l'adresse ;
  - « Annuler » ferme la fenêtre de publication, et Diffuser reste ouvert.
- Double espace avant « @domaine » : corrigé, et couvert par `d20.e2e`.
