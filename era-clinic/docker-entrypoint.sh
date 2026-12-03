#!/bin/sh
# OBSOLETE: production GHCR clinic images use docker/Dockerfile.satellite + docker/scripts/satellite-entrypoint.sh.
# This file remains for era-clinic/Dockerfile (legacy standalone Next build) only.
set -e
cd /app

if [ "${SKIP_PRISMA_MIGRATE:-0}" = "1" ]; then
  exec "$@"
fi

if [ -f prisma/schema.prisma ]; then
  if [ ! -d node_modules/.prisma ]; then
    npx prisma generate 2>/dev/null || true
  fi
  if command -v psql >/dev/null 2>&1 && [ -f ./scripts/docker-migrate-deploy.mjs ]; then
    node ./scripts/docker-migrate-deploy.mjs
  elif command -v psql >/dev/null 2>&1; then
    echo "[entrypoint] ./scripts/docker-migrate-deploy.mjs missing — rebuild image or copy docker/scripts into the image" >&2
    exit 1
  else
    echo "[entrypoint] psql not available; set SKIP_PRISMA_MIGRATE=1 to skip migrations" >&2
    exit 1
  fi
  if [ "$RUN_SEED" = "true" ]; then
    echo "[entrypoint] RUN_SEED=true → npm run db:seed (satellite templates; not db:seed:vnext)"
    npm run db:seed || echo "[entrypoint] WARN: db:seed failed" >&2
  fi
fi

exec "$@"