#!/usr/bin/env bash
# Why: Cypress regenerates CypressExtension on interactive launch, but stale copies
# are sometimes left read-only (dr-xr-xr-x), so the unlink fails with EACCES.
# Clearing the regenerable cache before `cypress open` avoids that.
#
# Why it's safe: the target is a fixed, absolute path under $HOME (no user input,
# no cd/relative paths) and is skipped if it doesn't exist; set -u aborts on an
# unset $HOME. find only matches dirs named exactly CypressExtension within that
# subtree (-type d ignores symlinks, so there's no symlink escape), and -print0 +
# read -d '' handle odd names. Worst case it removes Cypress's own caches, which
# Cypress recreates on the next run.
set -euo pipefail

CYPRESS_BROWSERS="${HOME}/.config/Cypress/cy/production/browsers"
if [[ ! -d "${CYPRESS_BROWSERS}" ]]; then
  exit 0
fi

find "${CYPRESS_BROWSERS}" -type d -name CypressExtension -print0 2>/dev/null |
  while IFS= read -r -d '' dir; do
    chmod -R u+w "${dir}" 2>/dev/null || true
    rm -rf "${dir}"
  done
