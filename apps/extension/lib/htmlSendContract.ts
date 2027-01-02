/**
 * Formes que la base accepte à l'envoi d'une capture HTML. La base vérifie ce qu'on lui écrit (contraintes
 * `steps_html_ok` sur les étapes, `demos_sandbox_check` sur la démo) : une seule valeur hors forme et toute la
 * ligne est refusée, donc tout l'envoi échoue, à chaque essai. Ce fichier met l'envoi à la forme attendue, et
 * reconnaît le refus d'une base qui n'est pas encore à jour.
 */

// ───────────────────────── Liens relevés sur la page (steps.html_meta.links) ─────────────────────────

export type MetaLink = { sel: string; href: string; label: string };

/** Limites de la base (fonction `html_meta_ok`). */
const LINKS_MAX = 300;
const HREF_MAX = 2000;
const SEL_MAX = 500;
const LABEL_MAX = 120;

/**
 * Liens écrits avec l'étape. La base n'accepte que des adresses http(s) de 2 000 caractères au plus et un
 * sélecteur de 1 à 500 caractères. Un lien e-mail (gardé à la capture pour le compte des liens ignorés, sans son
 * adresse), une adresse ou un sélecteur trop longs ne partent pas : le lien manque au plan, la page arrive.
 */
export function metaLinks(links: MetaLink[]): MetaLink[] {
  return links
    .filter(
      (l) =>
        /^https?:\/\//.test(l.href) &&
        l.href.length <= HREF_MAX &&
        l.sel.length >= 1 &&
        l.sel.length <= SEL_MAX,
    )
    .slice(0, LINKS_MAX)
    .map((l) => ({ sel: l.sel, href: l.href, label: (l.label ?? '').slice(0, LABEL_MAX) }));
}

// ───────────────────────── Pages du site non ajoutées (demos.sandbox.skipped) ─────────────────────────

/**
 * Vrai si la base a refusé la démo pour la forme de son Sandbox (contrainte `demos_sandbox_check`) : une base
 * qui ne connaît pas encore la liste des pages non ajoutées (`skipped`). L'appelant renvoie alors la démo sans
 * cette liste : les pages capturées partent, seul le rappel des pages manquantes n'est pas dans le plan.
 */
export function sandboxRefused(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === '23514' && /demos_sandbox_check/.test(error.message ?? '');
}
