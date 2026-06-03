#!/usr/bin/env bash
# Runs inside the static-distribution build container; writes to ${OUT_DIR:-/out}.
set -euo pipefail

OUT="${OUT_DIR:-/out}"
BUILD="/build"
DENY_HTACCESS="${BUILD}/htaccess/deny-all.htaccess"

echo "▸ Assembling static distribution into ${OUT} …"

rm -rf "${OUT:?}"/*
mkdir -p "${OUT}/storage" "${OUT}/runtime-config"

echo "▸ Copying PHP API …"
cp -a "${BUILD}/api/vendor" "${OUT}/"
cp -a "${BUILD}/api/src" "${OUT}/"
mkdir -p "${OUT}/db"
cp "${BUILD}/api/db/schema.sql" "${OUT}/db/"
cp "${BUILD}/api/public/index.php" "${OUT}/index.php"
cp "${BUILD}/api/public/openapi.json" "${OUT}/openapi.json"

echo "▸ Copying built SPAs …"
for app in tutor enroll verify; do
  cp -a "${BUILD}/static-spa/${app}" "${OUT}/${app}"
done

echo "▸ Writing SPA .htaccess files …"
bun "${BUILD}/scripts/write-spa-htaccess.ts" "${OUT}"

echo "▸ Generating runtime-config/config.runtime.php …"
bun "${BUILD}/generate-runtime-config.ts" "${OUT}/runtime-config/config.runtime.php"

echo "▸ Installing protection .htaccess files …"
SUBPATH="${APP_SUBPATH:-}"
REWRITE_BASE="${SUBPATH:+/${SUBPATH}/}"
REWRITE_BASE="${REWRITE_BASE:-/}"

cat > "${OUT}/.htaccess" <<HTACCESS
# Static distribution document root (shared Apache hosting)
# SPA subdirectories (tutor/, enroll/, verify/) ship their own .htaccess fallbacks.

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase ${REWRITE_BASE}

  # Pass Authorization header through to PHP-CGI (Apache strips it by default).
  # No [L] flag — must not stop rule processing here.
  RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

  # Redirect bare document root to tutor SPA (relative target avoids vhost path issues)
  RewriteRule ^$ tutor/ [R=302,L]

  # API front controller — relative pattern works regardless of how the host exposes REQUEST_URI
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteRule ^api/ index.php [QSA,L]
</IfModule>
HTACCESS

for dir in storage runtime-config vendor src db; do
  cp "${DENY_HTACCESS}" "${OUT}/${dir}/.htaccess"
done

touch "${OUT}/storage/.gitkeep"

echo "✓ Static distribution ready at ${OUT}"
