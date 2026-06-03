#!/usr/bin/env bash
# One-shot build: edit .env, run this script, rsync ./dist to your host.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${SCRIPT_DIR}/.env}"
DIST="${DIST_DIR:-${REPO_ROOT}/dist}"
IMAGE="${STATIC_DIST_IMAGE:-tutor-cert-static-build:latest}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing ${ENV_FILE}" >&2
  echo "Copy deploy/static-distribution/.env.example to .env and fill in values." >&2
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "${ENV_FILE}"
set +a

APP_VERSION="${APP_VERSION:-dev}"
APP_SUBPATH="${APP_SUBPATH:-}"

mkdir -p "${DIST}"

echo "▸ Building static-distribution image (${IMAGE}) …"
docker build \
  -f "${SCRIPT_DIR}/Dockerfile" \
  --build-arg "APP_VERSION=${APP_VERSION}" \
  --build-arg "APP_SUBPATH=${APP_SUBPATH}" \
  -t "${IMAGE}" \
  "${REPO_ROOT}"

echo "▸ Assembling distribution into ${DIST} …"
docker run --rm \
  --env-file "${ENV_FILE}" \
  -v "${DIST}:/out" \
  "${IMAGE}"

echo "✓ Done — upload with:"
echo "  ${SCRIPT_DIR}/upload-static-distribution.sh user@host"
