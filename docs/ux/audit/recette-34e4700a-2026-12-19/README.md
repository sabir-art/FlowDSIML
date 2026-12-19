# Recette claude/dev-mvp b1a65e50..34e4700a (r096, r098, tests) · 19/12

J'ai lancé `reglages-rubriques`, `agent-reglages`, `voix-off`, `orbe-assistant-voix` et `voix-onde`, en clair et en sombre : **0 échec**. Le test `reglages-rubriques`, qui bloquait la CI, attend maintenant l'icône `tags` : c'est levé.

| Point | Verdict | Ce que j'ai vu |
| --- | --- | --- |
| r096 · Assistant | **OK** | La réponse « C’est fait. » est du texte posé sur le panneau, sans bulle ni filet. La ligne « Mode : … » est en texte atténué, sans bande. Le panneau a un seul fond, de l'en-tête au composeur, en clair (blanc) et en sombre (#090A0F) (`r096-ens.png`). |
| r098 · Onglet IA | **OK, avec 2 retouches déjà demandées** | L'ordre est Voix en place, Source, Synthèse (section sans cadre, Voix puis Aperçu), puis Texte lu. Plus de choix de Langue (r105) (`r098-ens.png`). Les 2 retouches : un filet au-dessus de « Transcription », et au-dessus de « Lecteur » s'il manque ; « Avec Camille (français) » devient « Avec Camille ». |

**P3, libellé.** Sous « Transcription », le bouton « Générer la voix depuis ce texte » génère une voix de synthèse à partir de la **transcription** d'un enregistrement (`VoiceTranscript.tsx`). Placé sous « Texte lu » et « Transcription », « ce texte » est ambigu. Libellé proposé : « **Générer une voix à partir de la transcription** ». L'aide reste : « Avec Camille. Votre enregistrement reste en place jusqu’à ce que vous choisissiez la nouvelle voix. »

Avec cette recette, il ne reste plus que r103 (fournisseur compatible) parmi les retours du 19/12 (r094 à r105).
