import {
  pgTable,
  unique,
  uniqueIndex,
  uuid,
  text,
  timestamp,
  index,
  foreignKey,
  jsonb,
  real,
  integer,
  boolean,
  primaryKey,
  check,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** `tsvector` has no drizzle type; these columns are only ever read by raw SQL. */
const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

/**
 * The DB shape, shared by the MCP server and the dashboard so the two cannot drift.
 * Introspected from the live DB (constraint names match), plus CHECK constraints,
 * UNIQUE(namespace_id, name), pg_trgm GIN indexes and a partial index for queryMemories.
 */

// ── Accounts (Better Auth) ──────────────────────────────────────────────────
// `users.plan` is set server-side only, by the billing webhook or manually — never
// user-editable. The lemon_* columns are merchant-of-record handles kept for a future
// billing portal; nullable because existing rows predate billing.

export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().notNull(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text(),
    plan: text().notNull().default("free"),
    lemonCustomerId: text("lemon_customer_id"),
    lemonSubscriptionId: text("lemon_subscription_id"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique("users_email_key").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid().primaryKey().notNull(),
    token: text().notNull(),
    userId: uuid("user_id").notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("sessions_token_key").on(table.token),
    index("idx_sessions_user").on(table.userId),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [users.id],
      name: "sessions_user_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid().primaryKey().notNull(),
    userId: uuid("user_id").notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    // OAuth issuer (e.g. "https://accounts.google.com") — required by
    // Better Auth 1.7+ account model.
    issuer: text(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_accounts_user").on(table.userId),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [users.id],
      name: "accounts_user_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const verifications = pgTable("verifications", {
  id: uuid().primaryKey().notNull(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    mode: "date",
  }).notNull(),
  createdAt: timestamp("created_at", {
    withTimezone: true,
    mode: "date",
  })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    mode: "date",
  })
    .notNull()
    .defaultNow(),
});

/**
 * Per-user API keys for local editors. `referenceId` is the owning user id. Both the
 * table and the export are named `apikey` because the Better Auth drizzle adapter
 * resolves models by schema key, and that is the plugin's model name.
 */
export const apikey = pgTable(
  "apikey",
  {
    id: uuid().primaryKey().notNull(),
    configId: text("config_id").notNull().default("default"),
    // Nullable on purpose: keys minted before named keys existed (and any
    // Better Auth plugin path) have no name, and old rows must keep reading.
    // The dashboard's create dialog is what forces a name — not the DB.
    name: text(),
    start: text(),
    referenceId: uuid("reference_id").notNull(),
    prefix: text(),
    key: text().notNull(),
    refillInterval: integer("refill_interval"),
    refillAmount: integer("refill_amount"),
    lastRefillAt: timestamp("last_refill_at", {
      withTimezone: true,
      mode: "date",
    }),
    enabled: boolean().notNull().default(true),
    rateLimitEnabled: boolean("rate_limit_enabled").notNull().default(true),
    rateLimitTimeWindow: integer("rate_limit_time_window"),
    rateLimitMax: integer("rate_limit_max"),
    requestCount: integer("request_count").notNull().default(0),
    remaining: integer(),
    lastRequest: timestamp("last_request", {
      withTimezone: true,
      mode: "date",
    }),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    permissions: text(),
    metadata: text(),
  },
  (table) => [
    unique("apikey_key_key").on(table.key),
    index("idx_apikey_reference").on(table.referenceId),
    foreignKey({
      columns: [table.referenceId],
      foreignColumns: [users.id],
      name: "apikey_reference_id_fkey",
    }).onDelete("cascade"),
  ],
);

/**
 * Isolated memory containers. `ownerId` is nullable only during the bootstrap adoption
 * window; the application always sets it. Uniqueness is per-owner, not global.
 */
export const namespaces = pgTable(
  "namespaces",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    ownerId: uuid("owner_id"),
    name: text().notNull(),
    description: text().default(""),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    // Per-owner name uniqueness (partial: NULL owners are pre-adoption rows).
    uniqueIndex("namespaces_owner_id_name_key")
      .on(table.ownerId, table.name)
      .where(sql`${table.ownerId} IS NOT NULL`),
    index("idx_namespaces_owner").on(table.ownerId),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [users.id],
      name: "namespaces_owner_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const entities = pgTable(
  "entities",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    namespaceId: uuid("namespace_id").notNull(),
    name: text().notNull(),
    type: text().notNull(),
    summary: text().default(""),
    metadata: jsonb().default({}),
    importance: real().default(0.5),
    accessCount: integer("access_count").default(0),
    tags: text("tags").array().default([]),
    /** Generated so it cannot drift from `name`/`summary`; STORED so it can be indexed. */
    haystackTsv: tsvector("haystack_tsv").generatedAlwaysAs(
      sql`to_tsvector('english', COALESCE(name, '') || ' ' || COALESCE(summary, ''))`,
    ),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    index("idx_entities_name").using(
      "btree",
      table.name.asc().nullsLast().op("text_ops"),
    ),
    index("idx_entities_namespace").using(
      "btree",
      table.namespaceId.asc().nullsLast().op("uuid_ops"),
    ),
    index("idx_entities_type").using(
      "btree",
      table.type.asc().nullsLast().op("text_ops"),
    ),
    // `b = 0` disables length normalisation — measured, not assumed: the correct 2,259-char
    // row ranked 6th for its own query at b=0.75 and 1st at b=0. Row lengths span two
    // orders of magnitude here, so length carries no relevance signal.
    index("entities_haystack_bm25")
      .using("lakebase_bm25", table.haystackTsv)
      .with({ b: 0, default_limit: 100 }),
    // New: no two entities with the same name in the same namespace.
    unique("entities_namespace_id_name_key").on(table.namespaceId, table.name),
    // New: importance must stay in [0, 1].
    check(
      "entities_importance_check",
      sql`${table.importance} >= 0 AND ${table.importance} <= 1`,
    ),
    // New: type must be one of the five canonical entity types.
    // (Added in migration 0005 — after existing data was normalized.)
    check(
      "entities_type_check",
      sql`${table.type} IN ('person', 'project', 'tool', 'concept', 'repo')`,
    ),
    // New: trigram indexes for ILIKE '%x%' name/summary search.
    index("idx_entities_name_trgm").using("gin", table.name.op("gin_trgm_ops")),
    index("idx_entities_summary_trgm").using(
      "gin",
      table.summary.op("gin_trgm_ops"),
    ),
    // New: GIN index for tag containment queries (tags @> ARRAY[...]).
    index("idx_entities_tags").using("gin", table.tags),
    foreignKey({
      columns: [table.namespaceId],
      foreignColumns: [namespaces.id],
      name: "entities_namespace_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const relations = pgTable(
  "relations",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    namespaceId: uuid("namespace_id").notNull(),
    sourceId: uuid("source_id").notNull(),
    targetId: uuid("target_id").notNull(),
    relationType: text("relation_type").notNull(),
    weight: real().default(0.5),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    index("idx_relations_source").using(
      "btree",
      table.sourceId.asc().nullsLast().op("uuid_ops"),
    ),
    index("idx_relations_target").using(
      "btree",
      table.targetId.asc().nullsLast().op("uuid_ops"),
    ),
    // New: weight must stay in [0, 1].
    check(
      "relations_weight_check",
      sql`${table.weight} >= 0 AND ${table.weight} <= 1`,
    ),
    foreignKey({
      columns: [table.namespaceId],
      foreignColumns: [namespaces.id],
      name: "relations_namespace_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.sourceId],
      foreignColumns: [entities.id],
      name: "relations_source_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.targetId],
      foreignColumns: [entities.id],
      name: "relations_target_id_fkey",
    }).onDelete("cascade"),
    unique("relations_source_id_target_id_relation_type_key").on(
      table.sourceId,
      table.targetId,
      table.relationType,
    ),
  ],
);

export const memories = pgTable(
  "memories",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    namespaceId: uuid("namespace_id").notNull(),
    content: text().notNull(),
    type: text().default("fact"),
    importance: real().default(0.5),
    source: text(),
    metadata: jsonb().default({}),
    tags: text("tags").array().default([]),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    archived: boolean().default(false),
    /**
     * BM25 source: generated so it cannot drift, STORED so it can be indexed. Just
     * `content` — metadata is matched but never ranked, and widening this would change
     * result ordering silently.
     */
    contentTsv: tsvector("content_tsv").generatedAlwaysAs(
      sql`to_tsvector('english', COALESCE(content, ''))`,
    ),
  },
  (table) => [
    index("idx_memories_importance").using(
      "btree",
      table.importance.asc().nullsLast().op("float4_ops"),
    ),
    index("idx_memories_namespace").using(
      "btree",
      table.namespaceId.asc().nullsLast().op("uuid_ops"),
    ),
    index("idx_memories_type").using(
      "btree",
      table.type.asc().nullsLast().op("text_ops"),
    ),
    // BM25 — see `entities_haystack_bm25` for why b = 0.
    index("memories_content_bm25")
      .using("lakebase_bm25", table.contentTsv)
      .with({ b: 0, default_limit: 100 }),
    // New: importance must stay in [0, 1].
    check(
      "memories_importance_check",
      sql`${table.importance} >= 0 AND ${table.importance} <= 1`,
    ),
    // New: type must be one of the four known memory types.
    check(
      "memories_type_check",
      sql`${table.type} IN ('fact', 'observation', 'preference', 'instruction')`,
    ),
    // New: trigram index for the ILIKE '%x%' content search.
    index("idx_memories_content_trgm").using(
      "gin",
      table.content.op("gin_trgm_ops"),
    ),
    // Serves the metadata branch of the search prefilter. A GIN trigram index only works
    // when the expression matches exactly, and an OR against an unindexed expression
    // costs the planner the index for the WHOLE predicate — without this, every search
    // seq-scanned. MUST stay identical to `memMeta` in db/lib/search.ts (only EXPLAIN
    // catches the drift).
    index("idx_memories_metadata_trgm").using(
      "gin",
      sql`(COALESCE(${table.metadata}->>'title', '') || ' ' || COALESCE(${table.metadata}->>'conversation_id', '') || ' ' || COALESCE(${table.metadata}->>'source_ai', '')) gin_trgm_ops`,
    ),
    // New: GIN index for tag containment queries (tags @> ARRAY[...]).
    index("idx_memories_tags").using("gin", table.tags),
    // New: partial index for the queryMemories hot path (importance DESC, updated_at DESC).
    index("idx_memories_active")
      .on(
        table.namespaceId.asc().nullsLast().op("uuid_ops"),
        table.importance.desc().nullsLast().op("float4_ops"),
        table.updatedAt.desc().nullsLast().op("timestamptz_ops"),
      )
      .where(sql`NOT ${table.archived}`),
    foreignKey({
      columns: [table.namespaceId],
      foreignColumns: [namespaces.id],
      name: "memories_namespace_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const oauthClients = pgTable(
  "oauth_clients",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    clientId: text("client_id").notNull(),
    clientSecret: text("client_secret"),
    name: text().notNull(),
    redirectUris: jsonb("redirect_uris")
      .$type<string[]>()
      .notNull()
      .default([]),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method").default("none"),
    // The account that authorized this client — an "AI connection".
    // Nullable: dynamic client registration is unauthenticated; the owner
    // is bound at first authorize (plan limit counts these).
    ownerId: uuid("owner_id"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    unique("oauth_clients_client_id_key").on(table.clientId),
    index("idx_oauth_clients_owner").on(table.ownerId),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [users.id],
      name: "oauth_clients_owner_id_fkey",
    }).onDelete("cascade"),
  ],
);

/**
 * OAuth 2.1 authorization codes (Phase 2, @tmcp/auth). Short-lived,
 * single-use, PKCE-bound. Survives scale-to-zero because it lives in
 * Postgres, not memory.
 */
export const oauthCodes = pgTable(
  "oauth_codes",
  {
    code: text().primaryKey().notNull(),
    clientId: text("client_id").notNull(),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge"),
    scopes: jsonb().$type<string[]>().notNull().default([]),
    // The account that authorized this code — flows into the issued token.
    userId: uuid("user_id"),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    consumedAt: timestamp("consumed_at", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (table) => [
    index("idx_oauth_codes_client").on(table.clientId),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [users.id],
      name: "oauth_codes_user_id_fkey",
    }).onDelete("cascade"),
  ],
);

/**
 * OAuth 2.1 access + refresh tokens (Phase 2, @tmcp/auth). Opaque random
 * strings stored in Postgres so tokens survive scale-to-zero restarts —
 * web AIs (Grok, ChatGPT, Gemini) don't need to re-authorize after the
 * Fly VM stops and cold-starts.
 */
export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    accessToken: text("access_token").primaryKey().notNull(),
    refreshToken: text("refresh_token").notNull(),
    clientId: text("client_id").notNull(),
    scopes: jsonb().$type<string[]>().notNull().default([]),
    // The account the token belongs to (from the authorization code).
    userId: uuid("user_id"),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (table) => [
    unique("oauth_tokens_refresh_token_key").on(table.refreshToken),
    index("idx_oauth_tokens_client").on(table.clientId),
    index("idx_oauth_tokens_user").on(table.userId),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [users.id],
      name: "oauth_tokens_user_id_fkey",
    }).onDelete("cascade"),
  ],
);

export const memoryEntityLinks = pgTable(
  "memory_entity_links",
  {
    memoryId: uuid("memory_id").notNull(),
    entityId: uuid("entity_id").notNull(),
  },
  (table) => [
    index("idx_links_entity").using(
      "btree",
      table.entityId.asc().nullsLast().op("uuid_ops"),
    ),
    foreignKey({
      columns: [table.memoryId],
      foreignColumns: [memories.id],
      name: "memory_entity_links_memory_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.entityId],
      foreignColumns: [entities.id],
      name: "memory_entity_links_entity_id_fkey",
    }).onDelete("cascade"),
    primaryKey({
      columns: [table.memoryId, table.entityId],
      name: "memory_entity_links_pkey",
    }),
  ],
);

// ── Telemetry (opt-in, OFF by default, owner-scoped) ────────────────────────
// Owner's own Postgres, never a third party, owner can read and delete. `tier`
// gates what is written: off = nothing, signals = counters + salted fingerprint,
// transcripts = raw query text + returned ids, expiring after `ttl_days`.
export const TELEMETRY_TIERS = ["off", "signals", "transcripts"] as const;

export const telemetrySettings = pgTable(
  "telemetry_settings",
  {
    ownerId: uuid("owner_id").primaryKey().notNull(),
    tier: text().notNull().default("off"),
    /** Retention for tier-2 payloads (query text + hit ids) only. */
    ttlDays: integer("ttl_days").notNull().default(30),
    enabledAt: timestamp("enabled_at", { withTimezone: true, mode: "string" }),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [users.id],
      name: "telemetry_settings_owner_id_fkey",
    }).onDelete("cascade"),
    check(
      "telemetry_settings_tier_check",
      sql`${table.tier} IN ('off', 'signals', 'transcripts')`,
    ),
    check(
      "telemetry_settings_ttl_check",
      sql`${table.ttlDays} >= 1 AND ${table.ttlDays} <= 365`,
    ),
  ],
);

/**
 * What one `search` call was shaped to, except `q` (content, in `query_text`, transcripts
 * tier only). Absent key = the caller left it unset — no sentinel columns.
 */
export interface SearchCallOptions {
  /** Resolved page size (schema default 10) — `hit_count = limit` means the page was cut. Absent on non-search tools, whose options carry only the outcome fields below. */
  limit?: number;
  /** The precision dial: how many query terms a hit had to cover. */
  min_terms?: number;
  namespace?: string;
  type?: string;
  tags?: string[];
  /** The engine REQUESTED. Absent = the server default decided. */
  engine?: string;
  /** Whether the call succeeded — structural outcome, never content. */
  outcome?: "ok" | "error";
  /** Failure class for `outcome: "error"` (a MemoryError code, else "error"). */
  error_code?: string;
}

/**
 * Append-only event log. Outcomes are DERIVED on read, never written back, so the hot path
 * stays one insert. Never stored at any tier: memory content, entity names, conversation,
 * credentials. The fingerprint is a daily-rotated salted hash, so equivalent queries group
 * without the text being recoverable.
 */
export const telemetryEvents = pgTable(
  "telemetry_events",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    ownerId: uuid("owner_id").notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    /** Correlates calls within one agent session. NULL = uncorrelated (e.g. REST). */
    sessionHash: text("session_hash"),
    tool: text().notNull(),
    /** the `action` argument where the tool has one (briefing | get | create | …) */
    action: text(),
    /** search only: which ranking path served the call */
    engine: text(),
    /** salted hash of the normalised sorted terms — groups queries without storing them */
    queryFingerprint: text("query_fingerprint"),
    terms: integer(),
    bestMatchedTerms: integer("best_matched_terms"),
    hitCount: integer("hit_count"),
    latencyMs: integer("latency_ms"),
    resultChars: integer("result_chars"),
    /** tier "transcripts" only — NULL at every other tier */
    queryText: text("query_text"),
    /** tier "transcripts" only — NULL at every other tier */
    hitIds: uuid("hit_ids").array(),    /**
     * The `search` CALL as made — limit, precision dial, scope filters, and the
     * engine the caller asked for (absent = server default). Written at every
     * tier, because it is structural and never content.
     *
     * NEVER put `q` here: query text belongs to `queryText` and is gated to
     * tier "transcripts". This column is what makes an empty result
     * classifiable — a precision miss (min_terms), a filtered miss, a truncated
     * page (hit_count = limit) and a true false-zero read identically without
     * it. NULL for non-search tools and for rows predating this column.
     */
    options: jsonb().$type<SearchCallOptions>(),  },
  (table) => [
    index("idx_telemetry_events_owner").using(
      "btree",
      table.ownerId.asc().nullsLast().op("uuid_ops"),
    ),
    index("idx_telemetry_events_session").using(
      "btree",
      table.sessionHash.asc().nullsLast().op("text_ops"),
    ),
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [users.id],
      name: "telemetry_events_owner_id_fkey",
    }).onDelete("cascade"),
  ],
);
