# Moving Sepia

How to move memory from one Sepia instance to another, and how to restore it after a loss. The same steps are the restore drill: an export that has never been imported is a hope, not a backup.

The contract behind this runbook is D21 in `plan/apps/decisions.md`, with the exact shapes in `plan/apps/architecture.md`.

## What moves

An export bundle carries the whole graph, not just the prose:

- Namespaces, with their ids and names.
- Entities, with their ids and namespace ids.
- Memories, with their ids, metadata and entity links (`entity_ids`).
- Relations, with their ids, source and target ids.

Ids are preserved, so a relation still points at the same entity after the move, and a memory still points at the same entities.

## Before you start

- Confirm both servers answer: `curl -fsS "$SEPIA_URL/api/wake"`.
- Confirm the key works: `curl -fsS "$SEPIA_URL/api/me" -H "Authorization: Bearer $SEPIA_API_KEY"`.
- Check the target's `apiVersion` and `capabilities` from `/api/wake`. Import needs a server that advertises the export/import capability.
- Treat an export like a credential. It is plaintext memory content: put it on an encrypted disk, not in the repo, a chat or a shared folder.
- Archived memories are included in every export on purpose. A restore must not turn them back into active rows.

## Export from the source instance

Dashboard: open the Data controls page and choose Export JSON, or Export NDJSON for a large store.

API:

```sh
export SEPIA_URL="https://your-instance.example"
read -rsp "Sepia API key: " SEPIA_API_KEY
export SEPIA_API_KEY

curl -fsS "$SEPIA_URL/api/export?format=json" \
  -H "Authorization: Bearer $SEPIA_API_KEY" \
  -o "sepia-export-$(date +%Y%m%d).json"
```

For a large store use the streamed form:

```sh
curl -fsS "$SEPIA_URL/api/export?format=ndjson" \
  -H "Authorization: Bearer $SEPIA_API_KEY" \
  -o "sepia-export-$(date +%Y%m%d).ndjson"
```

CLI: `sepia export [--out file] [--format json|ndjson]` ships with the CLI app. Until you have it, use the dashboard or `curl`.

Check the result before moving it:

```sh
jq '{exportedAt, truncated, counts}' sepia-export-20261222.json
```

`truncated` must be `false`. The export caps at 100,000 rows per collection, so a truncated file is not a complete backup: do not import it, raise the export cap in the server, and export again.

## Import into the target instance

Point the same variables at the target, then choose a mode.

```sh
export SEPIA_URL="https://your-new-instance.example"
read -rsp "Target API key: " SEPIA_API_KEY
export SEPIA_API_KEY

curl -fsS -X POST "$SEPIA_URL/api/import?mode=skip" \
  -H "Authorization: Bearer $SEPIA_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @sepia-export-20261222.json
```

NDJSON uses the same endpoint with `Content-Type: application/x-ndjson` and the `.ndjson` file.

| Mode | When an id already exists | Use when |
| --- | --- | --- |
| `skip` (default) | Keep the target row, count it skipped | First import, or you never want to overwrite |
| `replace` | Overwrite the target row from the bundle, count it replaced | Re-running after a wrong or partial import, or restoring onto a dirty instance |
| `fail` | Abort with `409 already_exists` naming the row. Rows written before it stay | You want the first collision surfaced before more changes |

The response is `ImportResult`:

```json
{
  "namespaces": { "created": 3, "existing": 0 },
  "entities": { "inserted": 42, "replaced": 0, "skipped": 0 },
  "memories": { "inserted": 380, "replaced": 0, "skipped": 2 },
  "relations": { "inserted": 57, "replaced": 0, "skipped": 0 },
  "links": { "inserted": 210 },
  "remapped": 0
}
```

## Verify the move

1. Compare counts. For each kind, `inserted` plus `skipped` (plus `replaced` on a re-run) should equal the export's `counts`, and `remapped` should be 0 on a clean target.
2. Spot check one entity's relations:

   ```sh
   curl -fsS "$SEPIA_URL/api/relations?entity_id=<entity id>" \
     -H "Authorization: Bearer $SEPIA_API_KEY" | jq 'length'
   ```

3. Re-export from the target:

   ```sh
   curl -fsS "$SEPIA_URL/api/export?format=json" \
     -H "Authorization: Bearer $SEPIA_API_KEY" \
     -o target.json
   ```

4. Spot check one memory's entity links on both files:

   ```sh
   jq '.memories[] | select(.id == "<memory id>") | .entity_ids' sepia-export-20261222.json
   jq '.memories[] | select(.id == "<memory id>") | .entity_ids' target.json
   ```

5. Diff the ids:

   ```sh
   jq -S '[.memories[].id] | sort' sepia-export-20261222.json > source.ids
   jq -S '[.memories[].id] | sort' target.json > target.ids
   diff source.ids target.ids
   ```

   An empty diff, plus equal counts, plus the two spot checks, is the round-trip evidence.

## Conflict handling

- A first import into an empty instance should report zero skipped and zero replaced.
- If you re-run an import, `skip` is a no-op for rows that already exist. Use `replace` when the bundle is newer than the target.
- `replace` overwrites by id. It does not delete rows that exist only in the target. For an exact mirror, import into a clean instance.
- `fail` is not a rollback. It stops at the first collision, and the rows before it are already written. Read the row in the `409`, then finish with `skip` or `replace`.
- On a shared instance, an incoming id that already belongs to another account is re-keyed and counted in `remapped`. Verify those rows by content and links, not by id.
- Never edit ids in the export by hand. Re-import the same bundle with a different mode instead.

## Backup and restore checklist

- Export on a schedule: weekly, and before every server upgrade or move.
- Keep two copies: one on an encrypted disk you control, one off site.
- Name files with the date and the instance, for example `sepia-export-fly-20261222.json`.
- Check `truncated: false` on every export you keep.
- Run a restore drill into a scratch instance once a quarter.
- Record the counts before and after the drill in a backup log.
- Never store the export next to the API key.
- Delete old exports on a retention you chose.

## Restore drill

1. Start a clean Sepia instance, or use a scratch instance you can throw away.
2. Point `SEPIA_URL` at it and set `SEPIA_API_KEY`.
3. Import with `mode=skip`.
4. Verify the counts and the two spot checks above.
5. Point the dashboard at it, open one memory and confirm its entity links and relations.
6. Write down the date, the export name, the counts and the result.

A drill that passes is evidence. A drill that has never run is an assumption.

## What an export contains

Full memory text, entity summaries, relation names, conversation digests, timestamps and ids. Secret masking runs on write, so a row saved before masking may still hold a secret. Review an export before you share it, and delete it when you no longer need it.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `401` | Wrong or expired key | Use a key for that instance |
| `404` on export or import | Older server without the endpoint | Upgrade the server, or check `/api/wake` capabilities |
| `409 already_exists` | Collision with `mode=fail` | Choose `skip` or `replace`; rows before the collision stay |
| `400` invalid bundle | Edited or partial file | Re-export, do not edit ids |
| Count mismatch | Rows skipped, or a partial export | Read `ImportResult`, then re-run with `replace` on a scratch instance |
| `truncated` set | The 100,000 per-collection cap was hit | Raise the export cap in the server and export again |
| Connection reset during NDJSON import | Large body over a flaky link | Retry the same file with `skip`; rows already imported are skipped |
