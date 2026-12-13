# Recette du 13/12 : lot 2, D5 (outil 100 % français) — claude/dev-mvp 3289977d..5b5458e4

- Testé dans l'app locale, faux backend, données fictives.
- Navigateur réglé en anglais britannique (`en-GB`), avec une préférence anglaise déjà enregistrée (`fd.locale=en`).
- Clair et sombre, 1 440 et 390 px.

**Verdict : OK.**

| Endroit | Résultat |
|---|---|
| Langue de la page | `<html lang="fr">` partout. Le texte est en français malgré la préférence anglaise. |
| Pages hors connexion (Connexion, Inscription, Mot de passe oublié) | Aucun bouton de langue. Le pied (Confidentialité · Conditions · Accessibilité) reste aligné, sans trou, conforme au lot 7. axe vert. |
| Menu du compte | Mon profil, Nouveautés │ Nouvel espace, Thème │ Se déconnecter │ Version. Pas de séparateur orphelin ni de groupe vide. |
| Profil | « Préférences » ne garde qu'Apparence et Orbe sur fond clair. Pas de ligne vide, l'espacement des sections est régulier. |
