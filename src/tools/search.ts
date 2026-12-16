import type { McpServer } from "tmcp";
import * as v from "valibot";
import { SearchToolInput } from "@sepia/shared";
import { db } from "../db.ts";
import {
  MemoryError,
  recordTelemetrySafe,
  resolveSearchEngine,
  search,
  searchOptions,
  summarizeSearch,
} from "@sepia/shared";
import { safe, SEPIA_ICON, telemetrySession } from "./util.ts";

export function registerSearchTools(server: McpServer<any, any>) {
  server.tool(
    {
      name: "search",
      title: "Search Memory",
      description:
        "Unified keyword + metadata search across memories, entity names, and entity summaries. Multi-word queries are best-effort: rows matching more of your words rank first, and results are never emptied by one absent word. `partial: true` means no single row covered the whole query, and `best_matched_terms` reports the best coverage achieved — pass it back as `min_terms` when you want precision instead of recall.",
      icons: [SEPIA_ICON],
      schema: SearchToolInput,
      annotations: { readOnlyHint: true },
    },
    safe(
      SearchToolInput,
      async (args: v.InferInput<typeof SearchToolInput>) => {
        const user = server.ctx.custom?.user;
        if (!user) throw new Error("unauthenticated");
        const startedAt = Date.now();
        try {
          const hits = await search(db(), user.id, args);
          const summary = summarizeSearch(args.q, hits);
          // Snippets only — the full stored body must not ride along on every hit.
          const compactHits = hits.map((h) => ({
            kind: h.kind,
            id: h.id,
            ...(h.name !== undefined ? { name: h.name } : {}),
            type: h.type,
            importance: h.importance,
            updated_at: h.updated_at,
            namespace: h.namespace,
            snippet: h.snippet,
            score: h.score,
            matched_terms: h.matched_terms,
          }));
          const payload = { count: hits.length, ...summary, hits: compactHits };
          const latencyMs = Date.now() - startedAt;
          const resultChars = JSON.stringify(payload, null, 2).length;
          try {
            recordTelemetrySafe(db(), {
              ownerId: user.id,
              sessionHash: await telemetrySession(server.ctx),
              tool: "search",
              // The engine ACTUALLY used, not the one requested: the server default can
              // differ per call, and the A/B compares these values.
              engine: resolveSearchEngine(args),
              terms: summary.terms,
              bestMatchedTerms: summary.best_matched_terms,
              hitCount: hits.length,
              latencyMs,
              // Pretty-printed size safe() actually sends, so cost is measured.
              resultChars,
              queryText: args.q,
              hitIds: compactHits.map((h) => h.id),
              // The call AS MADE (limit, precision dial, filters, requested engine) —
              // never `q`, which is content and lives in queryText above.
              options: { ...searchOptions(args), outcome: "ok" },
            });
          } catch {
            // Telemetry must never turn a successful search into an error.
          }
          return payload;
        } catch (error) {
          // Single error event here (safe carries no telemetry config for
          // search, so successes above are never double-logged).
          try {
            recordTelemetrySafe(db(), {
              ownerId: user.id,
              sessionHash: await telemetrySession(server.ctx),
              tool: "search",
              engine: resolveSearchEngine(args),
              latencyMs: Date.now() - startedAt,
              resultChars: 0,
              options: {
                ...searchOptions(args),
                outcome: "error",
                error_code:
                  error instanceof MemoryError ? error.code : "error",
              },
            });
          } catch {
            // Telemetry must never surface an error to the caller.
          }
          throw error;
        }
      },
    ),
  );
}
