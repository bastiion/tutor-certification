#!/usr/bin/env bash
# Upload ./dist to SFTP-only hosts (rssh / IONOS) via lftp mirror.
# Usage: ./upload-static-distribution.sh user@host
#
# Optional environment:
#   REMOTE_DIR=/          remote path (document root on the host)
#   DIST_DIR=../../dist   override local dist directory
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 user@host" >&2
  echo "Example: $0 user@your-host" >&2
  exit 1
fi

if ! command -v lftp >/dev/null 2>&1; then
  echo "lftp is required (e.g. nix-shell -p lftp)." >&2
  exit 1
fi

SSH_TARGET="$1"
if [[ "${SSH_TARGET}" != *@* ]]; then
  echo "Expected user@host, got: ${SSH_TARGET}" >&2
  exit 1
fi

SFTP_USER="${SSH_TARGET%%@*}"
SFTP_HOST="${SSH_TARGET#*@}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DIST="$(cd "${DIST_DIR:-${REPO_ROOT}/dist}" && pwd)"
EXCLUDES_FILE="${SCRIPT_DIR}/rsync-excludes.txt"
REMOTE_DIR="${REMOTE_DIR:-/}"

if [[ ! -d "${DIST}" ]]; then
  echo "Missing dist directory: ${DIST}" >&2
  echo "Run ./build-static-distribution.sh first." >&2
  exit 1
fi

if [[ ! -f "${DIST}/index.php" ]]; then
  echo "Dist looks empty or incomplete (no index.php): ${DIST}" >&2
  echo "Run ./build-static-distribution.sh first." >&2
  exit 1
fi

declare -A EXCLUDE_SEEN=()
EXCLUDE_GLOBS=()
while IFS= read -r line || [[ -n "${line}" ]]; do
  line="${line%%#*}"
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%"${line##*[![:space:]]}"}"
  [[ -z "${line}" ]] && continue

  if [[ "${line}" == */ ]]; then
    line="${line}**"
  fi
  [[ -n "${EXCLUDE_SEEN[$line]+x}" ]] && continue
  EXCLUDE_SEEN["$line"]=1
  EXCLUDE_GLOBS+=("${line}")
done < "${EXCLUDES_FILE}"

MIRROR_CMD="mirror -R --delete --verbose"
for pattern in "${EXCLUDE_GLOBS[@]}"; do
  MIRROR_CMD+=" --exclude-glob ${pattern}"
done
MIRROR_CMD+=" ."

# Minimal lftp builds (e.g. some distros) support -e but not -f; use semicolon-separated commands.
LFTP_BATCH="set sftp:connect-program \"ssh -a -x -o StrictHostKeyChecking=accept-new\"; lcd ${DIST}; cd ${REMOTE_DIR}; ${MIRROR_CMD}; quit"

echo "▸ Uploading ${DIST}/ → sftp://${SFTP_USER}@${SFTP_HOST}:${REMOTE_DIR}"
echo "▸ Excluding: ${EXCLUDE_GLOBS[*]:-(none)}"

lftp -u "${SFTP_USER}" "sftp://${SFTP_HOST}" -e "${LFTP_BATCH}"

echo "✓ Upload complete"
