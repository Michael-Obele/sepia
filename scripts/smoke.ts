/**
 * Headless JSON-RPC smoke test for the MCP server.
 *
 * Tests the protocol surface (initialize incl. instructions, tools/list,
 * auth) always; runs a full CRUD scenario in a throwaway namespace when
 * DATABASE_URL is set. Exits non-zero on any failure.
 *
 * Usage:
 *   bun run smoke                          # protocol tests against localhost:8484
 *   SMOKE_URL=https://... bun run smoke    # against a deployed server
 */
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../src/db.ts";
import { DOCS_VERSION, TOOL_NAMES } from "@sepia/shared";
import { AGENT_DOCS, describeMarkers, verdict } from "./docs-manifest.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SMOKE_URL ?? "http://localhost:8484/mcp";
const token = process.env.MCP_BEARER_TOKEN;
const hasDb = Boolean(process.env.DATABASE_URL);

let sessionId: string | null = null;
let nextId = 1;
let failures = 0;

function ok(label: string, detail = "") {
  console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ""}`);
}
function fail(label: string, detail = "") {
  failures++;
  console.error(`  ❌ ${label}${detail ? ` — ${detail}` : ""}`);
}
function check(label: string, cond: boolean, detail = "") {
  cond ? ok(label, detail) : fail(label, detail);
}

async function rpc(
  method: string,
  params?: unknown,
  opts: { notify?: boolean } = {},
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  if (token) headers["authorization"] = `Bearer ${token}`;
  const body = opts.notify
    ? { jsonrpc: "2.0", method, params }
    : { jsonrpc: "2.0", id: nextId++, method, params };
  const res = await fetch(BASE, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const sid = res.headers.get("mcp-session-id");
  if (sid) sessionId = sid;
  if (opts.notify) return null;

  // Streamable HTTP responses may be application/json OR text/event-stream —
  // TMCP uses SSE framing, so handle both.
  const raw = await res.text();
  let payload: unknown;
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream")) {
    const dataLine = raw.split("\n").find((line) => line.startsWith("data: "));
    if (!dataLine)
      throw new Error(`SSE response had no data line: ${raw.slice(0, 200)}`);
    payload = JSON.parse(dataLine.slice(6));
  } else {
    payload = JSON.parse(raw);
  }
  const json = payload as {
    result?: unknown;
    error?: { message?: string; code?: number };
  };
  if (json.error) throw new Error(`${json.error.message ?? json.error.code}`);
  return json.result;
}

async function callTool(name: string, args: Record<string, unknown>) {
  const result = (await rpc("tools/call", { name, arguments: args })) as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  const text = result.content?.find((c) => c.type === "text")?.text ?? "";
  if (result.isError) throw new Error(`tool ${name} returned error: ${text}`);
  return JSON.parse(text) as Record<string, unknown>;
}

/**
 * Call a tool that is EXPECTED to fail and return its error text. `callTool`
 * throws on isError, so negative cases (a duplicate name, a missing row) need
 * their own path — and their assertions are the point of the check.
 */
async function callToolError(name: string, args: Record<string, unknown>) {
  const result = (await rpc("tools/call", { name, arguments: args })) as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  const text = result.content?.find((c) => c.type === "text")?.text ?? "";
  if (!result.isError)
    throw new Error(`tool ${name} was expected to fail but succeeded: ${text}`);
  return text;
}

console.log(
  `smoke: ${BASE} (auth: ${token ? "bearer" : "none"}, db: ${hasDb ? "yes" : "no"})`,
);

// ── 1. Auth guard ───────────────────────────────────────────────────────────
if (token) {
  const res = await fetch(BASE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    }),
  });
  check("auth: 401 without token", res.status === 401, `status ${res.status}`);
} else {
  console.log("  ⏭  auth test skipped (MCP_BEARER_TOKEN not set)");
}

// ── 2. Protocol surface ─────────────────────────────────────────────────────
const init = (await rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "smoke-test", version: "0.0.1" },
})) as {
  instructions?: string;
  capabilities?: { tools?: unknown };
  serverInfo?: { name?: string };
};

check("initialize succeeds", Boolean(init));
check(
  "server name is 'sepia'",
  init.serverInfo?.name === "sepia",
  init.serverInfo?.name,
);
check(
  "instructions contract sent",
  typeof init.instructions === "string" && init.instructions.includes("RULE 0"),
  `${init.instructions?.slice(0, 40)}…`,
);
check("tools capability advertised", Boolean(init.capabilities?.tools));

await rpc("notifications/initialized", undefined, { notify: true });

const listed = (await rpc("tools/list")) as {
  tools?: Array<{ name: string; inputSchema?: { required?: string[] } }>;
};
const names = (listed.tools ?? []).map((t) => t.name);
for (const expected of TOOL_NAMES) {
  check(`tool: ${expected}`, names.includes(expected));
}
check("exactly 7 tools", names.length === 7, names.length.toString());

// `wake` is the FIRST call the contract sends every model to, so a broken one
// breaks the session before anything else has a chance to run.
const wake = (await callTool("wake", {})) as {
  awake?: boolean;
  ready?: boolean;
  db?: { ok?: boolean };
};
check(
  "wake reports ready",
  wake.awake === true && wake.ready === true && wake.db?.ok === true,
  JSON.stringify({ awake: wake.awake, ready: wake.ready, db: wake.db }),
);

// `prune_memories` deletes data, so `confirm` must be REQUIRED in the
// advertised schema — not merely documented. A weak model reaching for it as
// a "save" action is exactly what the rename + gate exist to stop.
const prune = listed.tools?.find((t) => t.name === "prune_memories");
check(
  "prune_memories requires confirm in its schema",
  prune?.inputSchema?.required?.includes("confirm") === true,
  JSON.stringify(prune?.inputSchema?.required ?? null),
);

// ── 3. CRUD scenario (requires DATABASE_URL) ────────────────────────────────
if (hasDb) {
  console.log("crud scenario (throwaway namespace):");
  const ns = `smoke-${Date.now()}`;
  try {
    const created = (await callTool("manage_namespace", {
      action: "create",
      name: ns,
    })) as {
      namespace: { id: string };
    };
    const nsId = created.namespace.id;
    ok("namespace create", ns);

    const ensured = (await callTool("manage_namespace", {
      action: "ensure",
      name: ns,
    })) as { created?: boolean; namespace?: { id: string } };
    check(
      "namespace ensure is idempotent on an existing name",
      ensured.created === false && ensured.namespace?.id === nsId,
      `created=${ensured.created}`,
    );

    const project = (await callTool("manage_entity", {
      action: "create",
      namespace: ns,
      entity: {
        name: "Smoke Project",
        type: "project",
        summary: "test",
        importance: 0.8,
        tags: ["smoke", "test"],
      },
    })) as { entity: { id: string; type: string; tags: string[] } };
    const toolEntity = (await callTool("manage_entity", {
      action: "create",
      namespace: ns,
      entity: { name: "Smoke Tool", type: "tool", importance: 0.6 },
    })) as { entity: { id: string } };
    const person = (await callTool("manage_entity", {
      action: "create",
      namespace: ns,
      entity: { name: "Smoke Person", type: "person", importance: 0.9 },
    })) as { entity: { id: string } };
    ok(
      "entity create ×3",
      [project.entity.id, toolEntity.entity.id, person.entity.id]
        .join(",")
        .slice(0, 12) + "…",
    );
    check(
      "entity tags stored",
      Array.isArray(project.entity.tags) &&
        project.entity.tags.includes("smoke"),
      JSON.stringify(project.entity.tags),
    );

    // Duplicate name → mapped already_exists through the REAL MCP transport,
    // never Drizzle's raw SQL (the 2026-10-11 incident).
    const dupText = await callToolError("manage_entity", {
      action: "create",
      namespace: ns,
      entity: { name: "Smoke Project", type: "project" },
    });
    check(
      "entity duplicate name → clean already_exists (no raw SQL)",
      dupText.startsWith("[already_exists]") &&
        dupText.includes("use action=update") &&
        !dupText.includes("insert into") &&
        !dupText.includes("Failed query"),
      dupText.slice(0, 120),
    );

    // Type normalization: unknown type → concept + tag.
    const weird = (await callTool("manage_entity", {
      action: "create",
      namespace: ns,
      entity: { name: "Smoke Weird", type: "svelte-pattern" },
    })) as { entity: { type: string; tags: string[] } };
    check(
      "entity type normalized (unknown → concept + tag)",
      weird.entity.type === "concept" &&
        Array.isArray(weird.entity.tags) &&
        weird.entity.tags.includes("svelte-pattern"),
      `${weird.entity.type} ${JSON.stringify(weird.entity.tags)}`,
    );

    // Batch update: reclassify all entities of a type in one call.
    const batch = (await callTool("manage_entity", {
      action: "batch_update",
      where: { type: "concept", namespace: ns },
      update: { type: "project", tags: ["reclassified"] },
    })) as { count: number };
    check(
      "entity batch_update (reclassify concept → project)",
      batch.count === 1,
      `${batch.count} updated`,
    );

    await callTool("manage_relation", {
      action: "create",
      relation: {
        source_id: project.entity.id,
        target_id: toolEntity.entity.id,
        relation_type: "uses",
        weight: 0.9,
      },
    });
    await callTool("manage_relation", {
      action: "create",
      relation: {
        source_id: person.entity.id,
        target_id: project.entity.id,
        relation_type: "owns",
        weight: 0.9,
      },
    });
    // Upsert: same relation, new weight → should update, not duplicate.
    await callTool("manage_relation", {
      action: "create",
      relation: {
        source_id: project.entity.id,
        target_id: toolEntity.entity.id,
        relation_type: "uses",
        weight: 0.5,
      },
    });
    const relList = (await callTool("manage_relation", {
      action: "list",
      entity_id: project.entity.id,
    })) as {
      relations: unknown[];
    };
    check(
      "relation create + upsert (no dupes)",
      relList.relations.length === 2,
      `${relList.relations.length} relations`,
    );

    const mem = (await callTool("manage_memory", {
      action: "create",
      memory: {
        content:
          "Smoke memory: the project uses the tool for testing cold starts",
        type: "fact",
        importance: 0.7,
        namespace: ns,
        entity_ids: [project.entity.id, toolEntity.entity.id],
        tags: ["smoke", "cold-start"],
      },
    })) as { memory: { id: string } };
    ok("memory create (linked to 2 entities)");

    const fetched = (await callTool("manage_memory", {
      action: "get",
      id: mem.memory.id,
    })) as {
      memory: { entities: unknown[] };
    };
    check("memory get includes links", fetched.memory.entities.length === 2);

    // ── Standing rules: the session-start briefing ──────────────────────────
    // A standing constraint cannot be found by keyword search (relevance is measured
    // against a task that has not been scoped yet), so `briefing` is the one read that
    // must happen unconditionally. It gets its OWN throwaway namespace: seeding it into
    // the CRUD namespace would perturb that scenario's importance counts (and vice versa),
    // which is exactly the coupling that made an earlier version of this check fail.
    const briefNs = `smoke-brief-${Date.now()}`;
    await callTool("manage_namespace", { action: "create", name: briefNs });
    try {
      // Tagged `always` at importance 0.2 — core via the TAG, not via importance. That is
      // the leg of the predicate that exists for global rules sitting below 0.9.
      await callTool("manage_memory", {
        action: "create",
        memory: {
          content:
            "Smoke standing rule: state the download size before any build or install",
          type: "instruction",
          importance: 0.2,
          namespace: briefNs,
          tags: ["always"],
        },
      });
      // Higher importance than the rule, but a fact and untagged: the briefing covers
      // behaviour, not knowledge, so this must NOT appear.
      await callTool("manage_memory", {
        action: "create",
        memory: {
          content: "Smoke high-importance fact that is not a standing rule",
          type: "fact",
          importance: 0.99,
          namespace: briefNs,
        },
      });
      // NOT core (0.5, untagged): the tail. Proves the default scope excludes it and
      // `detail: "all"` picks it up.
      await callTool("manage_memory", {
        action: "create",
        memory: {
          content:
            "Smoke situational rule that should only appear at detail=all",
          type: "instruction",
          importance: 0.5,
          namespace: briefNs,
        },
      });
      const briefing = (await callTool("manage_memory", {
        action: "briefing",
        namespace: briefNs,
      })) as {
        detail: string;
        count: number;
        core_count: number;
        other_standing: number;
        truncated: boolean;
        omitted: number;
        max_chars?: number;
        memories: Array<{ id: string; content: string; core: boolean }>;
      };
      check(
        "briefing returns the documented shape",
        typeof briefing.count === "number" &&
          typeof briefing.core_count === "number" &&
          typeof briefing.other_standing === "number" &&
          typeof briefing.truncated === "boolean" &&
          typeof briefing.omitted === "number" &&
          Array.isArray(briefing.memories),
        `count=${briefing.count} core=${briefing.core_count}`,
      );
      check(
        "briefing defaults to core, and is quiet about it",
        briefing.detail === "core" &&
          briefing.max_chars === undefined &&
          briefing.truncated === false &&
          briefing.omitted === 0,
        `detail=${briefing.detail} truncated=${briefing.truncated} omitted=${briefing.omitted}`,
      );
      check(
        "briefing covers standing rules only (the fact is excluded)",
        briefing.count === 1 && briefing.core_count === 1,
        `count=${briefing.count} core=${briefing.core_count}`,
      );
      check(
        "briefing reports the tail it did NOT return",
        briefing.other_standing === 1,
        `other_standing=${briefing.other_standing}`,
      );
      check(
        "briefing surfaces an `always` rule at low importance as core",
        briefing.memories[0]?.core === true &&
          briefing.memories[0]?.content.includes("download size") &&
          typeof briefing.memories[0]?.id === "string",
        `core=${briefing.memories[0]?.core}`,
      );
      check(
        "briefing reports no truncation when everything fits",
        briefing.truncated === false && briefing.omitted === 0,
        `truncated=${briefing.truncated} omitted=${briefing.omitted}`,
      );

      // Escalation path: the tail is one flag away.
      const briefAll = (await callTool("manage_memory", {
        action: "briefing",
        namespace: briefNs,
        detail: "all",
      })) as {
        detail: string;
        count: number;
        core_count: number;
        max_chars?: number;
        memories: Array<{ content: string }>;
      };
      check(
        "briefing detail=all adds the tail (and only then a budget)",
        briefAll.detail === "all" &&
          briefAll.count === 2 &&
          briefAll.core_count === 1 &&
          typeof briefAll.max_chars === "number" &&
          briefAll.memories.some((m) => m.content.includes("situational")),
        `count=${briefAll.count} core=${briefAll.core_count} max_chars=${briefAll.max_chars}`,
      );

      // REST route-order regression: `/api/memories/briefing` must be matched BEFORE the
      // `/:id` route, which would otherwise swallow "briefing" and 422 on uuidParam.
      const briefRest = await fetch(
        `${BASE.replace(/\/mcp$/, "")}/api/memories/briefing?namespace=${encodeURIComponent(briefNs)}`,
        { headers: token ? { authorization: `Bearer ${token}` } : {} },
      );
      const briefRestJson = (await briefRest.json()) as { core_count?: number };
      check(
        "REST briefing route resolves (not the /:id matcher)",
        briefRest.status === 200 && briefRestJson.core_count === 1,
        `status ${briefRest.status}, core=${briefRestJson.core_count}`,
      );

      // The new `detail` param is validated, not silently coerced.
      const briefBad = await fetch(
        `${BASE.replace(/\/mcp$/, "")}/api/memories/briefing?detail=everything`,
        { headers: token ? { authorization: `Bearer ${token}` } : {} },
      );
      check(
        "REST briefing rejects an unknown detail value",
        briefBad.status === 422,
        `status ${briefBad.status}`,
      );
    } finally {
      try {
        await callTool("manage_namespace", { action: "delete", name: briefNs });
      } catch {
        /* best-effort cleanup so re-runs stay green */
      }
    }

    const searchRes = (await callTool("search", {
      q: "cold starts",
      namespace: ns,
    })) as { hits: unknown[] };
    check(
      "search finds memory",
      searchRes.hits.length > 0,
      `${searchRes.hits.length} hits`,
    );
    const firstHit = (searchRes.hits[0] ?? {}) as {
      snippet?: unknown;
      content?: unknown;
    };
    check(
      "MCP search hits are snippet-only (full content via get)",
      typeof firstHit.snippet === "string" && firstHit.content === undefined,
      `snippet=${typeof firstHit.snippet} content=${typeof firstHit.content}`,
    );

    // Regression: multi-word queries must match ANY word order, not just the
    // verbatim phrase. "starts cold" is reversed vs the content.
    const searchRes2 = (await callTool("search", {
      q: "starts cold",
      namespace: ns,
    })) as { hits: unknown[] };
    check(
      "search matches word order-independently",
      searchRes2.hits.length > 0,
      `${searchRes2.hits.length} hits`,
    );

    // Regression (the reported bug): a multi-word query used to return 0 hits
    // whenever ANY word was absent, so agents concluded "no memories exist".
    // "deploy pipeline" appear nowhere in this namespace — the memory covering
    // "cold"/"starts" must still come back, flagged as a partial match.
    const partialSearch = (await callTool("search", {
      q: "cold starts deploy pipeline",
      namespace: ns,
    })) as {
      hits: Array<{ matched_terms?: number }>;
      terms?: string[];
      best_matched_terms?: number;
      partial?: boolean;
    };
    check(
      "search never returns 0 for one absent word",
      partialSearch.hits.length > 0,
      `${partialSearch.hits.length} hits`,
    );
    check(
      "search flags partial coverage",
      partialSearch.partial === true,
      `partial=${partialSearch.partial} terms=${partialSearch.terms?.length}`,
    );
    check(
      "search hits report matched_terms",
      partialSearch.hits[0]?.matched_terms === 2,
      `matched_terms=${partialSearch.hits[0]?.matched_terms}`,
    );
    check(
      "search reports best_matched_terms",
      partialSearch.best_matched_terms === 2,
      `best_matched_terms=${partialSearch.best_matched_terms}`,
    );

    // The precision dial: a coverage floor, applied before the LIMIT.
    const filteredSearch = (await callTool("search", {
      q: "cold starts deploy pipeline",
      namespace: ns,
      min_terms: 2,
    })) as {
      count: number;
      hits: Array<{ matched_terms?: number }>;
    };
    check(
      "search min_terms applies a coverage floor",
      filteredSearch.count <= partialSearch.hits.length &&
        filteredSearch.hits.every((h) => (h.matched_terms ?? 0) >= 2),
      `${filteredSearch.count} hits (unfiltered ${partialSearch.hits.length})`,
    );

    // The floor must actually FLOOR. A threshold above the achievable coverage has
    // to return nothing — without this, the check above still passes if `min_terms`
    // is silently ignored, which is exactly how a test stops testing anything.
    const overFiltered = (await callTool("search", {
      q: "cold starts deploy pipeline",
      namespace: ns,
      min_terms: 3,
    })) as { count: number };
    check(
      "search min_terms above the ceiling returns nothing",
      overFiltered.count === 0,
      `${overFiltered.count} hits (ceiling is ${partialSearch.best_matched_terms})`,
    );

    // Tag search: filter by tag across memories + entities.
    const tagSearch = (await callTool("search", {
      q: "",
      namespace: ns,
      tags: ["smoke"],
    })) as { hits: unknown[] };
    check(
      "search by tag",
      tagSearch.hits.length >= 2,
      `${tagSearch.hits.length} hits`,
    );

    // ── Context pack: budgeted by default, uncapped on request ──────────────
    const ctx = (await callTool("manage_memory", {
      action: "context",
      namespace: ns,
      task: "cold starts",
    })) as {
      mode: string;
      budget_tokens: number | null;
      tokens: number;
      total_items: number;
      returned: number;
      items: unknown[];
    };
    check(
      "context defaults to budget mode with the default budget",
      ctx.mode === "budget" &&
        ctx.budget_tokens === 800 &&
        ctx.tokens <= 800 &&
        ctx.returned === ctx.items.length,
      `mode=${ctx.mode} budget=${ctx.budget_tokens} tokens=${ctx.tokens} items=${ctx.returned}/${ctx.total_items}`,
    );
    const ctxFull = (await callTool("manage_memory", {
      action: "context",
      namespace: ns,
      full: true,
    })) as {
      mode: string;
      budget_tokens: number | null;
      truncated: boolean;
      items: Array<{ content: string }>;
      text: string;
    };
    check(
      "context full mode has no budget and returns content",
      ctxFull.mode === "full" &&
        ctxFull.budget_tokens === null &&
        ctxFull.truncated === false &&
        ctxFull.items.length >= ctx.items.length &&
        ctxFull.items.some((i) => i.content.includes("cold starts")),
      `mode=${ctxFull.mode} budget=${ctxFull.budget_tokens} items=${ctxFull.items.length}`,
    );

    // Memory batch_update: reclassify by content match.
    const memBatch = (await callTool("manage_memory", {
      action: "batch_update",
      where: { q: "cold starts", namespace: ns },
      update: { type: "observation", tags: ["reclassified"] },
    })) as { count: number };
    check(
      "memory batch_update (reclassify by q)",
      memBatch.count === 1,
      `${memBatch.count} updated`,
    );

    const trav = (await callTool("manage_relation", {
      action: "traverse",
      start_id: project.entity.id,
      depth: 2,
    })) as {
      nodes: unknown[];
      edges: unknown[];
    };
    check(
      "manage_relation action=traverse depth 2",
      trav.nodes.length === 3 && trav.edges.length === 2,
      `${trav.nodes.length} nodes, ${trav.edges.length} edges`,
    );

    await callTool("manage_memory", {
      action: "update",
      id: mem.memory.id,
      update: { importance: 0.2, entity_ids: [] },
    });
    const requery = (await callTool("manage_memory", {
      action: "query",
      namespace: ns,
      importance_min: 0.5,
    })) as {
      memories: unknown[];
    };
    check(
      "memory update (importance + unlink)",
      requery.memories.length === 0,
      `${requery.memories.length} at importance ≥ 0.5 (expected 0)`,
    );

    // ── Credential-shaped tokens are masked on write ────────────────────────
    const fakeKey = "sepia_" + "SmokeTestKey".repeat(3);
    const secretMem = (await callTool("manage_memory", {
      action: "create",
      memory: {
        content: `Smoke secret marker ${fakeKey} must never be stored verbatim`,
        namespace: ns,
      },
    })) as { memory: { id: string; content: string } };
    check(
      "memory create masks a sepia_ token",
      secretMem.memory.content.includes("[redacted:secret]") &&
        !secretMem.memory.content.includes(fakeKey),
      `masked=${secretMem.memory.content.includes("[redacted:secret]")}`,
    );
    const storedSecret = (await callTool("manage_memory", {
      action: "get",
      id: secretMem.memory.id,
    })) as { memory: { content: string } };
    check(
      "the masked token is what persists",
      storedSecret.memory.content.includes("[redacted:secret]") &&
        !storedSecret.memory.content.includes(fakeKey),
      `masked=${storedSecret.memory.content.includes("[redacted:secret]")}`,
    );
    await callTool("manage_memory", {
      action: "delete",
      id: secretMem.memory.id,
    });

    // REGRESSION (2026-09-29 silent-arg-drop): `q` used to be missing from
    // MemoryToolInput, so it was stripped before the handler and the query
    // returned the unfiltered top-20 — plausible-looking, so nobody noticed.
    // A nonsense keyword must yield 0 rows, never the top of the list.
    const nonsenseQ = (await callTool("manage_memory", {
      action: "query",
      namespace: ns,
      q: "zzzqqqnonexistent987654",
    })) as { memories: unknown[] };
    check(
      "memory query honors q (nonsense keyword → 0 rows)",
      nonsenseQ.memories.length === 0,
      `${nonsenseQ.memories.length} rows (expected 0; a nonzero count means q was dropped)`,
    );

    // A REAL keyword must survive the same path — filtering to zero both ways
    // would pass if q were wired to match nothing.
    const realQ = (await callTool("manage_memory", {
      action: "query",
      namespace: ns,
      q: "cold starts",
    })) as { memories: unknown[] };
    check(
      "memory query honors q (real keyword → matches)",
      realQ.memories.length >= 1,
      `${realQ.memories.length} rows (expected ≥ 1)`,
    );

    // `prune_memories` is destructive, so `confirm: true` is mandatory —
    // a call without it must be rejected.
    let confirmRejected = false;
    try {
      await callTool("prune_memories", {});
    } catch {
      confirmRejected = true;
    }
    check("prune_memories rejects a missing confirm", confirmRejected);

    const pruned = (await callTool("prune_memories", {
      confirm: true,
    })) as {
      archived_stale: number;
    };
    check("prune_memories runs", typeof pruned.archived_stale === "number");

    // ── Conversation migration: manage_memory action=ingest ────────────────
    const ingest = (await callTool("manage_memory", {
      action: "ingest",
      conversation: {
        summary:
          "# Smoke handoff digest\nDecided to use Bun for cold start. Open question: migrate auth?",
        conversation_id: "smoke-conv-1",
        title: "Smoke handoff — Bun cold start",
        status: "active",
        decisions: ["Chose Bun over Node because cold start matters"],
        preferences: ["Prefers tabs over spaces"],
        instructions: ["Always run bun check before committing"],
        observations: ["Error E123: exact stack trace"],
        open_questions: ["Should we add a 5th memory type?"],
        entities: [
          { name: "Smoke Project", type: "project" },
          { name: "Smoke Tool", type: "tool" },
        ],
        source: { ai: "smoke-test", ref: "https://example.com/session" },
        tags: ["smoke", "migration"],
        namespace: ns,
      },
    })) as {
      digest_id: string;
      conversation_id: string;
      memories_created: number;
      entities_created: number;
      entities_linked: number;
    };
    check(
      "ingest creates bundle (digest + 5 constituents)",
      ingest.memories_created === 6,
      `${ingest.memories_created} memories`,
    );
    check(
      "ingest find-or-create entities (1 existing, 0 new)",
      ingest.entities_created === 0,
      `${ingest.entities_created} created`,
    );
    check(
      "ingest links entities",
      ingest.entities_linked === 2,
      `${ingest.entities_linked} linked`,
    );

    const digestSearch = (await callTool("search", {
      q: "",
      namespace: ns,
      tags: ["conversation"],
    })) as { hits: unknown[] };
    check(
      "digest discoverable via tags=[conversation]",
      digestSearch.hits.length === 1,
      `${digestSearch.hits.length} hits`,
    );

    const decisionSearch = (await callTool("search", {
      q: "cold start",
      namespace: ns,
      tags: ["decision"],
    })) as { hits: unknown[] };
    check(
      "constituent discoverable via tags=[decision]",
      decisionSearch.hits.length >= 1,
      `${decisionSearch.hits.length} hits`,
    );

    const openQ = (await callTool("manage_memory", {
      action: "query",
      namespace: ns,
      tags: ["open-question"],
    })) as { memories: unknown[] };
    check(
      "open questions tagged open-question",
      openQ.memories.length === 1,
      `${openQ.memories.length} memories`,
    );

    const digestGet = (await callTool("manage_memory", {
      action: "get",
      id: ingest.digest_id,
    })) as {
      memory: { metadata: Record<string, unknown>; tags: string[] };
    };
    check(
      "digest metadata has kind + conversation_id + source",
      digestGet.memory.metadata?.kind === "conversation" &&
        digestGet.memory.metadata?.conversation_id === "smoke-conv-1" &&
        digestGet.memory.metadata?.source_ai === "smoke-test",
      JSON.stringify(digestGet.memory.metadata),
    );
    check(
      "digest metadata has title + status",
      digestGet.memory.metadata?.title === "Smoke handoff — Bun cold start" &&
        digestGet.memory.metadata?.status === "active",
      JSON.stringify(digestGet.memory.metadata),
    );
    check(
      "digest auto-tagged conversation",
      Array.isArray(digestGet.memory.tags) &&
        digestGet.memory.tags.includes("conversation"),
      JSON.stringify(digestGet.memory.tags),
    );

    // REST regression: getConversation must not 500 — jsonb_build_object with
    // a bare param fails in prepared statements; the fix uses a JSON literal
    // with an explicit ::jsonb cast.
    const restBase = BASE.replace(/\/mcp$/, "");
    const convRes = await fetch(
      `${restBase}/api/conversations?conversation_id=smoke-conv-1`,
      { headers: token ? { authorization: `Bearer ${token}` } : {} },
    );
    const convJson = (await convRes.json()) as { count?: number };
    check(
      "REST getConversation returns digest + constituents",
      convRes.status === 200 && convJson.count === 6,
      `status ${convRes.status}, count ${convJson.count}`,
    );

    // Telemetry surface. The summary must report its own COVERAGE honestly —
    // correlated searches can never exceed total searches, and uncorrelated calls
    // are reported as such rather than bucketed into a synthetic session.
    const telSettings = await fetch(`${restBase}/api/telemetry/settings`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    const telSettingsJson = (await telSettings.json()) as { tier?: string };
    check(
      "REST telemetry settings respond",
      telSettings.status === 200 && typeof telSettingsJson.tier === "string",
      `status ${telSettings.status}, tier ${telSettingsJson.tier}`,
    );
    const telSummary = await fetch(`${restBase}/api/telemetry/summary`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    const telSummaryJson = (await telSummary.json()) as {
      searches?: number;
      correlated_searches?: number;
      zero_result?: number;
      zero_bare?: number;
      zero_precision?: number;
      zero_filtered?: number;
      zero_unknown?: number;
      retried_after_zero?: number;
      avg_coverage?: number | null;
      loop_metrics_reliable?: boolean;
    };
    check(
      "REST telemetry summary reports coverage honestly",
      telSummary.status === 200 &&
        typeof telSummaryJson.searches === "number" &&
        typeof telSummaryJson.correlated_searches === "number" &&
        (telSummaryJson.correlated_searches ?? 0) <=
          (telSummaryJson.searches ?? 0),
      `status ${telSummary.status}, searches=${telSummaryJson.searches}, correlated=${telSummaryJson.correlated_searches}`,
    );
    // The classification is the whole point of the `options` column: every
    // empty result lands in exactly one cause, so a bare (true) failure can
    // never be inflated by precision- or filter-misses — and a row recorded
    // before options existed is reported as unknowable instead of guessed.
    check(
      "REST telemetry summary classifies every empty result",
      telSummary.status === 200 &&
        typeof telSummaryJson.zero_bare === "number" &&
        (telSummaryJson.zero_bare ?? 0) +
          (telSummaryJson.zero_precision ?? 0) +
          (telSummaryJson.zero_filtered ?? 0) +
          (telSummaryJson.zero_unknown ?? 0) ===
          (telSummaryJson.zero_result ?? -1) &&
        telSummaryJson.avg_coverage !== undefined &&
        typeof telSummaryJson.retried_after_zero === "number",
      `bare=${telSummaryJson.zero_bare} precision=${telSummaryJson.zero_precision} filtered=${telSummaryJson.zero_filtered} unknown=${telSummaryJson.zero_unknown} zero=${telSummaryJson.zero_result} avg=${telSummaryJson.avg_coverage} retried=${telSummaryJson.retried_after_zero}`,
    );
    check(
      "REST telemetry summary reports loop_metrics_reliable",
      typeof telSummaryJson.loop_metrics_reliable === "boolean",
      `loop_metrics_reliable=${telSummaryJson.loop_metrics_reliable}`,
    );
    const telBadTier = await fetch(`${restBase}/api/telemetry/settings`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ tier: "everything" }),
    });
    check(
      "REST telemetry rejects an unknown tier",
      telBadTier.status === 422,
      `status ${telBadTier.status}`,
    );

    // ── Export / import round-trip (throwaway namespace only) ──────────────
    const authHeaders: Record<string, string> = token
      ? { authorization: `Bearer ${token}` }
      : {};
    const exportRes = await fetch(`${restBase}/api/export`, {
      headers: authHeaders,
    });
    const exportJson = (await exportRes.json()) as {
      counts?: Record<string, number>;
      memories?: Array<{ namespace?: string }>;
    };
    check(
      "REST export returns the bundle with exact counts",
      exportRes.status === 200 &&
        typeof exportJson.counts?.memories === "number" &&
        exportJson.memories?.some((m) => m.namespace === ns) === true,
      `status ${exportRes.status} memories=${exportJson.counts?.memories}`,
    );
    const ndRes = await fetch(`${restBase}/api/export?format=ndjson`, {
      headers: authHeaders,
    });
    const ndRecords = (await ndRes.text())
      .split("\n")
      .filter((line) => line.trim())
      .map(
        (line) =>
          JSON.parse(line) as {
            kind: string;
            data?: { namespace?: string; name?: string };
          },
      );
    check(
      "REST export ndjson is tagged records ending in counts",
      ndRes.status === 200 &&
        ndRecords.length > 0 &&
        ndRecords.every((r) => typeof r.kind === "string") &&
        ndRecords[ndRecords.length - 1]?.kind === "counts",
      `status ${ndRes.status} records=${ndRecords.length}`,
    );
    // Re-import only this namespace's records in skip mode: a no-op round-trip
    // that cannot touch another namespace or account.
    const ioLines = ndRecords.filter(
      (r) =>
        r.kind === "counts" ||
        (r.kind === "namespace" && r.data?.name === ns) ||
        (r.kind === "memory" && r.data?.namespace === ns),
    );
    const importRes = await fetch(`${restBase}/api/import?mode=skip`, {
      method: "POST",
      headers: {
        "content-type": "application/x-ndjson",
        ...authHeaders,
      },
      body: ioLines.map((r) => JSON.stringify(r)).join("\n"),
    });
    const importJson = (await importRes.json()) as {
      memories?: { skipped?: number; inserted?: number };
    };
    check(
      "REST import ndjson in skip mode is a no-op round-trip",
      importRes.status === 200 &&
        (importJson.memories?.skipped ?? 0) >= 1 &&
        (importJson.memories?.inserted ?? 0) === 0,
      `status ${importRes.status} skipped=${importJson.memories?.skipped} inserted=${importJson.memories?.inserted}`,
    );
    const badFormat = await fetch(`${restBase}/api/export?format=csv`, {
      headers: authHeaders,
    });
    check(
      "REST export rejects an unknown format",
      badFormat.status === 422,
      `status ${badFormat.status}`,
    );

    await callTool("manage_namespace", { action: "delete", name: ns });
    ok("namespace delete (cascade cleanup)");
  } catch (error) {
    fail(
      "crud scenario",
      error instanceof Error ? error.message : String(error),
    );
    // Best-effort cleanup so re-runs stay green.
    try {
      await callTool("manage_namespace", { action: "delete", name: ns });
    } catch {
      /* namespace may not exist */
    }
  }
} else {
  console.log("  ⏭  crud scenario skipped (set DATABASE_URL)");
  // Validate the lib layer against a live DB if present — nothing more to do.
  try {
    db();
  } catch {
    /* expected without DATABASE_URL */
  }
}

// ── Agent-facing docs carry exactly ONE version ───────────────────────────
// Local file check — no server, no DB. Two markers disagreeing inside one file
// (a frozen `version: "1.0.0"` beside a current body marker) is exactly how
// VS Code, Cursor and SKILL.md went stale while the other editors refreshed;
// the old check hid it by reading only the first marker it found.
console.log("\nagent-facing docs");
for (const doc of AGENT_DOCS) {
  const v = verdict(join(ROOT, doc.path), doc.markers, DOCS_VERSION);
  const detail =
    v.state === "ok"
      ? describeMarkers(v.found)
      : v.state === "absent"
        ? "file declared in scripts/docs-manifest.ts does not exist"
        : v.state === "unmarked"
          ? `${v.missing.join(", ")} marker missing — ${describeMarkers(v.found)}`
          : v.state === "conflict"
            ? `markers disagree — ${describeMarkers(v.found)}`
            : `${describeMarkers(v.found)} → ${DOCS_VERSION} (run bun run scripts/stamp-docs-version.ts)`;
  check(`${doc.path} carries ${DOCS_VERSION}`, v.state === "ok", detail);
}

console.log(
  failures === 0
    ? "\n🎉 all smoke tests passed"
    : `\n💥 ${failures} failure(s)`,
);
process.exit(failures === 0 ? 0 : 1);
