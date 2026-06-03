#
# Builds a flat Apache-friendly distribution tree into a mounted volume (/out).
# Build context: repository root.
#   docker build -f deploy/static-distribution/Dockerfile .
#   docker run --rm --env-file deploy/static-distribution/.env -v "$PWD/dist:/out" …
#

# ── Frontend (Bun workspaces) ─────────────────────────────────────────────
FROM oven/bun:1.3-alpine AS frontend

ARG APP_VERSION=dev
ARG APP_SUBPATH=

WORKDIR /app

COPY package.json bun.lock ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
COPY build.ts tsconfig.json ./

RUN bun install --frozen-lockfile \
    && APP_VERSION="${APP_VERSION}" APP_SUBPATH="${APP_SUBPATH}" bun run build:compose

# ── PHP vendor (Composer, prod only) ─────────────────────────────────────
FROM composer:2 AS vendor

WORKDIR /var/www/html

COPY api/composer.json api/composer.lock ./
COPY api/src ./src
COPY api/public/index.php ./public/index.php
COPY api/public/openapi.json ./public/openapi.json
COPY api/db/schema.sql ./db/schema.sql

RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts \
    --no-progress

# ── Assembler ──────────────────────────────────────────────────────────────
FROM oven/bun:1.3-alpine AS assembler

RUN apk add --no-cache bash

WORKDIR /build

COPY --from=frontend /app/api/public/static-spa ./static-spa
COPY --from=frontend /app/scripts ./scripts
COPY --from=vendor /var/www/html ./api
COPY deploy/static-distribution/assemble-static-dist.sh ./assemble-static-dist.sh
COPY deploy/static-distribution/generate-runtime-config.ts ./generate-runtime-config.ts
COPY deploy/static-distribution/htaccess ./htaccess

RUN chmod +x assemble-static-dist.sh

ENV OUT_DIR=/out

ENTRYPOINT ["/build/assemble-static-dist.sh"]
