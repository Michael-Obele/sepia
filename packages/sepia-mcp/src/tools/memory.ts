import type { McpServer } from "tmcp";
import * as v from "valibot";
// filter-sets helpers come from the barrel (pure constants; the stdio package
// already loads it for MEMORY_CONTRACT in index.ts).
import {
  DEFAULT_NAMESPACE,
  echoQueryFilters,
  MEMORY_QUERY_FILTERS,
  MemoryError,
} from "@sepia/shared";
import { MemoryToolInput } from "@sepia/shared/schemas";
import type { SepiaClient } from "../client.ts";
import { safe, SEPIA_ICON } from "./util.ts";

/** Top-level namespace is canonical; nested is a legacy alias. Both differing = caller error.
 *  The stdio safe() does not prefix MemoryError codes (the hub's does), so the message carries it. */
function resolveNamespace(
  topLevel: string | undefined,
  nested: string | undefined,
): string {
  if (topLevel !== undefined && nested !== undefined && topLevel !== nested) {
    throw new MemoryError(
      "invalid_input",
      `[invalid_input] conflicting namespaces: top-level namespace '${topLevel}' does not match nested namespace '${nested}' — pass only one`,
    );
  }
  return topLevel ?? nested ?? DEFAULT_NAMESPACE;
}

export function registerMemoryTools(
  server: McpServer<any, any>,
  client: SepiaClient,
) {
  server.tool(
    {
      name: "manage_memory",
      title: "Manage Memories",
      description:
        "Create, get, update, delete, query, briefing, context, batch-update, or ingest memories — knowledge fragments with importance scoring, plus conversation handoff digests.",
      icons: [SEPIA_ICON],
      schema: MemoryToolInput,
    },
    safe(MemoryToolInput, async (args: v.InferInput<typeof MemoryToolInput>) => {
      switch (args.action) {
        case "create": {
          if (!args.memory) throw new Error("action=create requires memory");
          return {
            action: "create",
            memory: await client.createMemory({
              ...args.memory,
              namespace: resolveNamespace(
                args.namespace,
                args.memory.namespace,
              ),
            }),
          };
        }
        case "get": {
          if (!args.id) throw new Error("action=get requires id");
          return {
            action: "get",
            memory: await client.getMemory(args.id),
          };
        }
        case "update": {
          if (!args.id) throw new Error("action=update requires id");
          if (!args.update) throw new Error("action=update requires update");
          return {
            action: "update",
            memory: await client.updateMemory(args.id, args.update),
          };
        }
        case "delete": {
          if (!args.id) throw new Error("action=delete requires id");
          return {
            action: "delete",
            deleted: await client.deleteMemory(args.id),
          };
        }
        case "query": {
          const { count, memories } = await client.queryMemories({
            type: args.type,
            namespace: args.namespace ?? DEFAULT_NAMESPACE,
            importance_min: args.importance_min,
            archived: args.archived,
            tags: args.tags,
            // q + offset forwarded — dropping either here was the 2026-09-29
            // incident (params accepted by the schema, ignored by the handler).
            q: args.q,
            offset: args.offset,
            limit: args.limit,
          });
          // G5: echo keyed by the DECLARED set — same shape as the hub.
          const { filters_applied, ignored } = echoQueryFilters(
            {
              ...(args as Record<string, unknown>),
              namespace: args.namespace ?? DEFAULT_NAMESPACE,
            },
            MEMORY_QUERY_FILTERS,
            MemoryToolInput.entries,
          );
          return {
            action: "query",
            count,
            filters_applied,
            ...(ignored.length ? { ignored } : {}),
            memories,
          };
        }
        case "briefing": {
          return {
            action: "briefing",
            ...(await client.getBriefing({
              namespace: args.namespace ?? DEFAULT_NAMESPACE,
              detail: args.detail,
              max_chars: args.max_chars,
            })),
          };
        }
        case "context": {
          return {
            action: "context",
            ...(await client.getContext({
              task: args.task,
              namespace: args.namespace,
              budget_tokens: args.budget_tokens,
              full: args.full,
            })),
          };
        }
        case "batch_update": {
          if (!args.where)
            throw new Error("action=batch_update requires where");
          if (!args.update)
            throw new Error("action=batch_update requires update");
          return {
            action: "batch_update",
            ...(await client.batchUpdateMemories(
              args.where,
              args.update,
              args.batch_limit,
            )),
          };
        }
        case "ingest": {
          if (!args.conversation) {
            throw new Error("action=ingest requires conversation");
          }
          return {
            action: "ingest",
            ...(await client.ingestConversation({
              ...args.conversation,
              namespace: resolveNamespace(
                args.namespace,
                args.conversation.namespace,
              ),
            })),
          };
        }
      }
    }),
  );
}
