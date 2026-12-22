# Sepia: data flow, storage, and what to fix

Status: draft for review. Written 2026-11-24 after the `ai-plans` session where two tool calls misbehaved.
Scope: how a request becomes a row, how a row becomes a search hit, what ages and what does not, and a proposal for self-aging memory.

Everything marked **verified** was read in source during this pass. Everything marked **inferred** was traced but not reproduced. Nothing here has been run against production.

## Contents

1. [System map](#1-system-map)
2. [Request lifecycle](#2-request-lifecycle)
3. [Tool to handler to storage map](#3-tool-to-handler-to-storage-map)
4. [Data model](#4-data-model)
5. [Write paths](#5-write-paths)
6. [Read paths](#6-read-paths)
7. [Memory lifecycle today](#7-memory-lifecycle-today)
8. [Incident: the two failing calls](#8-incident-the-two-failing-calls)
9. [Gaps and inefficiencies found](#9-gaps-and-inefficiencies-found)
10. [Proposal: self-aging memory](#10-proposal-self-aging-memory)
11. [Architecture candidates](#11-architecture-candidates)
12. [Decision map](#12-decision-map)
13. [Rollout plan](#13-rollout-plan)

---

## 1. System map

One Bun process serves everything. The database is Postgres on Neon, reached over HTTP. The MCP, REST and dashboard paths share one data layer, `@sepia/shared`.

```mermaid
flowchart LR
  subgraph clients["Clients"]
    A["AI clients: VS Code, Claude, Cursor, Codex"]
    B["sepia-mcp stdio proxy (npm package)"]
    C["Dashboard (SvelteKit)"]
  end

  subgraph fly["Fly.io: one Bun process, scales to zero"]
    R["Bun.serve router (src/index.ts)"]
    O["OAuth 2.1 (src/oauth.ts)"]
    AU["Better Auth + API keys (src/auth.ts)"]
    M["MCP: tmcp HttpTransport at /mcp (POST only)"]
    API["REST API (src/api.ts)"]
    T["Tool handlers (src/tools/*.ts)"]
    S["@sepia/shared: db/lib/*, schemas, types"]
  end

  subgraph neon["Neon Postgres"]
    DB[("users, namespaces, entities, relations, memories, links, telemetry, oauth")]
  end

  A -->|"Bearer token"| R
  B -->|"REST + API key"| API
  C -->|"session cookie, shared lib"| S
  R --> O
  R --> AU
  R --> M
  R --> API
  M --> T
  T --> S
  API --> S
  S -->|"Drizzle, neon-http, db.batch for atomic writes"| DB
```

Notes:

- `/mcp` accepts OAuth tokens or API keys. Dashboard browser sessions are rejected there on purpose.
- SSE is disabled so the machine can scale to zero. That is why there is no scheduler (see section 9).
- There are no embeddings. Search is trigram `ILIKE` plus Postgres tsvector BM25.

---

## 2. Request lifecycle

The happy path and the path that produced `-32603`.

```mermaid
sequenceDiagram
  autonumber
  participant Client as MCP client
  participant Router as Bun.serve
  participant Auth as requireAuth + rateLimit
  participant Tmcp as tmcp server
  participant Safe as safe() wrapper
  participant Handler as tool handler
  participant Lib as shared db/lib
  participant PG as Neon Postgres

  Client->>Router: POST /mcp tools/call
  Router->>Auth: Bearer token
  Auth-->>Router: user (tenant boundary)
  Router->>Tmcp: transport.respond(request, user)
  Tmcp->>Tmcp: valibot validate args (looseObject)
  alt args invalid
    Tmcp-->>Client: isError "Invalid arguments for tool"
  else args valid
    Tmcp->>Safe: run handler
    Safe->>Handler: switch on args.action
    Handler->>Lib: createMemory, queryMemories, ...
    Lib->>PG: SQL (db.batch for multi-write)
    PG-->>Lib: rows
    Lib-->>Handler: result object
    Handler-->>Safe: result
    Safe-->>Tmcp: tool.text(JSON.stringify(result))
    Tmcp->>Tmcp: v.parse(CallToolResultSchema, result) unguarded
    Tmcp-->>Client: content
  end
  Note over Handler,Tmcp: Handler returns undefined for an unhandled action. JSON.stringify(undefined) is undefined, so text is undefined, v.parse throws, client sees -32603.
```

Every handler also calls `recordTelemetrySafe` before the switch. It is fire and forget.

---

## 3. Tool to handler to storage map

```mermaid
flowchart TB
  subgraph tools["7 MCP tools (schemas in packages/shared/src/schemas.ts)"]
    W["wake"]
    N["manage_namespace"]
    E["manage_entity"]
    RL["manage_relation"]
    MM["manage_memory"]
    SE["search"]
    P["prune_memories"]
  end

  subgraph lib["packages/shared/src/db/lib"]
    ln["namespaces.ts"]
    le["entities.ts"]
    lr["relations.ts / graph.ts"]
    lm["memories.ts"]
    lc["conversations.ts"]
    ls["search.ts"]
    lp["prune.ts"]
    lq["plans.ts (quotas)"]
  end

  W -->|"select 1"| PG[("Postgres")]
  N -->|"create, list, get, delete"| ln
  N -. "ensure, update: schema yes, handler NO" .-> ln
  E --> le
  RL --> lr
  MM -->|"create, get, update, delete, query, briefing, batch_update"| lm
  MM -->|"ingest"| lc
  SE --> ls
  P --> lp
  ln --> lq
  lm --> lq
  ln --> PG
  le --> PG
  lr --> PG
  lm --> PG
  lc --> PG
  ls --> PG
  lp --> PG
```

The dotted edge is bug (a) in section 8. The schema advertises `ensure` and `update`. The server handler never implemented them. The npm stdio proxy did, so it works through the proxy and fails over HTTP MCP.

---

## 4. Data model

```mermaid
erDiagram
  USERS ||--o{ NAMESPACES : owns
  NAMESPACES ||--o{ MEMORIES : contains
  NAMESPACES ||--o{ ENTITIES : contains
  NAMESPACES ||--o{ RELATIONS : contains
  ENTITIES ||--o{ RELATIONS : source
  ENTITIES ||--o{ RELATIONS : target
  MEMORIES ||--o{ MEMORY_ENTITY_LINKS : has
  ENTITIES ||--o{ MEMORY_ENTITY_LINKS : has

  USERS {
    uuid id PK
    text email UK
    text plan "free or pro"
  }
  NAMESPACES {
    uuid id PK
    uuid owner_id FK
    text name "unique per owner"
    text description
  }
  MEMORIES {
    uuid id PK
    uuid namespace_id FK
    text content "1 to 4000 chars"
    text type "fact observation preference instruction"
    real importance "0 to 1, authored"
    text source "MCP client name"
    jsonb metadata "kind, title, conversation_id, status, source_ai"
    text_array tags "always, conversation, decision, ..."
    boolean archived "soft delete"
    timestamptz created_at
    timestamptz updated_at "only edits change it"
    tsvector content_tsv "generated, BM25"
  }
  ENTITIES {
    uuid id PK
    uuid namespace_id FK
    text name "unique per namespace"
    text type "person project tool concept repo"
    text summary
    real importance
    int access_count "bumped on getEntity only"
    text_array tags
    tsvector haystack_tsv "generated, BM25"
  }
  RELATIONS {
    uuid id PK
    uuid source_id FK
    uuid target_id FK
    text relation_type
    real weight "0 to 1"
  }
  MEMORY_ENTITY_LINKS {
    uuid memory_id FK
    uuid entity_id FK
  }
```

Missing from `memories` today: `last_accessed_at`, `access_count`, any vector column, any supersede pointer. `entities` and `relations` have no `archived` flag.

### Indexes that matter for the proposal

| Index                                                                                     | Serves                            | Constraint                                                          |
| ----------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------- |
| `idx_memories_active (namespace_id, importance DESC, updated_at DESC) WHERE NOT archived` | `query` and briefing ordering     | Ordering by a computed value cannot use it                          |
| `memories_content_bm25` (`lakebase_bm25`, b=0)                                            | BM25 engine                       | b=0 was measured, not assumed                                       |
| `idx_memories_content_trgm`, `idx_memories_metadata_trgm`                                 | default `coverage` engine         | The metadata expression must match `memMeta` in `search.ts` exactly |
| `idx_memories_tags` (GIN)                                                                 | `always` tag lookups, tag filters | None                                                                |

---

## 5. Write paths

### 5.1 `manage_memory create`

```mermaid
flowchart TD
  S(["manage_memory create"]) --> V["tmcp validates MemoryToolInput"]
  V --> D["MemoryInput.namespace default applied: 'personal'"]
  D --> H["handler passes args.memory only, top-level args.namespace never read"]
  H --> Q["assertMemoryQuota (counts archived rows too)"]
  Q --> NS["resolveNamespaceId (namespace_not_found if unknown)"]
  NS --> EL{"entity_ids given?"}
  EL -->|yes| EC["check entities exist in same namespace"]
  EL -->|no| TG
  EC --> TG["normalizeTags: lowercase, dashes, dedupe, max 10 x 32 chars"]
  TG --> RD["redactForeignAccounts"]
  RD --> B["db.batch: insert memory + insert links"]
  B --> RS["re-select with namespace name"]
  RS --> E(["return memory"])
  Q -. "over limit" .-> X1(["plan_limit"])
```

There is no create-time dedup and no embedding step. The row is searchable immediately because `content_tsv` is a generated column.

### 5.2 `ingest` (conversation handoff)

```mermaid
flowchart TD
  I(["ingest conversation"]) --> B["one db.batch"]
  B --> E1["find or create entities by name, normalise type"]
  B --> D1["digest memory: importance 0.85, tags topic + conversation, metadata kind=conversation"]
  B --> C1["decisions 0.7 tag decision"]
  B --> C2["preferences 0.7"]
  B --> C3["instructions 0.7"]
  B --> C4["open questions 0.6 tag open-question"]
  B --> C5["observations 0.5"]
  E1 --> OUT(["digest + constituents + entities, atomically"])
  D1 --> OUT
  C1 --> OUT
  C2 --> OUT
  C3 --> OUT
  C4 --> OUT
  C5 --> OUT
```

Same namespace default bug as create. No dedup against earlier digests with the same `conversation_id`. Quota check not confirmed here (**inferred**: `assertMemoryQuota` is not called).

### 5.3 `update` and `batch_update`

`update` builds a `sets` object from `content`, `type`, `importance`, `metadata` (replaces), `archived`, `tags` (replaces) and `namespace` (moves the row). `updated_at = now()` is always set. Moving a memory does not move its entity links. `batch_update` takes a `where` with at least one filter and a limit of at most 500.

`MemoryUpdateInput.namespace` has no default. That is why a move works and a create misfiles.

---

## 6. Read paths

### 6.1 Briefing (session start)

```mermaid
flowchart TD
  S(["manage_memory briefing"]) --> F["eligible: not archived AND (type instruction or preference, OR tag always)"]
  F --> O["order: always first, then importance DESC, then updated_at DESC, fetch max 500"]
  O --> DT{"detail"}
  DT -->|core| CORE["return rows tagged always, from EVERY namespace, budget ignored"]
  DT -->|all| ALL["core + tail of requested namespace, character budget, stop at first row that does not fit"]
  CORE --> CNT["counts: core, tail_scoped, tail_elsewhere, other_standing, omitted, truncated"]
  ALL --> CNT
  CNT --> OUT(["items compacted to 400 chars"])
```

Core has no budget. Every `always` rule loads in every session, forever, so the cost of a briefing only goes up.

### 6.2 Search

```mermaid
flowchart TD
  Q(["search q, namespace?, type?, tags?, limit<=25, min_terms?, engine?"]) --> EN{"engine"}
  EN -->|"coverage (default)"| COV["UNION ALL memories (not archived) + entities (no archived filter)"]
  EN -->|bm25| BM["content_tsv <@> to_bm25query"]
  BM -->|miss| COV
  COV --> SC["score = matched_terms x (20 x terms + 100) + 10 per whole-word match + 5 for verbatim phrase"]
  SC --> TB["ties: importance DESC, then updated_at DESC"]
  TB --> OUT(["snippet, matched_terms, partial flag, summary"])
  BM --> OUT
```

Importance and recency are tiebreakers only. Search writes nothing, so no access signal exists for any memory.

`query` and `search` also disagree on scope. `query` defaults to `personal` because the top-level `namespace` defaults to it. `search` omits the namespace and spans all of them.

---

## 7. Memory lifecycle today

```mermaid
stateDiagram-v2
  [*] --> Active: create or ingest
  Active --> Active: update (importance only changes if a caller writes it)
  Active --> Archived: update archived=true (manual)
  Active --> Archived: prune stale (importance < 0.3 AND updated_at > 90d AND not conversation)
  Active --> Archived: prune duplicate (exact lower+trim content match, loser archived)
  Archived --> Active: update archived=false
  Archived --> [*]: prune purge (archived AND updated_at > 30d), HARD DELETE
```

`prune_memories` is the only aging code. It runs only when a model calls it with `confirm:true`, or via `POST /api/prune-memories`. Nothing runs on a schedule.

### Gotchas in the current prune (verified in `prune.ts`)

| Behaviour                                           | Consequence                                                                                    |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| "Untouched" is `updated_at`; reads never refresh it | A memory read daily but never edited is archived after 90 days if importance is under 0.3      |
| Stale step does not exempt tag `always`             | A low-importance standing rule can be archived. Briefing then stops returning it               |
| Only the stale step skips `kind=conversation`       | An archived digest is hard-deleted 30 days later. Digests are meant to be handoff entry points |
| Duplicate step ignores type and tags                | Same text as a `decision` and as a `preference` collapses to one                               |
| Archived rows count toward `assertMemoryQuota`      | On free (1,000 cap) archived junk blocks new writes until purged                               |
| Importance never changes by itself                  | The comment "higher importance decays slower" in `types.ts` describes intent, not code         |

---

## 8. Incident: the two failing calls

From the session log. Both are server defects. The earlier diagnosis in that session said the first failure was a client handshake problem. That claim is **unverified**. Uptime of 5.5 days shows the process did not restart, nothing more.

```mermaid
sequenceDiagram
  autonumber
  participant AI as Agent
  participant Srv as Sepia /mcp
  participant NS as namespace.ts
  participant Mem as memory.ts

  AI->>Srv: wake
  Srv-->>AI: ok
  AI->>Srv: manage_namespace ensure name=ai-plans
  Srv->>NS: switch(args.action)
  NS-->>Srv: no case for ensure, returns undefined
  Srv-->>AI: -32603 Invalid type: Expected Object but received Object
  AI->>Srv: manage_memory create namespace=sepia memory={content...}
  Srv->>Mem: createMemory(args.memory)
  Note over Mem: memory.namespace was defaulted to personal by the schema. Top-level namespace never read.
  Mem-->>Srv: row stored in personal
  Srv-->>AI: ok, namespace personal echoed
  AI->>Srv: manage_memory update id=... update.namespace=sepia
  Srv-->>AI: row moved correctly
```

### Bug (a): `manage_namespace action="ensure"` returns -32603

|                     |                                                                                                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root cause          | `src/tools/namespace.ts` switches on `create`, `list`, `get`, `delete` only. Schema (`NamespaceToolInput`) also allows `ensure` and `update`. No `default`.                                                 |
| Failure chain       | handler returns `undefined`, `safe()` does `tool.text(JSON.stringify(undefined))`, tmcp's unguarded `v.parse(CallToolResultSchema, ...)` throws, JSON-RPC `-32603`                                          |
| Confidence          | High on the cause (switch read directly). The exact string "Expected Object but received Object" was not reproduced.                                                                                        |
| Why tests missed it | `scripts/__snapshots__/tool-schemas.json` guards schemas only, never handlers                                                                                                                               |
| Blast radius        | The contract tells every agent to call `ensure` once per session. Every HTTP MCP session starts with an error.                                                                                              |
| History             | Schema and the stdio proxy got `ensure`/`update` in `3366c3b` ("project scopes"). The server handler was missed.                                                                                            |
| Fix                 | Add `ensure` (calls `ensureNamespace`, returns `{namespace, created}`) and `update` (`updateNamespace`). Add an exhaustiveness check so a missing case fails the build. Make `safe()` throw on `undefined`. |

### Bug (b): `manage_memory create` ignores top-level `namespace`

|                    |                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root cause         | `MemoryInput.namespace` is `v.optional(v.string(), DEFAULT_NAMESPACE)`, so valibot fills `"personal"` before the handler runs. The `create` case passes `args.memory` and never reads `args.namespace`. |
| Why it is silent   | `namespace` is a declared key, so `safe()` does not list it under `ignored_args`. The description for the top-level field says "query: namespace filter", which teaches agents it is not for create.    |
| Same bug elsewhere | `ingest` (`ConversationInput.namespace` default).                                                                                                                                                       |
| Related footgun    | `query` with no namespace silently scopes to `personal`. `search` spans all.                                                                                                                            |
| Fix                | Remove the defaults from the nested inputs. Resolve scope in one place (section 11, candidate B). If top-level and nested namespace disagree, return an error.                                          |

---

## 9. Gaps and inefficiencies found

| #   | Finding                                                        | Evidence                               | Severity                                |
| --- | -------------------------------------------------------------- | -------------------------------------- | --------------------------------------- |
| 1   | `ensure`/`update` unimplemented on HTTP MCP                    | Bug (a)                                | High, hits every session                |
| 2   | Top-level namespace dropped on `create` and `ingest`           | Bug (b)                                | High, silent data misfile               |
| 3   | No automatic aging. Importance is static                       | No cron, no decay, no `last_accessed`  | High for the stated goal                |
| 4   | No access tracking on memories                                 | `access_count` exists on entities only | High for the stated goal                |
| 5   | Prune can archive `always` rules and hard-delete digests       | `prune.ts`                             | High, data loss                         |
| 6   | Core briefing is unbounded                                     | `detail:core` ignores budget           | Medium, grows forever                   |
| 7   | Archived rows consume plan quota                               | `assertMemoryQuota` counts all         | Medium                                  |
| 8   | `ingest` may bypass the memory quota                           | **inferred**                           | Medium, verify                          |
| 9   | No create-time dedup. Only exact-text dedup, only inside prune | `createMemory`                         | Medium                                  |
| 10  | Entities and relations never age                               | No archived flag, `weight` static      | Medium                                  |
| 11  | Semantics split across `type`, `tags` and `metadata.kind`      | `always`, `conversation`, `kind`       | Medium, no index on `metadata->>'kind'` |
| 12  | Search ignores importance except as a tiebreaker               | `search.ts`                            | Medium                                  |
| 13  | Schema description lies about top-level `namespace`            | "query: namespace filter"              | Low, but causes bug (b)                 |
| 14  | tmcp parse is unguarded, so any handler bug becomes `-32603`   | `tmcp/src/index.js`                    | Medium                                  |

---

## 10. Proposal: self-aging memory

### 10.1 Principle

Do not rewrite `importance` on a timer. Keep it as the **authored** value ("how much did a person or agent say this matters"). Derive **effective importance** from it at read time. Reasons:

- There is no scheduler. Fly scales to zero. A decay job has nowhere to run.
- A stored, mutated importance loses the author's intent. Undoing a bad decay is impossible.
- A derived value can change formula without a migration.

### 10.2 Effective importance

```
age_days   = days since greatest(updated_at, last_accessed_at)
effective  = importance x 0.5 ^ (age_days / half_life_days(class))
```

| Class        | Selector                                                            | Half-life | Auto-archive when effective is below |
| ------------ | ------------------------------------------------------------------- | --------- | ------------------------------------ |
| pinned       | tag `always`, or instruction/preference with importance 0.8 or more | none      | never                                |
| handoff      | `metadata.kind = conversation`, status active or paused             | none      | never                                |
| handoff done | same, status done                                                   | 90 d      | 0.15                                 |
| durable      | other preference/instruction                                        | 365 d     | 0.15                                 |
| project      | fact                                                                | 180 d     | 0.15                                 |
| episodic     | observation                                                         | 45 d      | 0.15                                 |
| transient    | importance 0.2 or less                                              | 7 d       | 0.10                                 |

These numbers are starting guesses. They need tuning against real data (decision D4).

Worked example. An observation at importance 0.5 that nobody reads: day 0 is 0.50, day 45 is 0.25, day 90 is 0.125, below 0.15, so it is archived. If it is read on day 40, the clock restarts and it lives another 45 days. A fact at 0.7 survives about 180 days of silence before dropping to 0.35, and about 260 before it is archived.

### 10.3 What counts as a touch

```mermaid
flowchart TD
  A["Event"] --> G{"which?"}
  G -->|"get by id"| T["touch: last_accessed_at = now, access_count + 1"]
  G -->|"update"| U["touch via updated_at (already happens)"]
  G -->|"search: top 3 hits only"| T
  G -->|"briefing core"| N["no touch: pinned already, and reading everything would stop all decay"]
  G -->|"briefing tail, query list"| N
  T --> TH{"touched within the last hour?"}
  TH -->|yes| SKIP["skip write"]
  TH -->|no| W["fire-and-forget UPDATE, same pattern as recordTelemetrySafe"]
```

A read that writes is a cost on the hot path. It must be throttled and non-blocking. This is decision D2.

### 10.4 Lazy sweep, no scheduler

`purgeExpiredTelemetry` already runs on read, throttled per account, for the same reason. Reuse the pattern.

```mermaid
flowchart LR
  B(["briefing call"]) --> TH{"last sweep for this owner older than 24h?"}
  TH -->|no| R["return briefing"]
  TH -->|yes| SW["sweep: archive rows with effective below threshold (reversible)"]
  SW --> R
  PM(["prune_memories confirm:true"]) --> HD["hard purge of rows archived over 30d (irreversible, stays explicit)"]
```

Soft archive happens automatically. Hard delete stays behind `confirm:true`. Decision D3.

### 10.5 Memory lifecycle after the change

```mermaid
stateDiagram-v2
  [*] --> Active: create or ingest
  Active --> Active: touch (get, top search hits) resets the clock
  Active --> Fading: effective below 0.3
  Fading --> Active: touch or update
  Fading --> Archived: effective below threshold (lazy sweep)
  Active --> Pinned: tag always or instruction/preference at 0.8 or more
  Pinned --> Pinned: never decays, never archived by the sweep
  Archived --> Active: update archived=false, or restore on get
  Archived --> Purged: prune_memories confirm:true AND archived over 30d
  Purged --> [*]
```

`Fading` is not a stored state. It is a computed label that `query` and the dashboard can surface ("these are about to archive, touch to keep").

### 10.6 Schema changes

```mermaid
erDiagram
  MEMORIES {
    uuid id PK
    real importance "authored, unchanged"
    timestamptz last_accessed_at "NEW, nullable"
    int access_count "NEW, default 0"
    uuid superseded_by "NEW, nullable, self FK"
    text kind "NEW, promoted from metadata.kind"
  }
```

| Column                             | Why                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `last_accessed_at`, `access_count` | The decay clock and reinforcement signal. Mirrors what `entities.access_count` already does.                                               |
| `superseded_by`                    | Lets a newer memory retire an older one without deleting it. Briefing and search skip superseded rows. Fixes contradicting standing rules. |
| `kind`                             | `metadata->>'kind'` is read by prune with no index and no constraint. A real column can carry a CHECK and an index.                        |

### 10.7 Where the computation lives

| Option                         | How                                                                                                                                              | For                                                                                                                         | Against                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **A. Read-time (recommended)** | SQL expression or function. Fetch the existing top-N by stored importance (briefing already fetches 500), re-rank by effective importance in app | No write amplification, no staleness, formula changes need no migration, `idx_memories_active` still serves candidate fetch | Cannot index the computed ordering. Fine at current sizes (free cap is 1,000 rows)        |
| B. Materialised                | Lazy sweep writes `rank_importance` and indexes it                                                                                               | Index-ordered reads                                                                                                         | A full-table UPDATE per owner per day. Stale by up to 24 hours. Pro cap is 1,000,000 rows |

### 10.8 Fixes to prune that ship regardless of the rest

1. Exempt `always` and `kind=conversation` in every step, not only stale.
2. Duplicate step: group by `(namespace, type, lower(btrim(content)))`.
3. Archived rows stop counting toward quota. Or purge them sooner on free.
4. Create-time near-duplicate check using the existing trigram index: if `similarity(content, new) > 0.85` in the same namespace, return `duplicate_of: <id>` and let the caller choose update or force.

### 10.9 Search ranking

Today importance only breaks ties. Making it a bounded multiplier on the coverage score would let fresh, important rows beat stale matches. The BM25 index tuning (b=0) was measured on real rows, so this change needs the same treatment: an evaluation set of real queries and expected hits before any weight is chosen. Decision D7, blocked on a research ticket.

---

## 11. Architecture candidates

Vocabulary: **module**, **interface**, **depth**, **seam**, **locality**, **leverage**. Deletion test: if deleting it only moves complexity elsewhere, it is shallow.

### A. Tool action module (Strong)

**Problem.** An action is declared in `schemas.ts` and implemented in `src/tools/*.ts` with a hand-written `switch`. The two can drift, and did. The snapshot test covers one side. There is no `default`, no exhaustiveness check.

**Change.** One module per action: schema fragment and handler together, registered in a table. The tool interface is generated from the table. A missing handler fails at compile time.

**Benefit.** Locality: adding `ensure` is one file. Leverage: the same table feeds `llms.txt`, `references/tools.md` and the snapshot. The interface is the test surface: one test iterates the table and calls each action.

**Deletion test.** Delete the `switch`: complexity moves into the table. It concentrates, which is the signal wanted.

### B. Scope resolution module (Strong)

**Problem.** Namespace arrives in four places: top-level, `memory.namespace`, `conversation.namespace`, `update.namespace`. Each has its own default or none. Resolution is spread across handlers and `createMemory`.

**Change.** One module, one interface: `resolveScope(args) -> namespaceName | error`. Rules: nested wins only if it equals top-level or top-level is absent. Conflict is an error. No schema defaults. Missing means the documented default, applied once.

**Benefit.** Bug (b) cannot recur in `ingest`, `batch_update` or future actions. `query` versus `search` scope disagreement becomes visible in one place.

### C. Memory lifecycle module (Strong)

**Problem.** Aging rules sit in four places: constants in `types.ts`, SQL in `prune.ts`, ordering in `briefingFilter`, tiebreak in `search.ts`. Changing the decay rule means touching all four.

**Change.** One module owns: class of a row, effective importance, touch, sweep, prune. Interface is small: `effectiveImportance(row)`, `touch(ids)`, `sweep(owner)`, `prune(owner)`. Briefing and search ask it for ordering.

**Benefit.** Locality: the half-life table in section 10.2 lives in one file. Tests run through `sweep` and `prune` with a fake clock.

### D. Result boundary (Worth exploring)

**Problem.** `safe()` can emit a result tmcp then rejects. The failure surfaces as a protocol error with no hint.

**Change.** `safe()` validates its own output and turns a bad shape into `tool.error("[handler_returned_nothing] action=ensure")`. Can be folded into candidate A.

---

## 12. Decision map

Destination: a locked design for tool-surface fixes and self-aging memory, ready for implementation.

### Frontier (can be decided now)

| ID  | Question                                                                              | Type      | Recommendation                                                |
| --- | ------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------- |
| D1  | Compute effective importance at read time (A) or materialise it (B)?                  | grilling  | A                                                             |
| D2  | What counts as a touch? `get` and top-3 search hits only? Should briefing tail count? | grilling  | `get` + top 3 hits, throttled to once an hour                 |
| D3  | May the lazy sweep archive without `confirm:true`, if hard delete stays gated?        | grilling  | Yes. Archive is reversible.                                   |
| D4  | Are the half-life classes in 10.2 right?                                              | prototype | Dry-run on real data: show what would archive, change nothing |
| D5  | Namespace conflict (top-level differs from nested): error or nested wins?             | grilling  | Error                                                         |
| D6  | Do `always` rules ever age, or only get superseded?                                   | grilling  | Never age. Supersede explicitly.                              |

### Blocked

| ID  | Question                                       | Blocked by                                             |
| --- | ---------------------------------------------- | ------------------------------------------------------ |
| D7  | Weight of effective importance in search score | Research: build a query evaluation set from real usage |

### Not yet specified (fog)

- Aging for entities and relations (weight decay, archived flag).
- Semantic search and embeddings. None exist. Whether to add them is a separate effort.
- Whether `kind` promotion needs a backfill and how to do it on a live table.
- Merge of near-duplicates (summarise two into one) versus flag only.
- Dashboard surface for "fading" rows.

### Out of scope

- Billing and plan pricing changes.
- Replacing Neon or the Lakebase BM25 extension.

---

## 13. Rollout plan

Shaped for one fresh implementer per task, review after each, one broad review at the end. Phase 0 has no dependency on any decision and can start now.

```mermaid
flowchart LR
  subgraph p0["Phase 0: hotfix, no decisions needed"]
    T1["T1 ensure + update handlers, default branch"]
    T2["T2 safe() throws on undefined, returns tool.error"]
    T3["T3 handler vs schema test: every action returns a value"]
    T4["T4 drop nested namespace defaults, resolve once, error on conflict"]
  end
  subgraph p1["Phase 1: stop the data loss"]
    T5["T5 prune: exempt always and digests in all steps"]
    T6["T6 archived rows leave quota count"]
    T7["T7 verify ingest quota"]
  end
  subgraph p2["Phase 2: aging, needs D1 to D4"]
    T8["T8 migration: last_accessed_at, access_count"]
    T9["T9 lifecycle module: class, effective, touch"]
    T10["T10 lazy sweep on briefing"]
    T11["T11 dry-run report for D4"]
  end
  subgraph p3["Phase 3: structure"]
    T12["T12 superseded_by + briefing and search skip"]
    T13["T13 promote metadata.kind to column"]
    T14["T14 create-time near-duplicate check"]
  end
  subgraph p4["Phase 4: ranking, needs D7"]
    T15["T15 evaluation set"]
    T16["T16 importance weight in search"]
  end
  T1 --> T3
  T2 --> T3
  T3 --> T5
  T4 --> T5
  T5 --> T8
  T8 --> T9
  T9 --> T10
  T11 --> T10
  T9 --> T12
  T13 --> T12
  T15 --> T16
  T9 --> T16
```

Every phase touching agent-facing behaviour must also update, in the order the repo already requires: `MEMORY_CONTRACT`, `skills/sepia/SKILL.md`, always-on files, `llms.txt`, `gen-skill-ref.ts`, `smoke.ts`, then bump `DOCS_VERSION` and stamp. Phase 0 changes the meaning of the top-level `namespace` and adds `ensure`/`update` to the HTTP surface, so it counts.

### What was not checked

- Dashboard source (shared-layer claim comes from schema comments).
- Migration files 0000 to 0012, Fly config.
- `entities.ts`, `relations.ts`, `graph.ts`, `stats.ts`, `telemetry.ts` in full.
- Whether `ingestConversation` calls the quota check.
- No reproduction of either bug against a running server.
