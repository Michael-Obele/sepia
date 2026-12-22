---
name: fieldsheet-author
description: "Enrich the Fieldsheet briefing\: update the authored JSON through the fieldsheet MCP server with purpose, narrative, architecture layers, flows, Mermaid diagrams, per-file notes and highlights that cite real evidence. Use when asked to teach the brief about a repo, add or fix a flow or diagram, or refresh authored content."
---

# Fieldsheet: author the briefing

The document at `.fieldsheet/fieldsheet.json` has two halves: `derived` (scanner facts, never edited by you) and `authored` (meaning, yours to write). Write authored content only through the `fieldsheet` MCP server so it is validated, reference-checked, versioned and backed up.

## Before writing

1. `fieldsheet_read` action `schema`: note `rev`, `contentHash`, limits and valid roles.
2. `fieldsheet_read` action `overview`, plus `architecture`, `areas`, `area`, `file`, `flow` or `tasks` for the ids you will cite.
3. If code changed since the last build, `fieldsheet_refresh` action `scan` (dry run), show the diff, then `apply` with `expectedRev`.

## What to write

- `narrative` (max 1,200 chars): 2 to 4 factual sentences on what the repo is, where it stands, what is active and what needs a person. No quality adjectives, no invented relations, evidence ids included.
- `purpose` (280) and `headline` (140) only when the README or plan pitch is missing or poor.
- `architecture` (max 12 layers): read action `architecture` first. Each layer: id, title, summary (500), optional role, `areaIds` and `fileIds` from the real list, evidence, optional diagram id. `startHere` entries name stored files. Prefer 4 to 8 layers named for how the repo reads ("The lesson player"), not raw folders, and keep the derived order unless the repo clearly reads differently.
- `files` notes (max 400): after reading the file record, say what the file does and when to open it. 400 chars, optional role and up to 5 tags, evidence for anything over 80 chars. Never paste source.
- `flows` (max 24): 2 to 60 nodes, edges between existing node ids, `evidence` on real files/symbols/tasks/plan refs. Use files and symbols from `fieldsheet_read`; never invent them. 4 to 12 meaningful nodes beats a file dump. Set `entryNodeId` and a 2 to 4 layer `reveal.order`.
- `diagrams` (max 24): Mermaid 13 that works under strict security: no JavaScript callbacks, no HTML labels, no external images. Use `flowchart`, `sequenceDiagram`, `erDiagram`, `stateDiagram-v2` or `classDiagram`. Navigation only through `links`, mapping Mermaid node ids to existing area, file or flow ids.
- `highlights` (max 12), `needs` (max 20), area notes (240), milestone/task notes, `decisions` (max 30): every factual claim over 80 chars cites evidence.

## Every write

1. Use `fieldsheet_edit`: `patch` for small fields, `replace_section` for a whole list, `upsert_flow` or `delete_flow` for flows.
2. First with `dryRun: true` and read the summary or issues.
3. Fix issues by exact path and reason. Never retry the identical payload.
4. Apply with `expectedRev`, then `fieldsheet build --no-scan` (render) or `validate` and report the new rev and hash.
5. On `STALE_REV`: re-read schema and the section, redo the change on the new rev. Never overwrite blindly.
6. To undo a written mistake: `fieldsheet_edit` action `rollback` with the last good `toRev`; report both revs.

## Never

- Edit `derived`, `meta`, `rev`, `contentHash` or `schemaVersion`.
- Write outside `/authored/`.
- Put secrets, tokens, env values or personal data in the JSON.
- Rewrite plan files or source, or mark tasks done.
- Claim runtime behaviour the code does not back.
