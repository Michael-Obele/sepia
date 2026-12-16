import type { McpServer } from "tmcp";
import * as v from "valibot";
import { SearchToolInput } from "@sepia/shared/schemas";
import type { SepiaClient } from "../client.ts";
import { safe, SEPIA_ICON } from "./util.ts";

export function registerSearchTools(
  server: McpServer<any, any>,
  client: SepiaClient,
) {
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
    safe(SearchToolInput, async (args: v.InferInput<typeof SearchToolInput>) => {
      const { count, results, terms, best_matched_terms, partial } =
        await client.search({
          q: args.q,
          namespace: args.namespace,
          type: args.type,
          tags: args.tags,
          limit: args.limit,
          min_terms: args.min_terms,
          engine: args.engine,
        });
      // REST returns full rows; MCP hits are compact (hub shape, no content).
      const hits = results.map((r) => {
        const h = r as Record<string, unknown>;
        return {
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
        };
      });
      return { count, terms, best_matched_terms, partial, hits };
    }),
  );
}
