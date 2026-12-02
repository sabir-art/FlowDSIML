// Fichier sans import, exprès : apps/web/src/lib/accessMail.test.ts le lit avec le typage de l'app.
/** Validité du lien, en secondes : celle d'Auth (supabase/config.toml, otp_expiry). Un test de l'app
 *  vérifie que les deux valeurs restent égales ; ACCESS_LINK_TTL_SECONDS la remplace si Auth change. */
export const DEFAULT_TTL_SECONDS = 3600;
