#!/usr/bin/env bash
# Lance liens_auth.mjs sur les vraies images de Supabase (Postgres et GoTrue), dans des conteneurs jetables : la
# fonction extension_connect_reserve y est créée par le rôle « postgres », comme en production, et lit la vraie table
# d'Auth. Échoue si une version d'Auth change cette table ou ses droits : monter les versions ici avec le projet.
# Versions essayées et figées ci-dessous (24/12/2026) : Postgres 17.12.0.000, Auth (GoTrue) 2.198.0. Celles de la
# production ne sont pas connues d'ici.
# Besoin : Docker et Node 22. Usage : bash supabase/tests/local/liens_auth.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
PG_IMAGE="${PG_IMAGE:-ghcr.io/supabase/postgres:17.12.0.000}"
AUTH_IMAGE="${AUTH_IMAGE:-ghcr.io/supabase/gotrue:v2.198.0}"
# Valeurs jetables : ces conteneurs n'écoutent que sur cette machine et sont supprimés à la fin
PASS="$(openssl rand -hex 16)"
JWT="$(openssl rand -hex 24)"
clean() { docker rm -f liens-auth liens-db >/dev/null 2>&1 || true; }
trap clean EXIT
clean
# Le registre des images ne répond pas toujours : 3 essais au plus, puis l'échec reste un échec
for image in "$PG_IMAGE" "$AUTH_IMAGE"; do
  for i in $(seq 3); do
    docker image inspect "$image" >/dev/null 2>&1 && break
    docker pull -q "$image" >/dev/null && break
    [ "$i" = 3 ] && { echo "Image $image introuvable après 3 essais" >&2; exit 1; }
    sleep "${PULL_WAIT:-$((i * 10))}"
  done
done
docker run -d --name liens-db -p 127.0.0.1:54399:5432 -e POSTGRES_PASSWORD="$PASS" "$PG_IMAGE" >/dev/null
admin() { docker exec -i liens-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
# Le serveur redémarre à la fin de son initialisation : prêt quand le port publié répond avec les rôles posés
for i in $(seq 90); do
  docker exec -e PGPASSWORD="$PASS" liens-db psql -h 127.0.0.1 -U supabase_admin -d postgres -qtAc \
    "select 1 from pg_roles where rolname = 'supabase_auth_admin'" 2>/dev/null | grep -q 1 && break
  [ "$i" = 90 ] && { docker logs liens-db | tail -20; exit 1; }
  sleep 1
done
admin -c "alter role supabase_auth_admin login password '$PASS'"
docker run -d --name liens-auth --network host \
  -e GOTRUE_API_HOST=127.0.0.1 -e PORT=9998 -e API_EXTERNAL_URL=http://127.0.0.1:9998 \
  -e GOTRUE_DB_DRIVER=postgres \
  -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:$PASS@127.0.0.1:54399/postgres?sslmode=disable" \
  -e GOTRUE_SITE_URL=http://localhost:5173 -e GOTRUE_JWT_SECRET="$JWT" -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=false -e GOTRUE_MAILER_OTP_EXP=3600 \
  -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=2525 -e GOTRUE_SMTP_ADMIN_EMAIL=banc@acme.example \
  -e GOTRUE_SMTP_MAX_FREQUENCY=1ns -e GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 "$AUTH_IMAGE" >/dev/null
for i in $(seq 60); do
  curl -sf --noproxy '*' http://127.0.0.1:9998/health >/dev/null && break
  [ "$i" = 60 ] && { docker logs liens-auth | tail -20; exit 1; }
  sleep 1
done
# La migration, par le rôle des migrations de Supabase (ni superutilisateur, ni propriétaire de la table d'Auth)
{
  echo "set role postgres; create schema if not exists private;"
  cat "$ROOT/supabase/migrations/20261224130000_extension_connexion.sql"
} | admin -f -
NO_PROXY='*' AUTH_URL=http://127.0.0.1:9998 AUTH_JWT_SECRET="$JWT" \
  PSQL='docker exec -i liens-db psql -U supabase_admin -d postgres' node "$ROOT/supabase/tests/local/liens_auth.mjs"
