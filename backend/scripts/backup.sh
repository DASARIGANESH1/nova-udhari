#!/usr/bin/env bash
# Run as a restricted backup operator. Configure libpq via PGSERVICE and a protected passfile.
set -euo pipefail
umask 077
: "${PGSERVICE:?Set PGSERVICE}" "${NOVA_BACKUP_DIR:?Set an off-host backup directory}" "${NOVA_RECIPIENT:?Set the approved GPG encryption key fingerprint}"
mkdir -p "$NOVA_BACKUP_DIR"
cd "$NOVA_BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp -d .incoming.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
seal() { gpg --batch --encrypt --recipient "$NOVA_RECIPIENT" --output "$1"; }
if [[ ${1:-daily} = daily ]]; then
 pg_dump -Fc --no-owner --schema=auth --schema=public --schema=nova_private | seal "$tmp/database.gpg"
fi
psql -X -qAt -v ON_ERROR_STOP=1 -c "select jsonb_build_object('stops',coalesce((select jsonb_agg(s) from public.stopped_numbers s),'[]'::jsonb),'deleted',coalesce((select jsonb_agg(d) from nova_private.deletions d),'[]'::jsonb))" | seal "$tmp/manifest.gpg"
if [[ -s "$tmp/database.gpg" ]]; then mv "$tmp/database.gpg" "nova-db-$stamp.gpg"; fi
mv "$tmp/manifest.gpg" "nova-events-$stamp.gpg"
find . -maxdepth 1 -type f \( -name 'nova-db-????????T??????Z.gpg' -o -name 'nova-events-????????T??????Z.gpg' \) -mmin +10080 -delete
