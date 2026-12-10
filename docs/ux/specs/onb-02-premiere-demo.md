# ONB-02 : de l'assistant de démarrage à la première démo

Source : `docs/ux/audit/audit-premiere-demo-2026-12-10.md` (P1-1, P1-2, P2-1, P2-2, P2-3, P3-1), validé par le chef le 10/12. Il complète l'assistant L48-C et la carte « Prise en main » de L26, sans rien changer à leur dessin. Données fictives.

**Contexte** : l'extension n'est pas encore publiée sur le store, en attente de la décision du propriétaire. Ce lot doit donc marcher **sans extension**, puis basculer seul quand l'adresse du store sera réglée.

**Disponibilité de l'extension** :
- **Extension disponible** : l'adresse du store est réglée (`EXTENSION_URL`).
- **Extension pas encore disponible** : l'adresse est absente. C'est la même condition qui affiche aujourd'hui « Bientôt disponible ».

## 1. Étape 4 de l'assistant

| Cas | Ce que montre l'étape 4 |
|---|---|
| Extension disponible | Comme aujourd'hui : « Installez l’extension », avec ses liens « Importer des captures à la place » et « Continuer sans l’extension ». |
| Extension **pas encore disponible** | L'étape s'ouvre **directement sur l'import**. Titre « Importez vos captures » (texte existant), zone « Choisir des images… ». Pas de vue « Installez l’extension · Bientôt disponible », pas de lien « Capturer avec l’extension à la place ». En dessous, une ligne en texte discret : « L’extension de capture arrive bientôt. » Puis le lien « Continuer sans importer ». |

En mode import, dans les deux cas :
- le choix d'une ou plusieurs images crée la démo et ouvre l'éditeur, comme aujourd'hui (une étape par image) ;
- le bouton principal générique « Continuer » disparaît, car il menait à une étape 5 qui suppose l'extension ;
- le lien « Continuer sans importer » mène à l'étape 5, variante B (§2).

## 2. Étape 5 de l'assistant : deux variantes

**A. Après l'extension installée** (extension disponible et détectée, puis « Continuer ») : le texte actuel « Lancez votre première capture ». Le lien « Voir une démo d’exemple · Bientôt » est **retiré** tant que la démo d'exemple n'existe pas : pas de lien mort.

**B. Sans extension** (« Continuer sans l’extension », « Continuer sans importer », ou extension pas encore disponible) :
- Titre « Créez votre première démo », sous-titre « Trois façons de commencer, sans extension. »
- Trois choix, en lignes cliquables avec icône Lucide, dessinées comme les sources de « Nouvelle démo » :
  - `image-plus` « Importer des images » : « Une étape par image. PNG, JPEG ou WebP. » Ouvre le sélecteur de fichiers, crée la démo, ouvre l'éditeur.
  - `layout-template` « Partir d’un modèle » : « Structure et textes prêts : il ne reste qu’à importer les écrans. » Ouvre « Nouvelle démo », section Modèles.
  - `file-plus` « Partir d’une démo vide » : « Une démo sans étape, à remplir dans l’éditeur. » Crée la démo et ouvre l'éditeur.
- Pied : « Retour » à gauche, lien « Ouvrir mon espace » à droite. Il n'y a pas de bouton principal : chaque choix est l'action.
- Focus à l'ouverture sur le titre de l'étape, comme les autres étapes.

## 3. Sur téléphone et tablette (largeur < 1 024 px)

Aux étapes 4 et 5, une ligne d'information (`info`, ton neutre) en tête du contenu :
- FR : « La capture se fait sur un ordinateur : ouvrez TutoClick sur votre poste de travail pour créer votre première démo. »
- EN : “Capturing happens on a computer: open TutoClick on your work computer to create your first demo.”

Les choix restent les mêmes : importer des images reste possible depuis le téléphone.

## 4. Pages hors connexion : `lang`

Sur l'inscription, la connexion, le mot de passe oublié, la réinitialisation et l'acceptation d'invitation, `<html lang>` suit la langue des textes affichés : `en` quand l'interface est en anglais. C'est la même règle que LECT-01 §1.

## 5. Erreurs de champ de l'assistant

- Les erreurs de champ de l'assistant utilisent la classe commune `.fd-error`, en couleur danger, comme partout ailleurs. Aujourd'hui elles sont en couleur texte.
- Le message de « Nom de l’espace » vide devient « Donnez un nom à votre espace. » / “Give your workspace a name.” au lieu de « Ce champ est obligatoire. ».

## 6. Carte « Prise en main » : ordre des étapes (retouche de L26)

L'ordre de L26, avec « Personnaliser l’espace » en premier, mettait en avant le logo avant même la première démo. Nouvel ordre, qui donne aussi la « Prochaine étape » :

1. Capturer une première démo
2. Flouter les données sensibles
3. Publier et partager une démo
4. Installer l’extension (« Bientôt », hors du total, tant qu'elle n'est pas disponible)
5. Personnaliser l’espace
6. Inviter un membre de l’équipe
7. Diffuser

Tant que l'espace n'a aucune démo, la prochaine étape est « Capturer une première démo ». Son bouton principal :
- « Créer une démo » / “Create a demo”, qui ouvre « Nouvelle démo », quand l'extension n'est pas disponible ;
- « Capturer » sinon.

**L'état vide de Démos ne change pas** (EMPTY-01, demande de l'utilisateur) : l'action qui crée reste dans l'en-tête, « Nouvelle démo », et l'état vide garde seulement « Voir un exemple ». La carte « Prise en main » est un panneau à part : son bouton n'est pas un doublon de l'état vide.

## 7. Textes

| Clé (proposée) | FR | EN |
|---|---|---|
| `onboarding.extSoonLine` | L’extension de capture arrive bientôt. | The capture extension is coming soon. |
| `onboarding.continueNoImport` | Continuer sans importer | Continue without importing |
| `onboarding.startTitle` | Créez votre première démo | Create your first demo |
| `onboarding.startSub` | Trois façons de commencer, sans extension. | Three ways to start, without the extension. |
| `onboarding.startImport` / `…Help` | Importer des images / Une étape par image. PNG, JPEG ou WebP. | Import images / One step per image. PNG, JPEG or WebP. |
| `onboarding.startTemplate` / `…Help` | Partir d’un modèle / Structure et textes prêts : il ne reste qu’à importer les écrans. | Start from a template / Structure and text ready: you only need to import the screens. |
| `onboarding.startBlank` / `…Help` | Partir d’une démo vide / Une démo sans étape, à remplir dans l’éditeur. | Start from a blank demo / A demo with no steps, to fill in the editor. |
| `onboarding.desktopOnly` | La capture se fait sur un ordinateur : ouvrez TutoClick sur votre poste de travail pour créer votre première démo. | Capturing happens on a computer: open TutoClick on your work computer to create your first demo. |
| `onboarding.wsRequired` | Donnez un nom à votre espace. | Give your workspace a name. |
| `onb.a.create` | Créer une démo | Create a demo |

Clé à retirer de l'affichage tant que la démo d'exemple n'existe pas : `onboarding.seeSample`.

## 8. Check-list de recette

Faux Supabase, nouveau membre, espace sans démo. FR et EN, 1 440 et 390 px, clair et sombre.

- [ ] **Extension pas encore disponible** (`EXTENSION_URL` absent) :
  - l'étape 4 s'ouvre sur « Importez vos captures », sans vue « Bientôt disponible » ni lien vers l'extension, avec la ligne « L’extension de capture arrive bientôt. » ;
  - le choix d'une image ouvre l'éditeur sur la nouvelle démo ;
  - « Continuer sans importer » mène à l'étape 5 B.
- [ ] **Étape 5 B** : les trois choix marchent.
  - L'import crée la démo, le modèle ouvre « Nouvelle démo › Modèles », la démo vide ouvre l'éditeur.
  - « Ouvrir mon espace » mène à Démos.
  - Le focus est sur le titre.
- [ ] **Extension disponible** :
  - l'étape 4 est inchangée ;
  - « Continuer » après détection mène à l'étape 5 A, sans le lien « Voir une démo d’exemple » ;
  - « Continuer sans l’extension » mène à l'étape 5 B.
- [ ] **390 px** : la ligne « La capture se fait sur un ordinateur… » est présente aux étapes 4 et 5, sans débordement.
- [ ] **Erreur** : « Donnez un nom à votre espace. » en couleur danger, avec `aria-invalid`, la description liée et le focus sur le champ.
- [ ] **EN** : `lang="en"` sur l'inscription, la connexion et le mot de passe oublié.
- [ ] **Prise en main**, espace sans démo :
  - prochaine étape « Capturer une première démo », avec le bouton « Créer une démo » qui ouvre « Nouvelle démo » ;
  - « Personnaliser l’espace » arrive après « Publier et partager » ;
  - « Installer l’extension » reste « Bientôt », hors du total.
- [ ] **État vide de Démos** : inchangé. « Voir un exemple » seulement, sans doublon de « Nouvelle démo ».
- [ ] axe vert sur toutes les étapes, en clair et en sombre.
