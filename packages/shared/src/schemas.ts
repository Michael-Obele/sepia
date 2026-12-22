import * as v from "valibot";
import {
  BRIEFING_CHARS_DEFAULT,
  BRIEFING_CHARS_MAX,
  BRIEFING_DETAIL_DEFAULT,
  BRIEFING_DETAILS,
  CONTEXT_BUDGET_DEFAULT,
  CONTEXT_BUDGET_MAX,
  SEARCH_ENGINES,
  DEFAULT_IMPORTANCE,
  DEFAULT_NAMESPACE,
  IMPORTANCE_MAX,
  IMPORTANCE_MIN,
  MAX_ENTITY_LINKS,
  MAX_TAGS,
  MEMORY_TYPES,
  QUERY_LIMIT_MAX,
  SEARCH_LIMIT_DEFAULT,
  SEARCH_LIMIT_MAX,
  TAG_MAX_LENGTH,
  TRAVERSE_DEPTH_MAX,
} from "./types.ts";

/**
 * Valibot schemas for the memory knowledge graph. These are the single source
 * of truth: the MCP tools validate against them, the REST API (dashboard)
 * will validate against them, and `scripts/gen-skill-ref.ts` regenerates the
 * skill reference from them.
 */

export const importanceSchema = v.pipe(
  v.number(),
  v.minValue(IMPORTANCE_MIN),
  v.maxValue(IMPORTANCE_MAX),
);

export const uuidSchema = v.pipe(v.string(), v.uuid());

/** Metadata is a free-form object. */
export const metadataSchema = v.record(v.string(), v.unknown());

/** Namespace input (create/rename). */
export const NamespaceInput = v.object({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  description: v.optional(v.string(), ""),
});

/** Tags: lowercase, trimmed, deduped, capped. */
export const tagsSchema = v.pipe(
  v.array(v.pipe(v.string(), v.maxLength(TAG_MAX_LENGTH))),
  v.maxLength(MAX_TAGS),
);

/** Entity input for create. */
export const EntityInput = v.object({
  name: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(200),
    v.description("Entity name (1-200 chars)"),
  ),
  type: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(64),
    v.description(
      "person | project | tool | concept | repo (unknown → concept + tag)",
    ),
  ),
  summary: v.optional(v.string(), ""),
  importance: v.optional(importanceSchema, DEFAULT_IMPORTANCE),
  metadata: v.optional(metadataSchema, {}),
  tags: v.optional(tagsSchema, []),
});

/** Entity input for update — any subset of fields. */
export const EntityUpdateInput = v.object({
  name: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(200))),
  type: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(64))),
  summary: v.optional(v.string()),
  importance: v.optional(importanceSchema),
  metadata: v.optional(metadataSchema),
  tags: v.optional(tagsSchema),
});

/** Relation input for create. */
export const RelationInput = v.object({
  source_id: v.pipe(uuidSchema, v.description("Source entity UUID")),
  target_id: v.pipe(uuidSchema, v.description("Target entity UUID")),
  relation_type: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(64),
    v.description("Edge label, e.g. 'uses', 'works-on', 'prefers'"),
  ),
  weight: v.optional(
    v.pipe(importanceSchema, v.description("Edge weight 0-1 (default 0.5)")),
    DEFAULT_IMPORTANCE,
  ),
});

/** Memory input for create. */
export const MemoryInput = v.object({
  content: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(4000),
    v.description("The memory content (1-4000 chars)"),
  ),
  type: v.optional(
    v.pipe(
      v.picklist(MEMORY_TYPES),
      v.description(
        "fact | observation | preference | instruction (default fact)",
      ),
    ),
    "fact",
  ),
  importance: v.optional(
    v.pipe(
      importanceSchema,
      v.description(
        "0-1: 0.9+ core identity/preferences, 0.6-0.8 project facts, 0.3-0.5 observations, ≤0.2 transient",
      ),
    ),
    DEFAULT_IMPORTANCE,
  ),
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description(
        "Alias for the top-level namespace when calling manage_memory create; a conflicting top-level and nested namespace is an error",
      ),
    ),
  ),
  entity_ids: v.optional(
    v.pipe(
      v.array(uuidSchema),
      v.maxLength(MAX_ENTITY_LINKS),
      v.description("Link 0-3 entities (UUIDs)"),
    ),
    [],
  ),
  metadata: v.optional(metadataSchema, {}),
  tags: v.optional(tagsSchema, []),
});

/** Memory update — content/type/importance/metadata/archived/tags; entity_ids REPLACES the link set. */
export const MemoryUpdateInput = v.object({
  content: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(4000))),
  type: v.optional(v.picklist(MEMORY_TYPES)),
  importance: v.optional(importanceSchema),
  metadata: v.optional(metadataSchema),
  archived: v.optional(v.boolean()),
  entity_ids: v.optional(
    v.pipe(v.array(uuidSchema), v.maxLength(MAX_ENTITY_LINKS)),
  ),
  tags: v.optional(tagsSchema),
  /**
   * Move the row to another namespace. The one operation that makes a
   * per-project split usable after the fact: a misfile is otherwise permanent,
   * and `batch_update` could not fix a whole batch of them.
   */
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description(
        "Move to this namespace (repo slug). Pass with batch_update to refile many rows at once.",
      ),
    ),
  ),
});

/** Batch-update entities — where filters + update fields + optional limit. */
export const EntityBatchInput = v.object({
  /** filters — at least one of type/namespace/query required */
  where: v.pipe(
    v.object({
      type: v.optional(v.string()),
      namespace: v.optional(v.string()),
      query: v.optional(v.string()),
    }),
    v.description(
      "batch_update: filters — at least one of type/namespace/query required",
    ),
  ),
  update: EntityUpdateInput,
  batch_limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(500),
      v.description("batch_update: max rows to touch (default 100, max 500)"),
    ),
    100,
  ),
});

/** Batch-update memories — where filters + update fields + optional limit. */
export const MemoryBatchInput = v.object({
  /** filters — at least one of type/namespace/tags/importance_min/q required */
  where: v.pipe(
    v.object({
      type: v.optional(v.picklist(MEMORY_TYPES)),
      namespace: v.optional(v.string()),
      tags: v.optional(tagsSchema),
      importance_min: v.optional(importanceSchema),
      q: v.optional(v.string()),
    }),
    v.description(
      "batch_update: filters — at least one of type/namespace/tags/importance_min/q required",
    ),
  ),
  update: MemoryUpdateInput,
  batch_limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(500),
      v.description("batch_update: max rows to touch (default 100, max 500)"),
    ),
    100,
  ),
});

/** One entity referenced by a conversation (find-or-create on ingest). */
export const ConversationEntity = v.object({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(200)),
  type: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  summary: v.optional(v.string(), ""),
});

/**
 * A handoff digest built by the departing agent. Keep decisions, preferences and exact
 * observations verbatim; the digest is the entry point, constituents are the evidence.
 * One digest per major topic, grouped by `conversation_id`.
 */
export const ConversationInput = v.object({
  /** The digest — structured markdown, ≤4000 chars (anti-dump: split into more digests, don't pad). */
  summary: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(4000),
    v.description(
      "The digest — structured markdown, ≤4000 chars (anti-dump: split into more digests, don't pad)",
    ),
  ),
  /** Groups digests of the same conversation (one per major topic). */
  conversation_id: v.pipe(
    v.string(),
    v.minLength(1),
    v.maxLength(200),
    v.description(
      "Groups digests of the same conversation (one per major topic)",
    ),
  ),
  /** Human-readable name — how you tell conversations apart when resuming. Stored in digest metadata. */
  title: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(200))),
  /** Lifecycle state: active (resume me) | paused | done. Default active. Stored in digest metadata. */
  status: v.optional(
    v.pipe(
      v.picklist(["active", "paused", "done"]),
      v.description(
        "Lifecycle state: active (resume me) | paused | done. Default active",
      ),
    ),
    "active",
  ),
  /** Decisions made (what + why). Stored as `fact` memories. */
  decisions: v.optional(v.array(v.pipe(v.string(), v.maxLength(4000))), []),
  /** User preferences stated. Stored as `preference` memories. */
  preferences: v.optional(v.array(v.pipe(v.string(), v.maxLength(4000))), []),
  /** Conventions / how-to-behave rules. Stored as `instruction` memories. */
  instructions: v.optional(v.array(v.pipe(v.string(), v.maxLength(4000))), []),
  /** Exact observations: errors, stack traces, verbatim quotes. Stored as `observation` memories. */
  observations: v.optional(v.array(v.pipe(v.string(), v.maxLength(4000))), []),
  /** Open questions / next steps. Stored as `observation` memories tagged `open-question`. */
  open_questions: v.optional(
    v.array(v.pipe(v.string(), v.maxLength(4000))),
    [],
  ),
  /** Entities referenced — find-or-create in the namespace. */
  entities: v.optional(v.array(ConversationEntity), []),
  /** Source AI + pointer to the raw session (session log path or share URL). */
  source: v.optional(
    v.pipe(
      v.object({
        ai: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
        ref: v.optional(v.pipe(v.string(), v.maxLength(1000)), ""),
      }),
      v.description(
        "Source AI + pointer to the raw session (session log path or share URL)",
      ),
    ),
  ),
  /**
   * Optional verbatim transcript — ONLY if it exists (online chat models may
   * not expose one; the `source.ref` pointer is the primary fidelity
   * mechanism). Stored in digest metadata, excluded from search.
   */
  transcript: v.optional(v.pipe(v.string(), v.maxLength(100_000))),
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description(
        "Alias for the top-level namespace when calling manage_memory ingest; a conflicting top-level and nested namespace is an error",
      ),
    ),
  ),
  /** Topic tags (e.g. auth, migration). `conversation` is added automatically. */
  tags: v.optional(tagsSchema, []),
});

/** Unified search input. */
export const SearchInput = v.looseObject({
  // Empty q is allowed — it returns recent items (see search tool docs).
  q: v.pipe(
    v.string(),
    v.maxLength(200),
    v.description(
      "Search query (required; empty returns recent items). Multi-word = best-effort: rows matching MORE of your words rank first, so a result set is never emptied by one absent word. Verbatim phrases rank highest. Check `partial` in the result (+ each hit's `matched_terms`) before concluding nothing exists.",
    ),
  ),
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description(
        "Restrict to a namespace (repo slug). Omit to search every namespace.",
      ),
    ),
  ),
  // Memory type (fact/observation/preference/instruction) OR entity type
  // (person/project/tool/concept/repo) — search covers both axes.
  type: v.optional(
    v.pipe(
      v.string(),
      v.maxLength(64),
      v.description(
        "Memory type (fact/observation/preference/instruction) OR entity type (person/project/tool/concept/repo)",
      ),
    ),
  ),
  /** match memories/entities carrying ALL of these tags */
  tags: v.optional(
    v.pipe(
      tagsSchema,
      v.description("Match memories/entities carrying ALL of these tags"),
    ),
  ),
  limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(SEARCH_LIMIT_MAX),
      v.description("Max results (default 10, max 25)"),
    ),
    SEARCH_LIMIT_DEFAULT,
  ),
  /** Precision dial: pair with `best_matched_terms`. Too high returns 0 hits — that is the filter working. */
  min_terms: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(50),
      v.description(
        "Drop hits covering fewer than this many query terms (precision dial; absent = best-effort recall). Too high returns 0 with `terms` present — that is the filter, not a missing memory.",
      ),
    ),
  ),
  /** Leave unset: the server picks via `SEARCH_ENGINE` so a ranking change is measured. */
  engine: v.optional(
    v.pipe(
      v.picklist([...SEARCH_ENGINES]),
      v.description(
        'Ranking engine: "coverage" (substring, coverage-first) or "bm25" (tokenised, BM25-ranked; matches prefixes and falls back to substring matching when it finds nothing). Omit to use the server default.',
      ),
    ),
  ),
});

/** context: build a budgeted task context pack (namespace is scoped to the owner). */
export const ContextInput = v.object({
  task: v.optional(v.pipe(v.string(), v.maxLength(1000)), ""),
  namespace: v.optional(v.pipe(v.string(), v.maxLength(400))),
  budget_tokens: v.optional(
    v.pipe(
      v.number(),
      v.integer(),
      v.minValue(0),
      v.maxValue(CONTEXT_BUDGET_MAX),
    ),
    CONTEXT_BUDGET_DEFAULT,
  ),
  full: v.optional(v.boolean(), false),
});

/**
 * Traversal bounds. NOT a tool schema — `traverse_graph` folded into
 * `manage_relation action=traverse`. Kept because the dashboard's `getGraph` validates
 * with it and the MCP action documents the same `start_id`/`depth`.
 */
export const TraverseInput = v.object({
  start_id: v.pipe(uuidSchema, v.description("Entity UUID to start from")),
  depth: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(TRAVERSE_DEPTH_MAX),
      v.description("Walk depth (default 1, max 3)"),
    ),
    1,
  ),
});

/**
 * ── Tool-level schemas (the `action` enum pattern) ─────────────────────────
 * Each `manage_*` tool covers several actions through an action union,
 * keeping the LLM-facing tool surface to 7 while covering every capability.
 */

export const NamespaceToolInput = v.looseObject({
  action: v.pipe(
    v.union([
      v.literal("create"),
      v.literal("ensure"),
      v.literal("list"),
      v.literal("get"),
      v.literal("update"),
      v.literal("delete"),
    ]),
    v.description(
      "create (name, description?) | ensure (name — get-or-create, idempotent; the per-session call) | list (all namespaces + counts + plan) | get (id or name) | update (id or name + name?/description? — rename or describe) | delete (id or name — cascades all contents)",
    ),
  ),
  name: v.optional(
    v.pipe(
      v.string(),
      v.minLength(1),
      v.maxLength(64),
      v.description("Namespace name (1-64 chars) — use the repo slug"),
    ),
  ),
  id: v.optional(
    v.pipe(uuidSchema, v.description("Namespace UUID (or use name)")),
  ),
  description: v.optional(
    v.pipe(v.string(), v.description("Optional description")),
    "",
  ),
  /** update: the new name, when renaming (e.g. the repo was renamed). */
  new_name: v.optional(
    v.pipe(
      v.string(),
      v.minLength(1),
      v.maxLength(64),
      v.description("update: rename to this (repo slug)"),
    ),
  ),
});

export const EntityToolInput = v.looseObject({
  action: v.pipe(
    v.union([
      v.literal("create"),
      v.literal("get"),
      v.literal("update"),
      v.literal("delete"),
      v.literal("find"),
      v.literal("batch_update"),
    ]),
    v.description(
      "create (entity) | get (id) | update (id + update) | delete (id — cascades relations, unlinks memories) | find (query, optional type) | batch_update (where + update — updates ALL matching, returns count)",
    ),
  ),
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description("Namespace to operate in (default 'personal')"),
    ),
    DEFAULT_NAMESPACE,
  ),
  id: v.optional(v.pipe(uuidSchema, v.description("Entity UUID"))),
  entity: v.optional(
    v.pipe(
      EntityInput,
      v.description(
        "Entity to create: {name, type, summary?, importance?, metadata?, tags?}. Type is normalized to person|project|tool|concept|repo (unknown → concept + tag)",
      ),
    ),
  ),
  update: v.optional(
    v.pipe(
      EntityUpdateInput,
      v.description("Any subset of name/type/summary/importance/metadata/tags"),
    ),
  ),
  /** find: name to match (exact or substring) */
  query: v.optional(
    v.pipe(
      v.string(),
      v.description("find: name to match (exact or substring)"),
    ),
  ),
  /** find: optional type filter */
  type: v.optional(
    v.pipe(v.string(), v.description("find: optional type filter")),
  ),
  /** find: max rows — unified default 20 across MCP/REST/dashboard */
  limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(10000),
      v.description("find: max results (default 20, max 10000)"),
    ),
    20,
  ),
  /** find: rows to skip after matching — pagination */
  offset: v.optional(
    v.pipe(
      v.number(),
      v.minValue(0),
      v.description("find: rows to skip (pagination)"),
    ),
    0,
  ),
  /** batch_update: update all entities matching these filters (at least one required) */
  where: v.optional(
    v.pipe(
      v.object({
        type: v.optional(v.string()),
        namespace: v.optional(v.string()),
        query: v.optional(v.string()),
      }),
      v.description(
        "batch_update: filters — at least one of type/namespace/query required",
      ),
    ),
  ),
  /** batch_update: max rows to touch (default 100, max 500) */
  batch_limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(500),
      v.description("batch_update: max rows to touch (default 100, max 500)"),
    ),
    100,
  ),
});

export const RelationToolInput = v.looseObject({
  action: v.pipe(
    v.union([
      v.literal("create"),
      v.literal("delete"),
      v.literal("list"),
      v.literal("traverse"),
    ]),
    v.description(
      "create (relation) | delete (id) | list (by entity_id or namespace) | traverse (BFS walk from start_id, optional depth 1-3)",
    ),
  ),
  relation: v.optional(
    v.pipe(
      RelationInput,
      v.description(
        "Relation to create: {source_id, target_id, relation_type, weight?} — updates weight if the same relation exists",
      ),
    ),
  ),
  id: v.optional(v.pipe(uuidSchema, v.description("Relation UUID"))),
  /** list: filter by entity (in + out) or by namespace */
  entity_id: v.optional(
    v.pipe(uuidSchema, v.description("list: filter by entity (in + out)")),
  ),
  namespace: v.optional(
    v.pipe(v.string(), v.description("list: filter by namespace")),
  ),
  /** list: page size — every listRelations branch is capped (default 200) */
  limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(10000),
      v.description("list: max rows (default 200, max 10000)"),
    ),
    200,
  ),
  /** list: rows to skip — pair with limit for pagination */
  offset: v.optional(
    v.pipe(
      v.number(),
      v.minValue(0),
      v.description("list: rows to skip (pagination)"),
    ),
    0,
  ),
  /** traverse: entity to start the BFS walk from (was the old traverse_graph tool) */
  start_id: v.optional(
    v.pipe(
      uuidSchema,
      v.description("traverse: Entity UUID to start the BFS walk from"),
    ),
  ),
  /** traverse: walk depth — capped exactly as the old standalone tool was */
  depth: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(TRAVERSE_DEPTH_MAX),
      v.description("traverse: Walk depth (default 1, max 3)"),
    ),
    1,
  ),
});

export const MemoryToolInput = v.looseObject({
  action: v.pipe(
    v.union([
      v.literal("create"),
      v.literal("get"),
      v.literal("update"),
      v.literal("delete"),
      v.literal("query"),
      v.literal("briefing"),
      v.literal("context"),
      v.literal("batch_update"),
      v.literal("ingest"),
    ]),
    v.description(
      "briefing (call ONCE at the start of a session; optional `namespace` scopes the TAIL — core rules tagged `always` load from every namespace) | context (build a budgeted task context pack; task?, namespace?, budget_tokens? default 800, full? true returns complete context with no token cap) | create (memory) | get (id) | update (id + update) | delete (id) | query (filters: type|namespace|importance_min|archived|tags|q|offset|limit — `q` is a keyword filter; for ranked search use the `search` tool) | batch_update (where + update — updates ALL matching, returns count) | ingest (conversation — handoff digest)",
    ),
  ),
  id: v.optional(v.pipe(uuidSchema, v.description("Memory UUID"))),
  memory: v.optional(
    v.pipe(
      MemoryInput,
      v.description(
        "Memory to create: {content, type? fact|observation|preference|instruction, importance? 0-1, namespace?, entity_ids? [0-3], metadata?, tags?} — source auto-set to client name",
      ),
    ),
  ),
  update: v.optional(
    v.pipe(
      MemoryUpdateInput,
      v.description(
        "Any subset of content/type/importance/metadata/archived/tags — entity_ids REPLACES the link set, tags REPLACES the tag set",
      ),
    ),
  ),
  /** ingest: the distilled conversation (digest + constituents + entities). */
  conversation: v.optional(
    v.pipe(
      ConversationInput,
      v.description(
        "ingest: distilled conversation {summary ≤4000, conversation_id, title?, status? active|paused|done, decisions?, preferences?, instructions?, observations?, open_questions?, entities?, source? {ai, ref?}, transcript? ≤100k, namespace?, tags?} — atomically saves a digest (tag 'conversation', importance 0.85) + constituent memories + entities. Use when the user says 'save this conversation' or is switching AIs mid-task",
      ),
    ),
  ),
  /** query filters */
  type: v.optional(
    v.pipe(
      v.picklist(MEMORY_TYPES),
      v.description("query: memory type filter"),
    ),
  ),
  namespace: v.optional(
    v.pipe(
      v.string(),
      v.description(
        "The canonical namespace for the call, including create and ingest (a conflicting nested namespace is an error); for query, briefing and context, defaults to 'personal' when omitted",
      ),
    ),
  ),
  /** context: what the pack is for. Also the ranked search query in budget mode. */
  task: v.optional(
    v.pipe(
      v.string(),
      v.maxLength(1000),
      v.description(
        "context: what you are about to do (max 1000 chars). Drives ranked retrieval in budget mode; empty returns recent items.",
      ),
    ),
    "",
  ),
  /** context: token budget for the pack. 0 means full (same as full: true). */
  budget_tokens: v.optional(
    v.pipe(
      v.number(),
      v.integer(),
      v.minValue(0),
      v.maxValue(CONTEXT_BUDGET_MAX),
      v.description(
        `context: approximate token budget (default ${CONTEXT_BUDGET_DEFAULT}, max ${CONTEXT_BUDGET_MAX}; 0 = no cap)`,
      ),
    ),
    CONTEXT_BUDGET_DEFAULT,
  ),
  /** context: skip the budget entirely and return the complete context. */
  full: v.optional(
    v.pipe(
      v.boolean(),
      v.description(
        "context: true returns the complete context with no token cap (same as budget_tokens: 0)",
      ),
    ),
    false,
  ),
  importance_min: v.optional(
    v.pipe(importanceSchema, v.description("query: minimum importance (0-1)")),
  ),
  archived: v.optional(
    v.pipe(
      v.boolean(),
      v.description("query: include archived (default false)"),
    ),
    false,
  ),
  /** query: match memories carrying ALL of these tags */
  tags: v.optional(
    v.pipe(
      tagsSchema,
      v.description("query: match memories carrying ALL of these tags"),
    ),
  ),
  /**
   * query: keyword filter. The 2026-09-29 incident: agents passed `q`, valibot dropped it,
   * and unfiltered rows came back looking ranked. Every surface forwards it; G3 fails the
   * build if one stops.
   */
  q: v.optional(
    v.pipe(
      v.string(),
      v.maxLength(500),
      v.description(
        'query: keyword filter — matches content, all terms, any order (e.g. q="aiven opensearch"). Empty/omitted = no keyword filtering. For ranked full-text search across memories AND entities, use the `search` tool instead.',
      ),
    ),
  ),
  /** query: skip N rows after filtering — pair with limit for pagination */
  offset: v.optional(
    v.pipe(
      v.number(),
      v.minValue(0),
      v.description("query: rows to skip after filtering (pagination)"),
    ),
  ),
  limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(QUERY_LIMIT_MAX),
      v.description("query: max results (default 20, max 50)"),
    ),
    20,
  ),
  /** briefing: `core` (default) is stable; `all` adds the growing tail. Use `all` before anything slow. */
  detail: v.optional(
    v.pipe(
      v.picklist([...BRIEFING_DETAILS]),
      v.description(
        'briefing: "core" (default) = the never-dropped standing rules; "all" = also return the tail of situational rules (max_chars applies only then). On a ~1M-token context window, request "all" on the first session-start call.',
      ),
    ),
    BRIEFING_DETAIL_DEFAULT,
  ),
  /** briefing: budget for `detail="all"` only. Exhausting it reports `truncated` + exact `omitted`. */
  max_chars: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1000),
      v.maxValue(BRIEFING_CHARS_MAX),
      v.description(
        `briefing (detail="all" only): total character budget (default ${BRIEFING_CHARS_DEFAULT}, max ${BRIEFING_CHARS_MAX} — the physical maximum a briefing can return: FETCH_MAX rows x ITEM_CHARS). If truncated: true, raise it or fetch the ids.`,
      ),
    ),
    BRIEFING_CHARS_DEFAULT,
  ),
  /** batch_update: update all memories matching these filters (at least one required) */
  where: v.optional(
    v.pipe(
      v.object({
        type: v.optional(v.picklist(MEMORY_TYPES)),
        namespace: v.optional(v.string()),
        tags: v.optional(tagsSchema),
        importance_min: v.optional(importanceSchema),
        q: v.optional(v.string()),
      }),
      v.description(
        "batch_update: filters — at least one of type/namespace/tags/importance_min/q required",
      ),
    ),
  ),
  /** batch_update: max rows to touch (default 100, max 500) */
  batch_limit: v.optional(
    v.pipe(
      v.number(),
      v.minValue(1),
      v.maxValue(500),
      v.description("batch_update: max rows to touch (default 100, max 500)"),
    ),
    100,
  ),
});

/**
 * Import of an export bundle. Deliberately `looseObject` at both levels: a bundle
 * carries extra keys (exportedAt, counts, truncated) and rows carry newer fields
 * than this build knows about, and rejecting them would make an export
 * un-restorable by the next version.
 */
export const ImportMode = v.picklist(["skip", "replace", "fail"]);

export const ImportInput = v.looseObject({
  namespaces: v.optional(
    v.array(
      v.looseObject({
        id: v.optional(v.string()),
        name: v.string(),
        description: v.optional(v.nullable(v.string())),
        created_at: v.optional(v.nullable(v.string())),
        updated_at: v.optional(v.nullable(v.string())),
      }),
    ),
    [],
  ),
  entities: v.optional(
    v.array(
      v.looseObject({
        id: v.optional(v.string()),
        namespace: v.optional(v.string()),
        namespaceId: v.optional(v.string()),
        name: v.string(),
        type: v.optional(v.nullable(v.string())),
        summary: v.optional(v.nullable(v.string())),
        importance: v.optional(v.nullable(v.number())),
        metadata: v.optional(v.unknown()),
        tags: v.optional(v.nullable(v.array(v.string()))),
        createdAt: v.optional(v.nullable(v.string())),
        updatedAt: v.optional(v.nullable(v.string())),
      }),
    ),
    [],
  ),
  memories: v.optional(
    v.array(
      v.looseObject({
        id: v.optional(v.string()),
        namespace: v.optional(v.string()),
        namespaceId: v.optional(v.string()),
        content: v.string(),
        type: v.optional(v.nullable(v.string())),
        importance: v.optional(v.nullable(v.number())),
        source: v.optional(v.nullable(v.string())),
        metadata: v.optional(v.unknown()),
        tags: v.optional(v.nullable(v.array(v.string()))),
        archived: v.optional(v.nullable(v.boolean())),
        createdAt: v.optional(v.nullable(v.string())),
        updatedAt: v.optional(v.nullable(v.string())),
        entity_ids: v.optional(v.array(v.string())),
      }),
    ),
    [],
  ),
  relations: v.optional(
    v.array(
      v.looseObject({
        id: v.optional(v.string()),
        namespace: v.optional(v.string()),
        namespaceId: v.optional(v.string()),
        source_id: v.string(),
        target_id: v.string(),
        relation_type: v.string(),
        weight: v.optional(v.nullable(v.number())),
        createdAt: v.optional(v.nullable(v.string())),
      }),
    ),
    [],
  ),
});

export const SearchToolInput = SearchInput;

/**
 * `wake` — the readiness probe, with NO arguments on purpose: a cold-start failure should
 * land on the tool that is meant to be retried, not on the briefing. `looseObject` so an
 * invented key surfaces as `ignored_args`.
 */
export const WakeToolInput = v.looseObject({});

/**
 * `prune_memories`. `confirm` is a deliberate speed bump — the old zero-arg form was
 * reached for as a default "save memory" action.
 */
export const PruneMemoriesToolInput = v.looseObject({
  confirm: v.pipe(
    v.literal(true),
    v.description(
      "Must be true. Acknowledges that this archives stale memories and permanently deletes rows archived more than 30 days ago. Set it only after the user explicitly asked for the sweep.",
    ),
  ),
});

/** All tool names, for tests and the smoke script. `wake` leads — it is the first call. */
export const TOOL_NAMES = [
  "wake",
  "manage_namespace",
  "manage_entity",
  "manage_relation",
  "manage_memory",
  "search",
  "prune_memories",
] as const;
