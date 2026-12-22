/**
 * Sepia REST API client — the transport behind every MCP tool.
 *
 * The self-contained `sepia-mcp` package is a thin MCP wrapper over the Sepia
 * REST API (`SEPIA_URL/api/*`). Auth is a Bearer token (`SEPIA_API_KEY`, the
 * same value as the server's MCP_BEARER_TOKEN). Every tool call maps to one or
 * more REST routes; the server owns the DB and the tenant boundary.
 */

import type { ContextPack } from "@sepia/shared";

export interface SepiaClientOptions {
  /** Base URL of the Sepia server, e.g. https://sepia.fly.dev (no trailing slash). */
  baseUrl: string;
  /** Bearer token — the server's MCP_BEARER_TOKEN / an API key. */
  apiKey: string;
  /** Client name reported as the memory `source` on create/ingest. */
  source?: string;
}

export class SepiaApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SepiaApiError";
  }
}

export class SepiaClient {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly source: string;

  constructor(opts: SepiaClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.apiKey = opts.apiKey;
    this.source = opts.source ?? "sepia-mcp";
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: this.headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      let code = "http_error";
      let message = `HTTP ${res.status}`;
      try {
        const data = (await res.json()) as {
          error?: { code?: string; message?: string };
        };
        if (data.error?.code) code = data.error.code;
        if (data.error?.message) message = data.error.message;
      } catch {
        // non-JSON error body — keep the HTTP status message
      }
      throw new SepiaApiError(res.status, code, message);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  // ── Wake ────────────────────────────────────────────────────────────────
  /**
   * Readiness probe — the client half of the MCP `wake` tool. One round-trip,
   * no writes: it is the cheapest call in the surface, so it is the one meant
   * to absorb a cold start of the remote server.
   */
  wake() {
    return this.request<{
      awake: boolean;
      ready: boolean;
      server: { version: string; docs_version: string; uptime_sec: number };
      db: { ok: boolean; latency_ms: number };
      next: string;
    }>("GET", "/api/wake");
  }

  // ── Namespaces ──────────────────────────────────────────────────────────
  listNamespaces() {
    return this.request<{ namespaces: unknown[] }>("GET", "/api/namespaces");
  }
  createNamespace(name: string, description?: string) {
    return this.request<{ namespace: unknown }>("POST", "/api/namespaces", {
      name,
      description,
    });
  }
  getNamespace(idOrName: string) {
    return this.request<{ namespace: unknown }>(
      "GET",
      `/api/namespaces/${encodeURIComponent(idOrName)}`,
    );
  }
  /** Get-or-create. The one call a session makes to say "I am in this repo". */
  ensureNamespace(name: string, description?: string) {
    return this.request<{ namespace: unknown; created: boolean }>(
      "POST",
      "/api/namespaces",
      { name, description, ensure: true },
    );
  }
  updateNamespace(
    idOrName: string,
    changes: { name?: string; description?: string },
  ) {
    return this.request<{ namespace: unknown }>(
      "PATCH",
      `/api/namespaces/${encodeURIComponent(idOrName)}`,
      changes,
    );
  }
  deleteNamespace(idOrName: string) {
    return this.request<{ deleted: unknown }>(
      "DELETE",
      `/api/namespaces/${encodeURIComponent(idOrName)}`,
    );
  }

  // ── Entities ────────────────────────────────────────────────────────────
  findEntities(params: {
    namespace?: string;
    q?: string;
    type?: string;
    limit?: number;
    offset?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.namespace !== undefined) qs.set("namespace", params.namespace);
    if (params.q !== undefined) qs.set("q", params.q);
    if (params.type !== undefined) qs.set("type", params.type);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request<{ count: number; entities: unknown[] }>(
      "GET",
      `/api/entities${suffix}`,
    );
  }
  createEntity(namespace: string, entity: unknown) {
    return this.request<{ entity: unknown }>("POST", "/api/entities", {
      namespace,
      ...(entity as Record<string, unknown>),
    });
  }
  getEntity(id: string) {
    return this.request<{ entity: unknown }>("GET", `/api/entities/${id}`);
  }
  updateEntity(id: string, update: unknown) {
    return this.request<{ entity: unknown }>(
      "PATCH",
      `/api/entities/${id}`,
      update,
    );
  }
  deleteEntity(id: string) {
    return this.request<{ deleted: unknown }>("DELETE", `/api/entities/${id}`);
  }
  batchUpdateEntities(where: unknown, update: unknown, batch_limit?: number) {
    return this.request<{ count: number }>("POST", "/api/entities/batch", {
      where,
      update,
      batch_limit,
    });
  }

  // ── Memories ────────────────────────────────────────────────────────────
  queryMemories(params: {
    type?: string;
    namespace?: string;
    importance_min?: number;
    archived?: boolean;
    tags?: string[];
    q?: string;
    offset?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.type !== undefined) qs.set("type", params.type);
    if (params.namespace !== undefined) qs.set("namespace", params.namespace);
    if (params.importance_min !== undefined)
      qs.set("importance_min", String(params.importance_min));
    if (params.archived !== undefined)
      qs.set("archived", String(params.archived));
    if (params.tags !== undefined && params.tags.length)
      qs.set("tags", params.tags.join(","));
    if (params.q !== undefined && params.q !== "") qs.set("q", params.q);
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request<{ count: number; memories: unknown[] }>(
      "GET",
      `/api/memories${suffix}`,
    );
  }
  /**
   * The session-start standing-rules briefing. Path is `/briefing`, not an id — the server
   * keeps this route above its `/:id` matcher. Returns `core` only unless `detail: "all"`.
   */
  getBriefing(
    params: { namespace?: string; detail?: string; max_chars?: number } = {},
  ) {
    const qs = new URLSearchParams();
    if (params.namespace !== undefined) qs.set("namespace", params.namespace);
    if (params.detail !== undefined) qs.set("detail", params.detail);
    if (params.max_chars !== undefined)
      qs.set("max_chars", String(params.max_chars));
    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request<{
      detail: string;
      count: number;
      core_count: number;
      other_standing: number;
      truncated: boolean;
      omitted: number;
      max_chars?: number;
      memories: unknown[];
    }>("GET", `/api/memories/briefing${suffix}`);
  }
  createMemory(memory: unknown) {
    return this.request<{ memory: unknown }>("POST", "/api/memories", memory);
  }
  getMemory(id: string) {
    return this.request<{ memory: unknown }>("GET", `/api/memories/${id}`);
  }
  updateMemory(id: string, update: unknown) {
    return this.request<{ memory: unknown }>(
      "PATCH",
      `/api/memories/${id}`,
      update,
    );
  }
  deleteMemory(id: string) {
    return this.request<{ deleted: unknown }>("DELETE", `/api/memories/${id}`);
  }
  batchUpdateMemories(where: unknown, update: unknown, batch_limit?: number) {
    return this.request<{ count: number }>("POST", "/api/memories/batch", {
      where,
      update,
      batch_limit,
    });
  }

  // ── Conversations (handoff digests) ─────────────────────────────────────
  ingestConversation(conversation: unknown) {
    return this.request<{ result: unknown }>(
      "POST",
      "/api/conversations",
      conversation,
    );
  }
  getConversation(conversationId: string, namespace?: string) {
    const qs = new URLSearchParams({ conversation_id: conversationId });
    if (namespace !== undefined) qs.set("namespace", namespace);
    return this.request<{ count: number; memories: unknown[] }>(
      "GET",
      `/api/conversations?${qs.toString()}`,
    );
  }

  // ── Relations ───────────────────────────────────────────────────────────
  listRelations(params: {
    entity_id?: string;
    namespace?: string;
    limit?: number;
    offset?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.entity_id !== undefined) qs.set("entity_id", params.entity_id);
    if (params.namespace !== undefined) qs.set("namespace", params.namespace);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));

    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request<{ count: number; relations: unknown[] }>(
      "GET",
      `/api/relations${suffix}`,
    );
  }
  createRelation(relation: unknown) {
    return this.request<{ relation: unknown }>(
      "POST",
      "/api/relations",
      relation,
    );
  }
  deleteRelation(id: string) {
    return this.request<{ deleted: unknown }>("DELETE", `/api/relations/${id}`);
  }

  // ── Context packs ───────────────────────────────────────────────────────
  /**
   * Task-scoped slice of the graph, packed under a token budget. Only the
   * params the caller set are sent; the server applies its own defaults.
   */
  getContext(
    opts: {
      task?: string;
      namespace?: string;
      budget_tokens?: number;
      full?: boolean;
    } = {},
  ): Promise<ContextPack> {
    const qs = new URLSearchParams();
    if (opts.task !== undefined) qs.set("task", opts.task);
    if (opts.namespace !== undefined) qs.set("namespace", opts.namespace);
    if (opts.budget_tokens !== undefined)
      qs.set("budget_tokens", String(opts.budget_tokens));
    if (opts.full !== undefined) qs.set("full", String(opts.full));
    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request<ContextPack>("GET", `/api/context${suffix}`);
  }

  // ── Search / graph / maintenance ────────────────────────────────────────
  search(params: {
    q: string;
    namespace?: string;
    type?: string;
    tags?: string[];
    limit?: number;
    min_terms?: number;
    engine?: string;
  }) {
    const qs = new URLSearchParams({ q: params.q });
    if (params.namespace !== undefined) qs.set("namespace", params.namespace);
    if (params.type !== undefined) qs.set("type", params.type);
    if (params.engine !== undefined) qs.set("engine", params.engine);
    if (params.tags !== undefined && params.tags.length)
      qs.set("tags", params.tags.join(","));
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.min_terms !== undefined)
      qs.set("min_terms", String(params.min_terms));
    return this.request<{
      count: number;
      terms?: string[];
      best_matched_terms?: number;
      partial?: boolean;
      results: unknown[];
    }>("GET", `/api/search?${qs.toString()}`);
  }
  traverseGraph(startId: string, depth?: number) {
    const qs = new URLSearchParams({ root: startId });
    if (depth !== undefined) qs.set("depth", String(depth));
    return this.request<unknown>("GET", `/api/graph?${qs.toString()}`);
  }
  pruneMemories() {
    return this.request<{ result: unknown }>("POST", "/api/prune-memories");
  }
}
