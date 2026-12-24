/**
 * Ligne « Sur {titre} · {site} » du popup : titre à afficher pour l'onglet.
 * Une page sans titre (un PDF, un fichier) reçoit de Chrome son adresse comme titre : le site serait écrit
 * deux fois (« Sur exemple.fr/guide.pdf · exemple.fr »). On garde alors le nom du fichier seul.
 */
export function pageTitle(title: string | undefined, url: string | undefined): string {
  const t = (title ?? '').trim();
  if (!t || !url) return t;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return t;
  }
  const bare = (s: string) => s.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (bare(t) !== bare(u.href) && bare(t) !== bare(u.host + u.pathname)) return t;
  const file = u.pathname.split('/').filter(Boolean).pop();
  if (!file) return '';
  try {
    return decodeURIComponent(file);
  } catch {
    return file;
  }
}
