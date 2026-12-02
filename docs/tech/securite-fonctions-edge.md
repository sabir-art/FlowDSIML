# Fonctions Edge : qui a le droit d'appeler quoi

> Revue du 2 décembre 2026 (audit, problème 7.3). Lecture du code de chaque fonction, sans essai sur la production.
> À relire à chaque nouvelle fonction ou changement de `supabase/config.toml`.

## En bref

- Sept fonctions sont déployées sans vérification de jeton par la plateforme. **C'est voulu pour les sept**, et chacune
  porte sa propre protection. **Je n'ai trouvé aucun trou.**
- Les cinq fonctions réservées aux membres vérifient bien l'utilisateur elles-mêmes (`auth.getUser`), en plus de la
  plateforme. C'est nécessaire : la clé publique de l'app est elle aussi un jeton valide pour la plateforme.
- Un test manquait pour la porte d'entrée de `webhooks-dispatch` : ajouté.
- `track` et `open-demo` n'avaient aucun test : leur logique est maintenant dans `logic.ts`, avec 17 tests de refus
  (chantier S2). Chacune des sept fonctions a donc son test de refus.

## Les sept fonctions sans jeton

| Fonction | Qui l'appelle | Ce qui la protège | Test de refus | Verdict |
|---|---|---|---|---|
| `track` | Le lecteur, pour des visiteurs anonymes | Corps limité à 32 Ko ; 120 lots par minute et par IP ; la base valide tout (démo publiée, version, types d'événements) ; le pays vient de la plateforme, jamais du client | Oui (`logic_test.ts`, chantier S2) | Voulu |
| `open-demo` | Le lecteur, pour des visiteurs anonymes | La base décide (`demo_gate`) : liens publics, expiration, mot de passe avec essais limités ; 60 ouvertures par minute et par IP ; délai identique pour tout refus ; seuls les fichiers `assets/…` de la démo sont signés, pour 1 h | Oui (`logic_test.ts`, chantier S2) | Voulu |
| `open-center` | Le lecteur, pour le centre de formation | Même modèle que `open-demo` (`center_open`) ; seules les couvertures des modules ouverts sont signées | Oui (`apps/web/src/lib/openCenter.test.ts`) | Voulu |
| `access-email` | Visiteurs (demande de lien), membres (invitation, lien à copier) | Demande anonyme : plafonds et adresses autorisées en base, même réponse que l'adresse soit autorisée ou non, délai identique. Actions d'équipe : jeton d'utilisateur exigé, droits en base | Oui (`lib_test.ts`) | Voulu |
| `webhooks-dispatch` | La tâche planifiée de la base, ou un admin (test, rejeu) | Secret partagé comparé en temps constant, ou jeton d'utilisateur vérifié puis droits en base ; 10 envois immédiats par minute | Oui, ajouté (`lib.test.ts`, `accessMode`) | Voulu |
| `api` | Un outil du client (CRM, intranet) | Clé d'accès vérifiée par son condensé avant toute lecture ; lecture seule ; plafond de débit en base ; accès par portée | Oui (`lib_test.ts`) | Voulu |
| `notify-email` | La tâche planifiée, ou une messagerie (désinscription à un clic) | Envoi : secret partagé exigé. Désinscription : jeton aléatoire de 48 caractères. État du service : public, ne rend qu'un oui ou non | Oui (`lib_test.ts`) | Voulu |

## Les cinq fonctions réservées aux membres

`ai`, `media`, `html-ingest`, `html-recheck`, `invite-email` : jeton vérifié par la plateforme, puis par la fonction
(`auth.getUser`). L'identité vient toujours du jeton, jamais du corps de la requête.

## Faiblesses connues, sans gravité immédiate

| Sujet | Constat | Proposition |
|---|---|---|
| Plafonds par IP | Ceux de `track`, `open-demo` et `open-center` sont en mémoire, par instance : ils freinent un abus simple, pas un abus distribué. Les essais de mot de passe, eux, sont comptés en base | Suffisant aujourd'hui. À reprendre lors du passage à une base PostgreSQL directe |
| Jeton d'accès long dans `open-demo` | Le code accepte un jeton de 4 096 caractères, mais le corps entier est limité à 4 000 : un jeton de plus de 3 900 caractères environ serait refusé (« trop gros »). Les jetons actuels sont bien plus courts | À surveiller si le fournisseur d'identité change ; ne rien changer aujourd'hui |
| Taille du corps | Les fonctions lisent tout le corps avant de vérifier sa taille | La plateforme plafonne déjà les requêtes. Rien à faire |
| Clé de signature des liens d'accès | Dérivée de la clé de service du projet (jamais la clé elle-même) | Lors de la migration d'infrastructure : un secret dédié |
| `notify-email`, action « état » | Chaque appel anonyme écrit une ligne de journal quand un réglage manque | Sans effet sur la sécurité. À limiter si les journaux gonflent |

## Reporté à la migration d'infrastructure

Ces points dépendent du futur nom de domaine et du futur hébergement. Ils ne sont pas faits maintenant.

- **CORS restreint.** `_shared/cors.ts` autorise toute origine pour toutes les fonctions. Ce n'est pas une faille :
  l'accès repose sur un jeton, pas sur un cookie. Le restreindre aux fonctions des membres demande de connaître
  l'adresse définitive de l'app, et de vérifier qu'aucun client n'appelle ces fonctions depuis un autre site.
- **Lecteur sur une origine séparée**, et **CSP stricte** de l'app : voir `docs/tech/plan-rangement.md`, section 6.
