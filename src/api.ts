import * as v from "valibot";
import { sql as rawSql } from "drizzle-orm";
import { db, MemoryError } from "./db.ts";
import { SERVER_VERSION } from "./version.ts";
import {
  // business logic (shared with the MCP tools)
  createNamespace,
  ensureNamespace,
  updateNamespace,
  listNamespaces,
  getNamespace,
  deleteNamespace,
  createEntity,
  getEntity,
  updateEntity,
  deleteEntity,
  findEntities,
  batchUpdateEntities,
  createMemory,
  getMemory,
  updateMemory,
  deleteMemory,
  queryMemories,
  getBriefing,
  batchUpdateMemories,
  ingestConversation,
  getConversation,
  createRelation,
  deleteRelation,
  listRelations,
  search,
  summarizeSearch,
  traverseGraph,
  pruneMemories,
  getStats,
  getUsage,
  getContext,
  exportData,
  importData,
  type UserRow,
  BRIEFING_CHARS_DEFAULT,
  BRIEFING_DETAILS,
  TELEMETRY_TIERS,
  recordTelemetrySafe,
  resolveSearchEngine,
  searchOptions,
  getTelemetrySettings,
  setTelemetrySettings,
  telemetrySummary,
  listTelemetry,
  deleteTelemetry,
  purgeExpiredTelemetry,
  // Failure classification: a pre-send network error is transient, never a 500.
  describeError,
  isPreSendNetworkError,
  // Valibot schemas (single source of truth for input validation)
  NamespaceInput,
  EntityInput,
  EntityUpdateInput,
  EntityBatchInput,
  MemoryInput,
  MemoryUpdateInput,
  MemoryBatchInput,
  ConversationInput,
  RelationInput,
  SearchInput,
  ContextInput,
  ImportInput,
  ImportMode,
  DOCS_VERSION,
  echoQueryFilters,
  MEMORY_QUERY_FILTERS,
} from "@sepia/shared";

/**
 * REST API for the dashboard and external clients. Same process, same auth,
 * same business logic as the MCP tools — the /api/* surface is a thin JSON
 * wrapper over @sepia/shared. Error shape: { error: { code, message } }.
 */

const ALLOWED_ORIGINS = new Set([
  "https://sepia.svelte-apps.me",
  "http://localhost:5173",
  "http://localhost:4173",
]);

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  if (ALLOWED_ORIGINS.has(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      Vary: "Origin",
    };
  }
  return {};
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(data, { status, headers: extra });
}

function error(code: string, message: string, status: number) {
  return json({ error: { code, message } }, status);
}

/** Map a MemoryError to an HTTP status. */
function statusFor(err: MemoryError): number {
  switch (err.code) {
    case "not_found":
    case "namespace_not_found":
      return 404;
    case "already_exists":
      return 409;
    case "invalid_input":
    case "entity_not_found":
      return 422;
    default:
      return 400;
  }
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new MemoryError("invalid_input", "request body must be valid JSON");
  }
}

/** Parse a UUID path param; throw 422 if malformed. */
function uuidParam(value: string | undefined, name: string): string {
  if (
    !value ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new MemoryError("invalid_input", `${name} must be a valid UUID`);
  }
  return value;
}

function numParam(value: string | null, fallback: number): number {
  if (value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function boolParam(value: string | null, fallback: boolean): boolean {
  if (value === null || value === "") return fallback;
  return value === "true" || value === "1";
}

/** Parse a comma-separated `tags` query param into an array (or undefined). */
function tagsParam(value: string | null): string[] | undefined {
  if (value === null || value === "") return undefined;
  const tags = value
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
  return tags.length ? tags : undefined;
}

/** Validate a body against a Valibot schema; throw 422 on failure. */
function validate<T extends v.GenericSchema>(
  schema: T,
  data: unknown,
): v.InferOutput<T> {
  const result = v.safeParse(schema, data);
  if (!result.success) {
    const issues = v.flatten(result.issues);
    const first =
      Object.values(issues.nested ?? {})[0]?.[0] ??
      issues.root?.[0] ??
      "invalid input";
    throw new MemoryError("invalid_input", first);
  }
  return result.output;
}

/**
 * Route an /api/* request. Returns a Response, or null if the path isn't an
 * API route (caller falls through to 404). `user` is the authenticated
 * account — every query is scoped to it (tenant boundary).
 */
export async function handleApi(
  request: Request,
  url: URL,
  user: UserRow | null,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/api")) return null;

  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (!user) {
    return error("unauthorized", "authentication required", 401);
  }

  const sql = db();
  const ownerId = user.id;
  const plan = user.plan;
  const path = url.pathname;
  const method = request.method;

  try {
    // ── Wake ────────────────────────────────────────────────────────────────
    // Readiness probe behind the MCP `wake` tool, and the twin the stdio
    // client (packages/sepia-mcp) proxies. One `select 1`, no writes — a cold
    // start should be cheap to discover. Auth already ran in the caller, so
    // reaching this proves the token path AND the database both answered.
    if (path === "/api/wake" && method === "GET") {
      const started = performance.now();
      await sql.execute(rawSql`select 1`);
      return json(
        {
          awake: true,
          ready: true,
          server: {
            version: SERVER_VERSION,
            docs_version: DOCS_VERSION,
            uptime_sec: Math.round(process.uptime()),
          },
          db: {
            ok: true,
            latency_ms: Math.round(performance.now() - started),
          },
          next: "manage_memory action=briefing — once, at the top of this chat.",
        },
        200,
        cors,
      );
    }
    // ── Account (me + usage) ──────────────────────────────────────────────
    if (path === "/api/me" && method === "GET") {
      return json(
        {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            plan: user.plan,
            created_at: user.createdAt,
          },
          usage: await getUsage(sql, ownerId, plan),
        },
        200,
        cors,
      );
    }

    // ── Namespaces ────────────────────────────────────────────────────────
    if (path === "/api/namespaces" && method === "GET") {
      return json(
        { namespaces: await listNamespaces(sql, ownerId) },
        200,
        cors,
      );
    }
    if (path === "/api/namespaces" && method === "POST") {
      const raw = await readBody(request);
      const input = validate(NamespaceInput, raw);
      // `ensure` is the per-session call: get-or-create, so a caller never has to
      // treat "already exists" as a failure it must recover from.
      const ensure = (raw as { ensure?: unknown }).ensure === true;
      if (ensure) {
        const res = await ensureNamespace(
          sql,
          ownerId,
          input.name,
          input.description,
          plan,
        );
        return json(res, res.created ? 201 : 200, cors);
      }
      return json(
        {
          namespace: await createNamespace(
            sql,
            ownerId,
            input.name,
            input.description,
            plan,
          ),
        },
        201,
        cors,
      );
    }
    const namespaceMatch = path.match(/^\/api\/namespaces\/([^/]+)$/);
    if (namespaceMatch) {
      const idOrName = namespaceMatch[1]
        ? decodeURIComponent(namespaceMatch[1])
        : "";
      if (!idOrName)
        return error("invalid_input", "namespace id or name is required", 422);
      if (method === "GET")
        return json(
          { namespace: await getNamespace(sql, ownerId, idOrName) },
          200,
          cors,
        );
      if (method === "PATCH") {
        const body = (await readBody(request)) as {
          name?: unknown;
          description?: unknown;
        };
        const name =
          typeof body.name === "string" && body.name.trim()
            ? body.name.trim()
            : undefined;
        const description =
          typeof body.description === "string" ? body.description : undefined;
        if (name === undefined && description === undefined)
          return error(
            "invalid_input",
            "update requires name or description",
            422,
          );
        return json(
          {
            namespace: await updateNamespace(sql, ownerId, idOrName, {
              name,
              description,
            }),
          },
          200,
          cors,
        );
      }
      if (method === "DELETE")
        return json(
          { deleted: await deleteNamespace(sql, ownerId, idOrName) },
          200,
          cors,
        );
    }

    // ── Entities ──────────────────────────────────────────────────────────
    if (path === "/api/entities" && method === "GET") {
      const entities = await findEntities(
        sql,
        ownerId,
        url.searchParams.get("namespace") ?? undefined,
        url.searchParams.get("q") ?? undefined,
        url.searchParams.get("type") ?? undefined,
        numParam(url.searchParams.get("limit"), 20),
        Math.max(0, numParam(url.searchParams.get("offset"), 0)),
      );
      return json({ count: entities.length, entities }, 200, cors);
    }
    if (path === "/api/entities" && method === "POST") {
      const body = (await readBody(request)) as Record<string, unknown>;
      const input = validate(EntityInput, body);
      const namespace =
        typeof body.namespace === "string" ? body.namespace : "personal";
      return json(
        { entity: await createEntity(sql, ownerId, namespace, input) },
        201,
        cors,
      );
    }
    if (path === "/api/entities/batch" && method === "POST") {
      const input = validate(EntityBatchInput, await readBody(request));
      return json(
        {
          count: (
            await batchUpdateEntities(
              sql,
              ownerId,
              input.where,
              input.update,
              input.batch_limit,
            )
          ).count,
        },
        200,
        cors,
      );
    }
    const entityMatch = path.match(/^\/api\/entities\/([^/]+)$/);
    if (entityMatch) {
      const id = uuidParam(entityMatch[1], "entity id");
      if (method === "GET")
        return json({ entity: await getEntity(sql, ownerId, id) }, 200, cors);
      if (method === "PATCH") {
        const input = validate(EntityUpdateInput, await readBody(request));
        return json(
          { entity: await updateEntity(sql, ownerId, id, input) },
          200,
          cors,
        );
      }
      if (method === "DELETE")
        return json(
          { deleted: await deleteEntity(sql, ownerId, id) },
          200,
          cors,
        );
    }

    // ── Memories ──────────────────────────────────────────────────────────
    if (path === "/api/memories" && method === "GET") {
      const typeParam = url.searchParams.get("type");
      // DISPOSITION 12: validate instead of casting — a bogus type used to
      // pass through and silently empty the result (plausible-wrong output).
      const validTypes = [
        "fact",
        "observation",
        "preference",
        "instruction",
      ] as const;
      if (typeParam !== null && !validTypes.includes(typeParam as never)) {
        return error(
          "invalid_input",
          `type must be one of: ${validTypes.join(", ")}`,
          422,
        );
      }
      const filters = {
        type: (typeParam as (typeof validTypes)[number] | null) ?? undefined,
        namespace: url.searchParams.get("namespace") ?? undefined,
        importance_min: url.searchParams.has("importance_min")
          ? numParam(url.searchParams.get("importance_min"), 0)
          : undefined,
        archived: boolParam(url.searchParams.get("archived"), false),
        tags: tagsParam(url.searchParams.get("tags")),
        // q + offset — the stdio MCP package reaches the tool surface through
        // this route, so dropping them here reproduced the 2026-09-29 incident
        // for every stdio client even after the direct handler was fixed.
        q: url.searchParams.get("q") ?? undefined,
        offset: url.searchParams.has("offset")
          ? Math.max(0, numParam(url.searchParams.get("offset"), 0))
          : undefined,
        limit: numParam(url.searchParams.get("limit"), 20),
      };
      const memories = await queryMemories(sql, ownerId, filters);
      // G5: echo keyed by the DECLARED set (filter-sets.ts) — matches the MCP
      // handlers, so every surface says what it actually honored.
      const { filters_applied, ignored } = echoQueryFilters(
        filters as Record<string, unknown>,
        MEMORY_QUERY_FILTERS,
      );
      return json(
        {
          count: memories.length,
          filters_applied,
          ...(ignored.length ? { ignored } : {}),
          memories,
        },
        200,
        cors,
      );
    }
    if (path === "/api/memories" && method === "POST") {
      const body = (await readBody(request)) as Record<string, unknown>;
      const input = validate(MemoryInput, body);
      const source = "dashboard";
      return json(
        { memory: await createMemory(sql, ownerId, input, source, plan) },
        201,
        cors,
      );
    }
    if (path === "/api/memories/batch" && method === "POST") {
      const input = validate(MemoryBatchInput, await readBody(request));
      return json(
        {
          count: (
            await batchUpdateMemories(
              sql,
              ownerId,
              input.where,
              input.update,
              input.batch_limit,
            )
          ).count,
        },
        200,
        cors,
      );
    }
    // Standing-rules briefing. MUST stay above the `/:id` match below — that regex would
    // otherwise swallow "briefing" and fail uuidParam.
    if (path === "/api/memories/briefing" && method === "GET") {
      const detailParam = url.searchParams.get("detail") ?? undefined;
      if (
        detailParam !== undefined &&
        !(BRIEFING_DETAILS as readonly string[]).includes(detailParam)
      ) {
        return error("invalid_input", 'detail must be "core" or "all"', 422);
      }
      const briefing = await getBriefing(sql, ownerId, {
        namespace: url.searchParams.get("namespace") ?? undefined,
        detail: detailParam as (typeof BRIEFING_DETAILS)[number] | undefined,
        max_chars: url.searchParams.has("max_chars")
          ? numParam(url.searchParams.get("max_chars"), BRIEFING_CHARS_DEFAULT)
          : undefined,
      });
      return json(briefing, 200, cors);
    }
    const memoryMatch = path.match(/^\/api\/memories\/([^/]+)$/);
    if (memoryMatch) {
      const id = uuidParam(memoryMatch[1], "memory id");
      if (method === "GET")
        return json({ memory: await getMemory(sql, ownerId, id) }, 200, cors);
      if (method === "PATCH") {
        const input = validate(MemoryUpdateInput, await readBody(request));
        return json(
          { memory: await updateMemory(sql, ownerId, id, input) },
          200,
          cors,
        );
      }
      if (method === "DELETE")
        return json(
          { deleted: await deleteMemory(sql, ownerId, id) },
          200,
          cors,
        );
    }

    // ── Conversations (handoff digests) ───────────────────────────────────
    if (path === "/api/conversations" && method === "POST") {
      const input = validate(ConversationInput, await readBody(request));
      return json(
        { result: await ingestConversation(sql, ownerId, input, "dashboard") },
        201,
        cors,
      );
    }
    if (path === "/api/conversations" && method === "GET") {
      const conversationId = url.searchParams.get("conversation_id");
      if (!conversationId)
        return error(
          "invalid_input",
          "conversation_id query param is required",
          422,
        );
      const memories = await getConversation(
        sql,
        ownerId,
        conversationId,
        url.searchParams.get("namespace") ?? undefined,
      );
      return json({ count: memories.length, memories }, 200, cors);
    }

    // ── Relations ─────────────────────────────────────────────────────────
    if (path === "/api/relations" && method === "GET") {
      const limitParam = numParam(url.searchParams.get("limit"), 200);
      // Same clamp as listRelations — `truncated` must compare against the
      // EFFECTIVE limit, or a caller-supplied limit>10000 flips it false.
      const limit = Math.max(1, Math.min(limitParam, 10000));
      const relations = await listRelations(sql, ownerId, {
        entity_id: url.searchParams.get("entity_id") ?? undefined,
        namespace: url.searchParams.get("namespace") ?? undefined,
        limit,
        offset: Math.max(0, numParam(url.searchParams.get("offset"), 0)),
      });
      return json(
        {
          count: relations.length,
          // count = RETURNED rows; truncated = there may be more (rows hit the
          // cap). Never a silent cap — see docs/plans/2026-09-29-silent-arg-drop-guardrails.md
          truncated: relations.length >= limit,
          relations,
        },
        200,
        cors,
      );
    }
    if (path === "/api/relations" && method === "POST") {
      const input = validate(RelationInput, await readBody(request));
      return json(
        { relation: await createRelation(sql, ownerId, input) },
        201,
        cors,
      );
    }
    const relationMatch = path.match(/^\/api\/relations\/([^/]+)$/);
    if (relationMatch) {
      const id = uuidParam(relationMatch[1], "relation id");
      if (method === "DELETE")
        return json(
          { deleted: await deleteRelation(sql, ownerId, id) },
          200,
          cors,
        );
    }

    // ── Search / graph / maintenance / stats ──────────────────────────────
    if (path === "/api/search" && method === "GET") {
      const input = validate(SearchInput, {
        q: url.searchParams.get("q") ?? "",
        namespace: url.searchParams.get("namespace") ?? undefined,
        type: url.searchParams.get("type") ?? undefined,
        tags: tagsParam(url.searchParams.get("tags")),
        limit: numParam(url.searchParams.get("limit"), 10),
        // engine (disposition 8): SearchInput declared it; this branch used to
        // drop it, so ?engine=bm25 was silently ignored on REST.
        engine:
          (url.searchParams.get("engine") as
            | "coverage"
            | "bm25"
            | "opensearch"
            | null) ?? undefined,
        min_terms: url.searchParams.has("min_terms")
          ? numParam(url.searchParams.get("min_terms"), 1)
          : undefined,
      });
      const startedAt = Date.now();
      const results = await search(sql, ownerId, input);
      const summary = summarizeSearch(input.q, results);
      // REST keeps the full results shape; telemetry measures this exact body.
      const responseBody = { count: results.length, ...summary, results };
      // There is no MCP session on the REST path, so this is logged as
      // UNCORRELATED rather than bucketed into a synthetic one — the summary
      // reports how much of the data is correlated instead of faking it.
      recordTelemetrySafe(sql, {
        ownerId,
        sessionHash: null,
        tool: "search",
        engine: resolveSearchEngine(input),
        terms: summary.terms,
        bestMatchedTerms: summary.best_matched_terms,
        hitCount: results.length,
        latencyMs: Date.now() - startedAt,
        resultChars: JSON.stringify(responseBody).length,
        queryText: input.q,
        hitIds: results.map((h) => h.id),
        // Same shape as the MCP writer: structural call parameters only.
        options: { ...searchOptions(input), outcome: "ok" },
      });
      return json(responseBody, 200, cors);
    }

    // ── Context pack (task-scoped slice under a token budget) ────────────
    if (path === "/api/context" && method === "GET") {
      const namespace = url.searchParams.get("namespace");
      const budget = url.searchParams.get("budget_tokens");
      const input = validate(ContextInput, {
        task: url.searchParams.get("task") ?? "",
        ...(namespace ? { namespace } : {}),
        // 0 is meaningful (no cap), so only an absent/empty param is omitted.
        ...(budget !== null && budget !== ""
          ? { budget_tokens: Number(budget) }
          : {}),
        full: boolParam(url.searchParams.get("full"), false),
      });
      return json(await getContext(sql, ownerId, input), 200, cors);
    }

    // ── Telemetry (opt-in, OFF by default; the owner's own data) ──────────
    if (
      path === "/api/telemetry/settings" &&
      (method === "GET" || method === "PUT")
    ) {
      if (method === "GET")
        return json(await getTelemetrySettings(sql, ownerId), 200, cors);
      const body = (await readBody(request)) as {
        tier?: string;
        ttl_days?: number;
      };
      const tier = body.tier ?? "off";
      if (!(TELEMETRY_TIERS as readonly string[]).includes(tier))
        return error(
          "invalid_input",
          'tier must be "off", "signals" or "transcripts"',
          422,
        );
      return json(
        await setTelemetrySettings(sql, ownerId, {
          tier: tier as (typeof TELEMETRY_TIERS)[number],
          ttlDays: body.ttl_days,
        }),
        200,
        cors,
      );
    }
    if (path === "/api/telemetry/summary" && method === "GET") {
      // Retention is enforced on read — this app has no scheduler (Fly scales
      // to zero), and pretending a cron exists would be worse than doing it here.
      await purgeExpiredTelemetry(sql, ownerId);
      return json(
        await telemetrySummary(
          sql,
          ownerId,
          numParam(url.searchParams.get("days"), 30),
        ),
        200,
        cors,
      );
    }
    if (path === "/api/telemetry/events" && method === "GET") {
      return json(
        {
          events: await listTelemetry(
            sql,
            ownerId,
            numParam(url.searchParams.get("limit"), 100),
          ),
        },
        200,
        cors,
      );
    }
    if (path === "/api/telemetry" && method === "DELETE") {
      return json({ deleted: await deleteTelemetry(sql, ownerId) }, 200, cors);
    }

    // ── Export / import (owner-scoped portability) ───────────────────────
    if (path === "/api/export" && method === "GET") {
      const format = url.searchParams.get("format") ?? "json";
      if (format !== "json" && format !== "ndjson") {
        return error("invalid_input", 'format must be "json" or "ndjson"', 422);
      }
      const bundle = await exportData(sql, ownerId);
      if (format === "json") return json(bundle, 200, cors);
      const records: Array<{ kind: string; data: unknown }> = [
        ...bundle.namespaces.map((data) => ({ kind: "namespace", data })),
        ...bundle.entities.map((data) => ({ kind: "entity", data })),
        ...bundle.memories.map((data) => ({ kind: "memory", data })),
        ...bundle.relations.map((data) => ({ kind: "relation", data })),
      ];
      const lines = records.map((record) => JSON.stringify(record));
      // The trailing record carries the totals: a stream cut short is visible.
      lines.push(
        JSON.stringify({
          kind: "counts",
          counts: bundle.counts,
          truncated: bundle.truncated,
          exportedAt: bundle.exportedAt,
        }),
      );
      return new Response(lines.join("\n") + "\n", {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          ...cors,
        },
      });
    }
    if (path === "/api/import" && method === "POST") {
      const mode = validate(ImportMode, url.searchParams.get("mode") ?? "skip");
      const contentType = request.headers.get("content-type") ?? "";
      let raw: unknown;
      if (contentType.includes("ndjson")) {
        // One tagged record per line; the counts record is metadata, not data.
        const bundle: Record<
          "namespaces" | "entities" | "memories" | "relations",
          unknown[]
        > = { namespaces: [], entities: [], memories: [], relations: [] };
        for (const line of (await request.text()).split("\n")) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let record: { kind?: unknown; data?: unknown };
          try {
            const parsed: unknown = JSON.parse(trimmed);
            if (typeof parsed !== "object" || parsed === null) throw 0;
            record = parsed as { kind?: unknown; data?: unknown };
          } catch {
            throw new MemoryError(
              "invalid_input",
              "NDJSON body must be one JSON object per line",
            );
          }
          if (record.kind === "counts") continue;
          const list =
            record.kind === "namespace"
              ? bundle.namespaces
              : record.kind === "entity"
                ? bundle.entities
                : record.kind === "memory"
                  ? bundle.memories
                  : record.kind === "relation"
                    ? bundle.relations
                    : undefined;
          if (list) list.push(record.data);
        }
        raw = bundle;
      } else {
        raw = await readBody(request);
      }
      const input = validate(ImportInput, raw);
      return json(await importData(sql, ownerId, input, { mode }), 200, cors);
    }
    if (path === "/api/graph" && method === "GET") {
      const root = url.searchParams.get("root");
      if (!root)
        return error("invalid_input", "root entity id is required", 422);
      const depth = numParam(url.searchParams.get("depth"), 1);
      return json(
        await traverseGraph(sql, ownerId, uuidParam(root, "root"), depth),
        200,
        cors,
      );
    }
    // `/api/consolidate` is the pre-1.3.0 name — kept as an alias so
    // already-published sepia-mcp versions keep working.
    if (
      (path === "/api/prune-memories" || path === "/api/consolidate") &&
      method === "POST"
    ) {
      // DISPOSITION 10 (safety-gate parity): the MCP schema requires
      // confirm:true on this destructive sweep; REST used to run it bare.
      const body = (await readBody(request)) as { confirm?: unknown };
      if (body.confirm !== true) {
        return error(
          "invalid_input",
          "prune_memories is destructive — send { confirm: true }",
          422,
        );
      }
      return json({ result: await pruneMemories(sql, ownerId) }, 200, cors);
    }
    if (path === "/api/stats" && method === "GET") {
      return json({ stats: await getStats(sql, ownerId) }, 200, cors);
    }

    return error("not_found", `no such API route: ${method} ${path}`, 404);
  } catch (err) {
    if (err instanceof MemoryError) {
      return error(err.code, err.message, statusFor(err));
    }
    // A transient connection failure never reached the database: it is not a
    // 500 and the caller's request was fine. Say so, with the status that
    // invites a retry (2026-11-14).
    if (isPreSendNetworkError(err)) {
      console.error(`[api] transient: ${describeError(err)}`);
      return error(
        "database_unreachable",
        "database temporarily unreachable — the request did not run; retrying is safe",
        503,
      );
    }
    console.error(`[api] error: ${describeError(err)}`);
    return error("internal_error", "internal server error", 500);
  }
}
