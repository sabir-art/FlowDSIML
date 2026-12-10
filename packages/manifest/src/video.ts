import * as z from 'zod/mini';

const maxArray = <T extends z.ZodMiniType>(item: T, n: number) => z.array(item).check(z.maxLength(n));
const maxStr = (n: number) => z.string().check(z.maxLength(n));

/** F7 : vidéo de l'onglet (temps en millisecondes, dans la vidéo d'origine). */
export const videoSchema = z.object({
  url: z.string(),
  durationMs: z.int().check(z.minimum(1), z.maximum(600000)),
  /** Passages retirés au montage. */
  cuts: z._default(maxArray(z.object({ from: z.number(), to: z.number() }), 50), []),
  /** Pauses-étapes : la vidéo s'arrête et affiche une bulle. */
  pauses: z._default(
    maxArray(
      z.object({
        id: maxStr(40),
        t: z.number().check(z.minimum(0)),
        title: z._default(maxStr(200), ''),
        body: z._default(maxStr(2000), ''),
      }),
      50,
    ),
    [],
  ),
  captions: z._default(maxArray(z.object({ from: z.number(), to: z.number(), text: maxStr(200) }), 500), []),
  captionsDefault: z._default(z.boolean(), false),
  autoplayMuted: z._default(z.boolean(), true),
  hasVoice: z._default(z.boolean(), false),
  /** VIDEO-ZOOM-01 §2 : la vidéo a une piste son (son de l'onglet ou micro). Absent des anciennes vidéos : seul
   * hasVoice le dit alors. */
  hasSound: z._default(z.boolean(), false),
  /** VIDEO-ZOOM-01 §1 : webcam enregistrée à part, posée en bulle par-dessus la vidéo (éditeur, lecteur ; incrustée
   * dans les exports). Absente des anciennes vidéos (webcam incrustée dans l'image). */
  webcam: z.nullish(
    z.object({
      url: z.string(),
      show: z._default(z.boolean(), true),
      pos: z._default(z.enum(['tl', 'tr', 'bl', 'br']), 'br'),
      size: z._default(z.enum(['s', 'm', 'l']), 'm'),
    }),
  ),
  /** Image de chaque pause (PDF, conversion en captures). */
  frames: z._default(z.record(z.string(), z.string()), {}),
});
export type VideoStep = z.infer<typeof videoSchema>;
