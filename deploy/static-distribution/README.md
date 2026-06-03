# Static distribution (no Docker on server)

For shared Apache/PHP hosts (e.g. **ioos.de**) where you upload files via SFTP/rsync and **cannot** set OS environment variables or run Docker.

Build locally with Docker; deploy a flat `dist/` tree to the host document root.

## Quick start

```bash
cd deploy/static-distribution
cp .env.example .env
# edit .env — secrets, PUBLIC_BASE_URL, SMTP, …

chmod +x build-static-distribution.sh   # once
./build-static-distribution.sh            # writes ../../dist/
```

Upload (SFTP-only hosts such as IONOS — **rsync will not work**):

```bash
chmod +x upload-static-distribution.sh   # once
./upload-static-distribution.sh acc93071013@access805481137.webspace-data.io
```

Uses **lftp** `mirror -R --delete` with the same excludes as `rsync-excludes.txt` (protects `storage/`).

If your document root is not `/`, set `REMOTE_DIR`:

```bash
REMOTE_DIR=/html ./upload-static-distribution.sh user@host
```

On hosts that allow shell access, rsync also works:

```bash
rsync -avz --delete \
  --exclude-from=deploy/static-distribution/rsync-excludes.txt \
  dist/ user@your-host:~/public_html/
```

## What gets built

Single deploy root (typical `public_html/`):

| Path | Purpose |
|------|---------|
| `tutor/`, `enroll/`, `verify/` | Bun-built SPAs + `.htaccess` fallbacks |
| `index.php` | PHP API front controller (`/api/*`) |
| `vendor/`, `src/`, `db/` | PHP runtime (HTTP blocked via `.htaccess`) |
| `runtime-config/config.runtime.php` | Secrets baked from `.env` at build time (HTTP blocked) |
| `storage/` | SQLite database (`certs.sqlite`, HTTP blocked) |

Server-side configuration uses the generated **`config.runtime.php`** file — the standard pattern when the host does not inject environment variables. Real host env vars still override if present.

## Updating without losing data

`rsync-excludes.txt` skips `storage/` so SQLite survives `--delete` syncs. Rebuild from the same `.env` (or exclude `runtime-config/config.runtime.php` if you edit secrets on the server).

## Requirements on host

- PHP **8.4+** with **pdo_sqlite** and **sodium**
- Apache **mod_rewrite** enabled
- Document root = contents of `dist/`

Smoke test after upload: `GET /api/health` → JSON `{ "ok": true, … }`.

Full operator documentation: [`../README.md`](../README.md#static-shared-host-deployment-no-docker-on-server).
