import type { McpServer } from "tmcp";
import * as v from "valibot";
import { MemoryToolInput } from "@sepia/shared";
import { db } from "../db.ts";
import {
  batchUpdateMemories,
  createMemory,
  DEFAULT_NAMESPACE,
  deleteMemory,
  echoQueryFilters,
  getBriefing,
  getContext,
  getMemory,
  ingestConversation,
  MEMORY_QUERY_FILTERS,
  MemoryError,
  queryMemories,
  updateMemory,
} from "@sepia/shared";
import { safe, SEPIA_ICON } from "./util.ts";

/** Top-level namespace is canonical; nested is a legacy alias. Both differing = caller error. */
function resolveNamespace(
  topLevel: string | undefined,
  nested: string | undefined,
): string {
  if (topLevel !== undefined && nested !== undefined && topLevel !== nested) {
    throw new MemoryError(
      "invalid_input",
      `conflicting namespaces: top-level namespace '${topLevel}' does not match nested namespace '${nested}' — pass only one`,
    );
  }
  return topLevel ?? nested ?? DEFAULT_NAMESPACE;
}

export function registerMemoryTools(server: McpServer<any, any>) {
  server.tool(
    {
      name: "manage_memory",
      title: "Manage Memories",
      description:
        "Create, get, update, delete, query, batch-update, or ingest memories — knowledge fragments with importance scoring, conversation handoff digests, and budgeted task context packs.",
      icons: [SEPIA_ICON],
      schema: MemoryToolInput,
    },
    safe(
      MemoryToolInput,
      async (args: v.InferInput<typeof MemoryToolInput>) => {
        const user = server.ctx.custom?.user;
        if (!user) throw new Error("unauthenticated");
        const sql = db();
        switch (args.action) {
          case "create": {
            if (!args.memory) throw new Error("action=create requires memory");
            const source =
              server.ctx.sessionInfo?.clientInfo?.name ?? "unknown-client";
            return {
              action: "create",
              memory: await createMemory(
                sql,
                user.id,
                {
                  ...args.memory,
                  namespace: resolveNamespace(
                    args.namespace,
                    args.memory.namespace,
                  ),
                },
                source,
                user.plan,
              ),
            };
          }
          case "get": {
            if (!args.id) throw new Error("action=get requires id");
            return {
              action: "get",
              memory: await getMemory(sql, user.id, args.id),
            };
          }
          case "update": {
            if (!args.id) throw new Error("action=update requires id");
            if (!args.update) throw new Error("action=update requires update");
            return {
              action: "update",
              memory: await updateMemory(sql, user.id, args.id, args.update),
            };
          }
          case "delete": {
            if (!args.id) throw new Error("action=delete requires id");
            return {
              action: "delete",
              deleted: await deleteMemory(sql, user.id, args.id),
            };
          }
          case "query": {
            const memories = await queryMemories(sql, user.id, {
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
            // G5: echo keyed by the DECLARED set (filter-sets.ts), so a dropped
            // filter shows as null instead of looking applied. `ignored` names
            // present-but-inapplicable params (wrong-action class).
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
              count: memories.length,
              filters_applied,
              ...(ignored.length ? { ignored } : {}),
              memories,
            };
          }
          case "briefing": {
            return {
              action: "briefing",
              ...(await getBriefing(sql, user.id, {
                namespace: args.namespace ?? DEFAULT_NAMESPACE,
                detail: args.detail,
                max_chars: args.max_chars,
              })),
            };
          }
          case "context": {
            return {
              action: "context",
              ...(await getContext(sql, user.id, {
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
              ...(await batchUpdateMemories(
                sql,
                user.id,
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
            const source =
              server.ctx.sessionInfo?.clientInfo?.name ?? "unknown-client";
            return {
              action: "ingest",
              ...(await ingestConversation(
                sql,
                user.id,
                {
                  ...args.conversation,
                  namespace: resolveNamespace(
                    args.namespace,
                    args.conversation.namespace,
                  ),
                },
                source,
              )),
            };
          }
        }
      },
      {
        tool: "manage_memory",
        server,
        action: (args) => args.action,
        // For a briefing, `detail` is the escalation signal (core vs all).
        engine: (args) =>
          args.action === "briefing" ? (args.detail ?? "core") : null,
      },
    ),
  );
}
