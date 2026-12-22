---
name: fieldsheet
description: "Catch up on an AI-assisted repository fast\: read the deterministic Fieldsheet digest, build the offline briefing, or query the fieldsheet MCP read tools. Use when asked where a repo is at, what changed, what is next, or to refresh the brief."
---

# Fieldsheet: read and orient

Fieldsheet builds a local, offline briefing of one repo: a visual page, a short digest and a JSON document with derived facts and authored notes. This skill is the read path. Use `fieldsheet-author` to change the document.

## Use it when

- Someone asks where a repo stands, what changed, what is next, what needs a decision, or how the parts fit together.
- You need a specific fact from the document: an area, a file, a symbol, a flow, the task list or the architecture ladder.
- You want to refresh the page before reading it.

## Do not use it for

- Editing the brief, adding flows or diagrams, or writing notes: that is `fieldsheet-author`.
- Live agent activity, plan-file edits, or general code changes.

## Read in this order

1. `fieldsheet digest` in the repo (or `fieldsheet digest <path>`) gives the cheap orientation: state with freshness, areas, architecture, flows, imports and recent work.
2. With MCP configured, `fieldsheet_read` action `overview` returns the same facts with ids and the current `rev`; `architecture` returns the layer ladder and derived Mermaid; `area`, `file`, `symbols`, `search`, `flow`, `tasks` and `history` go deeper without dumping the repo.
3. `fieldsheet build <path>` refreshes the three outputs and prints where `brief.html` is. Offer `fieldsheet open` only if asked.
4. Only after that, open source files for the one thing the question still needs.

## Report honestly

- Give the plan status with its source and date. If there is a freshness line, repeat the lag; never present the plan as current truth.
- "No task list found" means progress is unknown, never 0%.
- A commit touching a file does not prove a task shipped.
- Area and edge findings are static-scan facts, not a full dependency graph; unresolved imports are listed in the limits.
- Authored text is a note, not a fact. Say so when quoting it.
- Never say the page was opened in a browser unless you did that.

## Never

- Edit `.fieldsheet/fieldsheet.json`, `plan/` or `AGENTS.md` from this skill.
- Paste the whole digest when one paragraph answers.
- Send repo content anywhere.
