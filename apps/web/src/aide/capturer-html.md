---
title: Page interactive et Sandbox
section: Démos
summary: Capturer de vraies pages, sécurité des pages
---

Une page interactive copie la structure des pages de votre logiciel, au lieu d’une simple image. Les textes et les données restent modifiables, et la page reste nette sur tous les écrans. Le **Sandbox** utilise la même copie, avec une exploration libre.

> Capturez uniquement des logiciels que vous êtes autorisé à reproduire. Certaines structures interdisent la copie HTML de leurs écrans : utilisez alors des captures d’écran.

## Capturer

1. Dans **Nouvelle démo**, choisissez **Page interactive** ou **Sandbox**, puis la source **Capturer avec l’extension**.
2. Dans l’extension, choisissez le mode **Page interactive** ou **Sandbox**, parcourez les pages, puis vérifiez la capture avant l’envoi.

## Ce qui devient une étape

Chaque page copiée devient une étape. Un changement à l’intérieur de la page (une fenêtre qui se ferme, un élément déplacé, un texte qui arrive plus tard, un dessin) ne crée pas de nouvelle page. Pour garder cet état, cliquez sur **Ajouter cette page** dans la barre.

Le bandeau de cookies fait partie de la page copiée. Acceptez-le avant de démarrer la capture.

Une page interactive montre chaque page telle qu’elle était à la capture. Pour laisser explorer le site librement, choisissez un Sandbox.

Un Sandbox montre le site lui-même, tel qu’il se charge. Ce que vous avez saisi pendant la capture (une tâche ajoutée, un panier rempli) n’y est pas repris.

## Ce qui est retiré de chaque page

Une **page interactive** montre une copie fixe de chaque page. Scripts, cadres intégrés, actions au clic et adresses d’envoi des formulaires en sont retirés : rien de la page capturée ne s’y exécute.

Un **Sandbox** garde les scripts de la page, pour qu’elle réagisse comme dans votre logiciel. Elle est isolée : elle n’a pas accès au compte TutoClick de la personne qui regarde et ne demande rien au site d’origine. Si elle ne fonctionne pas, ou si son code contient encore une donnée masquée que vous n’avez pas choisi de garder, le visiteur voit la copie fixe de la page.

Dans les deux cas, les données personnelles repérées sont remplacées et masquées.

## Réglage de l’espace

Dans **Paramètres › Sécurité › Captures HTML**, un admin peut autoriser les captures de ces deux modes partout, seulement sur certains domaines, ou les désactiver. Le réglage est appliqué par l’app, l’extension et le serveur. Les pages interactives et les Sandbox déjà créés restent lisibles.
