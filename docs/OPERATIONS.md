# Security, backup and recovery

## Scope

The downloadable HTML and loopback server are review tools. Never give either real accounts or customer files. In the connected build, publish only the URL and public client key. Keep all privileged configuration in the function runtime. Verify the target environment's Auth URL allowlist, MFA, row policies, function permissions and mail delivery before use. Deactivate departing Staff immediately. Deleting an organisation removes workspace profiles and records. Separately retire the corresponding hosted Auth identities via the authorised provider workflow.

## Daily encrypted exports

The standalone demo intentionally forgets changes. For an isolated development database the supplied backend/scripts/backup.sh expects PostgreSQL client tools, an access-controlled libpq service and passfile, a trusted GPG public recipient fingerprint, and an encrypted off-host directory. Set PGSERVICE, NOVA_RECIPIENT and NOVA_BACKUP_DIR in the operator environment. No private key belongs in the app. The script creates a database archive and an encrypted STOP/deletion manifest. The manifest-only option skips the full dump. Seven-day expiry applies only to the dated Nova files. Example scheduler entries after configuring that environment follow.

```cron
15 1 * * * /opt/nova/backend/scripts/backup.sh daily
*/10 * * * * /opt/nova/backend/scripts/backup.sh manifest
```

These entries are examples. No external job was installed. Monitor exit codes, verify output freshness and off-host replication, and alert if an export is missing. Capture the latest manifest after changes and before planned recovery. Resolve any events after the last available manifest before allowing messaging. Use paid managed daily backups before real data. Target at most 24 hours of data loss and recovery within one working day. A measured local drill is not a hosted service guarantee.

## Recovery procedure

1. Isolate the destination from clients and disable outbound messaging. Record archive time, event cutoff and recovery start. Preserve the source. Use a separate compatible PostgreSQL instance with required roles and extensions. Never overwrite live infrastructure during a drill.
2. Restore with the approved provider procedure. For logical archives, use the operator key and stream decrypted data into pg_restore with exit-on-error. Review ownership, Auth schema compatibility and grants first. Reinstall function deployments, mail settings and secrets separately. Do not assume a database dump contains these.
3. While still isolated, run `update nova_private.recovery set locked=true` as the recovery operator. Verify that preview, copy and opening are blocked. Compare record counts, invoice paise, consent, promise and dispute history against the backup checkpoint.
4. Decrypt the latest trusted manifest only within the recovery process. Pass its JSON as the bound parameter to `select nova_private.reconcile($1::jsonb)` in a transaction. Confirm every later stopped number and deleted record, resolve any missing actor or uncovered interval, and roll back if validation fails. Keep the lock set. Never put the manifest in ordinary logs.
5. Recheck Auth sign-in, Admin MFA, both organisations, all RLS policies and the application functions. Verify totals after expected deletions. Only after verification may the operator run `update nova_private.recovery set locked=false` and reconnect the application. Record duration, losses and outstanding issues.

## Recorded local drill

Run the isolated harness in README. It uses an AES-GCM encrypted physical checkpoint of its own stopped disposable PostgreSQL instance, rather than the operator's GPG logical export. It encrypts a later STOP and customer deletion separately and restores into a new directory. The temporary key and database disappear at teardown. The operator script was shell syntax checked only. Test the chosen hosted backup pipeline independently before use.
