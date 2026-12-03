import { z } from 'zod';

/** F7 : vidéo de l'onglet (temps en millisecondes, dans la vidéo d'origine). */
export const videoSchema = z.object({
  url: z.string(),
  durationMs: z.number().int().min(1).max(600000),
  /** Passages retirés au montage. */
  cuts: z
    .array(z.object({ from: z.number(), to: z.number() }))
    .max(50)
    .default([]),
  /** Pauses-étapes : la vidéo s'arrête et affiche une bulle. */
  pauses: z
    .array(
      z.object({
        id: z.string().max(40),
        t: z.number().min(0),
        title: z.string().max(200).default(''),
        body: z.string().max(2000).default(''),
      }),
    )
    .max(50)
    .default([]),
  captions: z
    .array(z.object({ from: z.number(), to: z.number(), text: z.string().max(200) }))
    .max(500)
    .default([]),
  captionsDefault: z.boolean().default(false),
  autoplayMuted: z.boolean().default(true),
  hasVoice: z.boolean().default(false),
  /** VIDEO-ZOOM-01 §2 : la vidéo a une piste son (son de l'onglet ou micro). Absent des anciennes vidéos : seul
   * hasVoice le dit alors. */
  hasSound: z.boolean().default(false),
  /** VIDEO-ZOOM-01 §1 : webcam enregistrée à part, posée en bulle par-dessus la vidéo (éditeur, lecteur ; incrustée
   * dans les exports). Absente des anciennes vidéos (webcam incrustée dans l'image). */
  webcam: z
    .object({
      url: z.string(),
      show: z.boolean().default(true),
      pos: z.enum(['tl', 'tr', 'bl', 'br']).default('br'),
      size: z.enum(['s', 'm', 'l']).default('m'),
    })
    .nullish(),
  /** Image de chaque pause (PDF, conversion en captures). */
  frames: z.record(z.string(), z.string()).default({}),
});
export type VideoStep = z.infer<typeof videoSchema>;
