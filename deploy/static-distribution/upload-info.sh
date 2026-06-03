#!/usr/bin/env bash
# Upload temporary diagnostic files to the IONOS host.
# Usage: ./upload-info.sh user@host
# Remove the uploaded files from the server after inspecting them!
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 user@host" >&2
  echo "Example: $0 acc93071013@access805481137.webspace-data.io" >&2
  exit 1
fi

if ! command -v lftp >/dev/null 2>&1; then
  echo "lftp is required. Run inside: nix develop" >&2
  exit 1
fi

SSH_TARGET="$1"
SFTP_USER="${SSH_TARGET%%@*}"
SFTP_HOST="${SSH_TARGET#*@}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFO_PHP="${SCRIPT_DIR}/info.php"
CHECK_PHP="${SCRIPT_DIR}/check.php"

cat > "${INFO_PHP}" << 'PHPEOF'
<?php
// Temporary diagnostics — delete this file from the server after use!
phpinfo();
PHPEOF

echo "▸ Uploading info.php + check.php → sftp://${SFTP_USER}@${SFTP_HOST}/"

lftp -u "${SFTP_USER}" "sftp://${SFTP_HOST}" -e "set sftp:connect-program \"ssh -a -x -o StrictHostKeyChecking=accept-new\"; put ${INFO_PHP}; put ${CHECK_PHP}; quit"

rm -f "${INFO_PHP}"

echo "✓ Uploaded."
echo "  https://${SFTP_HOST}/info.php"
echo "  https://${SFTP_HOST}/check.php"
echo
echo "  Delete afterwards:"
echo "  lftp -u ${SFTP_USER} sftp://${SFTP_HOST} -e \"set sftp:connect-program 'ssh -a -x'; rm info.php; rm check.php; quit\""
