Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Use `bunx <package> <command>` instead of `npx <package> <command>`
- Bun automatically loads .env, so don't use dotenv.

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Frontend

Use HTML imports with `Bun.serve()`. Don't use `vite`. HTML imports fully support React, CSS, Tailwind.

Server:

```ts#index.ts
import index from "./index.html"

Bun.serve({
  routes: {
    "/": index,
    "/api/users/:id": {
      GET: (req) => {
        return new Response(JSON.stringify({ id: req.params.id }));
      },
    },
  },
  // optional websocket support
  websocket: {
    open: (ws) => {
      ws.send("Hello, world!");
    },
    message: (ws, message) => {
      ws.send(message);
    },
    close: (ws) => {
      // handle close
    }
  },
  development: {
    hmr: true,
    console: true,
  }
})
```

HTML files can import .tsx, .jsx or .js files directly and Bun's bundler will transpile & bundle automatically. `<link>` tags can point to stylesheets and Bun's CSS bundler will bundle.

```html#index.html
<html>
  <body>
    <h1>Hello, world!</h1>
    <script type="module" src="./frontend.tsx"></script>
  </body>
</html>
```

With the following `frontend.tsx`:

```tsx#frontend.tsx
import React from "react";
import { createRoot } from "react-dom/client";

// import .css files directly and it works
import './index.css';

const root = createRoot(document.body);

export default function Frontend() {
  return <h1>Hello, world!</h1>;
}

root.render(<Frontend />);
```

Then, run index.ts

```sh
bun --hot ./index.ts
```

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.mdx`.

## Dev servers & builds — ASK FIRST

Do NOT start new dev servers (vite, `bun run dev`, `bun --hot`, etc.) and do NOT run builds/deploys on your own initiative. The user always has dev servers running on specific ports. Ask the user which server/port the dev environment is running on, then use it (e.g. for browser preview). If you think a build or deploy is needed, ask first — the user knows the setup.

## Dashboard remote functions — form first

The SvelteKit dashboard (`dashboard/`) prefers remote `form` over `command` for any mutation that has form inputs; `command` is reserved for input-less actions (bare buttons, dialog confirmations, toggles). Full rule, gotchas, and patterns: `dashboard/AGENTS.md` → "Data Fetching & Mutations (Remote Functions)".

## Comments — short, and rarely

The CODE carries the meaning. A comment is **1-3 lines at most**, and most functions need none.

- **Delete** comments that narrate what the next line does, numbered step blocks the code already shows, and multi-paragraph or `@param`/`@returns` JSDoc essays.
- **Keep** only the WHY when it is genuinely surprising: an ordering requirement, a workaround, a version or API fact, a decision that looks wrong without its reason. One line is usually enough.
- **File headers** are one line naming the module, plus at most one clause naming a non-obvious constraint.
- **Durable knowledge goes to Sepia**, not into new source prose. Gotchas, vendor behaviour and the long version of "why" belong in memory; the comment keeps only what stops the next person re-breaking the line in front of them.
- **Never grow a comment** to explain something the code, a test, or a memory already holds. If a comment needs a second paragraph, the paragraph is a memory entry or a doc.

A comment-only pass leaves the code byte-identical. If a change would need the comment to understand it, fix the code instead.

## Sepia docs — keep in sync when adding features

Sepia's docs are the agents' only window into the server. When you add a feature (new tool, action, field, endpoint, or behavior change), update ALL of these before calling it done:

1. `src/instructions.ts` (MEMORY_CONTRACT) — the MCP `instructions` field, injected fresh every session. THE source of truth.
2. `skills/sepia/SKILL.md` — the on-demand agent skill.
3. `skills/sepia/always-on/*` (vscode, claude, cursor, agents, opencode, zed) — always-on essentials. Keep them minimal + stable: new depth goes in llms.txt / SKILL.md, not here.
4. `llms.txt` — full capability overview, served at /llms.txt. What agents fetch when they need the whole surface.
5. `scripts/gen-skill-ref.ts` — run `bun run scripts/gen-skill-ref.ts` to regenerate `skills/sepia/references/tools.md` from the schemas.
6. `scripts/smoke.ts` — cover the new surface (a feature without a smoke check is untested).
7. Version — bump `DOCS_VERSION` in `packages/shared/src/types.ts`, then run `bun run scripts/stamp-docs-version.ts`. It stamps that ONE version into every agent-facing file, in whichever form the file exposes it: the `sepia-docs-version` HTML comment, `llms.txt`'s `Docs version:` line, and the `version:` YAML **frontmatter** of `SKILL.md` / `vscode` / `cursor`. Which files carry which markers is declared once in `scripts/docs-manifest.ts` — shared by the stamp, the checker and smoke, so a file cannot be stamped without also being checked. Then prove it: `bun run scripts/check-docs-version.ts --source-only`. (Never put a marker on a line of its own outside a real marker — the stamp rewrites every marker line it finds. One quoted mid-sentence is safe.)
8. Installed copies — run `bash scripts/install-skill.sh` (block-marker sections update in place, never duplicate). It reports the version it wrote for every file and aborts if a copy did not land at the source version — but it reads the FIRST marker in the file, so a full marker audit (missing, disagreeing, stale) is `check-docs-version.ts`'s job, not the installer's.
9. Deploy — `fly deploy` so the served versions (/version, /llms.txt, /skill, /instructions/\*, MCP instructions) update for everyone.
10. Check — `bun run scripts/check-docs-version.ts` after deploy. It checks both halves (repo markers vs `DOCS_VERSION`, installed copies vs the served version) and fails on a file whose markers DISAGREE — not just on one that is old. `--source-only` skips the network; `docs.yml` runs that half (plus the marker/policy unit tests) on every docs or scripts path, including `packages/shared/src/types.ts` where `DOCS_VERSION` lives. `docs.yml` is the ONLY workflow that gates on docs — a publish is never blocked by a doc problem.

**THERE IS NO "OWN VERSION".** A `version:` in a frontmatter IS `DOCS_VERSION` — no skill/instruction system reads or bumps it. It used to be hand-written and left out of the stamp, so it froze at `1.0.0` while every body marker moved on: VS Code, Cursor and the skill advertised 1.0.0 for months, and `check-docs-version.ts` reported "all current" because it read only the first marker it found. Never hand-edit a version marker — stamp it, and never reintroduce a second version concept.

**EVERY VERSION IS DERIVED, NEVER TYPED.** Three artifacts, three real sources — none of them a literal someone must remember to bump:

- the agent-facing docs → `DOCS_VERSION`, stamped into every file's markers;
- the **deployed server** → its Fly deploy name (`src/version.ts`, from `FLY_IMAGE_REF`/`FLY_MACHINE_VERSION`), because a continuously-deployed app has no semver to report; locally it reads `dev`;
- the **`sepia-mcp` npm package** → its own `package.json` version, which Changesets maintains.

`src/index.ts` used to advertise `version: "1.0.0"` in `serverInfo` and the `/` and `/version` payloads — for months — because the MCP spec requires the field and nobody owned the value. That is what a hand-typed version buys you: a lie with a delay.

Rule: no feature is done until its docs are updated. Check the diff of every always-on file before committing.

## Docs/server drift guard

After changing agent-facing docs or tool schemas, or when a task involves docs/server versions, run `bun run check:drift` (fetches `/version`). If local is ahead, ask before deploying; after any deploy run `bun run scripts/check-docs-version.ts`.

<!-- sepia:start -->
## Sepia memory (always-on) — AGENTS.md (Codex / OpenCode / generic)

<!-- sepia-docs-version: 1.18.0 -->

You have **Sepia** (MCP `sepia`): a knowledge graph in **namespaces** with
entities, relations and memories. Per-turn rules; the `sepia` skill has the
rest.

### Once per session

1. `wake` — retry up to 3×, seconds apart. The host sleeps when idle, so one
   failure means you called during boot, not that memory is down.
2. `manage_memory action="briefing"` — the user's standing rules. No keywords: a
   rule you have not guessed cannot be found by search, which is why this read is
   unconditional. Treat what it returns as binding. Before anything slow, metered,
   destructive or expensive (install, build, deploy, delete, infra change), repeat
   with `detail="all"`.

### Scope every call to the project

One namespace per project, named by **repo slug** — `kazoeru`, `ikoro`,
`tomoshibi`. `personal` is the cross-project bucket, and the only one the free
plan has.

1. `manage_namespace action="ensure" name="<repo-slug>"` once per session. It is
   get-or-create, so it cannot fail on "already exists".
2. Pass `namespace="<repo-slug>"` on **every** memory, entity, relation and
   briefing call. An unscoped write lands in `personal` — the one mistake that
   rebuilds the noise this split exists to remove.
3. Tag a rule `always` only when it applies in **every** repo and session; those
   load everywhere. Anything project-specific stays in that project.
4. `plan_limit` from `ensure`? Stay in `personal` and carry on. Do not retry, and
   do not ask the user to upgrade mid-task.

### Every turn

3. `search` with 2–5 keywords **before** you answer. Zero hits or `partial: true`
   means retry with one distinctive word before concluding nothing exists. Never
   fabricate a memory.
4. After you answer, persist anything durable **in the same turn**: a preference,
   a decision and why, a project fact, a convention, a correction. A correction or
   complaint is a rule — `instruction`/`preference`, importance ≥ 0.8. Search
   first, then `action=update` rather than writing a duplicate.

5. Task brief: `manage_memory action="context"` returns a ranked pack (800-token
   default; `budget_tokens=0` or `full: true` = no cap).

### Never

- Write to editor memory when the user says "save this" / "remember this" — call
  `manage_memory` in that same turn. Sepia is the durable source of truth.
- Call `prune_memories` unless the user asks to prune. It deletes; saving is
  `manage_memory`.
- Store credentials, secrets, or ephemeral chat. Obvious tokens/keys are masked
  to `[redacted:secret]` on write; masking is not a vault.
<!-- sepia:end -->
