import type { McpServer } from "tmcp";
import * as v from "valibot";
import { NamespaceToolInput } from "@sepia/shared";
import { db, MemoryError } from "../db.ts";
import {
  createNamespace,
  deleteNamespace,
  ensureNamespace,
  getNamespace,
  listNamespaces,
  recordTelemetrySafe,
  updateNamespace,
} from "@sepia/shared";
import { safe, SEPIA_ICON, telemetrySession } from "./util.ts";

export function registerNamespaceTools(server: McpServer<any, any>) {
  server.tool(
    {
      name: "manage_namespace",
      title: "Manage Namespaces",
      description:
        "Create, ensure, list, get, update, or delete namespaces — isolated memory containers.",
      icons: [SEPIA_ICON],
      schema: NamespaceToolInput,
    },
    safe(
      NamespaceToolInput,
      async (args: v.InferInput<typeof NamespaceToolInput>) => {
        const user = server.ctx.custom?.user;
        if (!user) throw new Error("unauthenticated");
        const sql = db();
        recordTelemetrySafe(sql, {
          ownerId: user.id,
          sessionHash: await telemetrySession(server.ctx),
          tool: "manage_namespace",
          action: args.action,
        });
        switch (args.action) {
          case "create": {
            if (!args.name) throw new Error("action=create requires name");
            return {
              action: "create",
              namespace: await createNamespace(
                sql,
                user.id,
                args.name,
                args.description,
                user.plan,
              ),
            };
          }
          case "ensure": {
            if (!args.name)
              throw new MemoryError(
                "invalid_input",
                "action=ensure requires name",
              );
            const result = await ensureNamespace(
              sql,
              user.id,
              args.name,
              args.description,
              user.plan,
            );
            return { action: "ensure", ...result };
          }
          case "list":
            return {
              action: "list",
              namespaces: await listNamespaces(sql, user.id),
            };
          case "get": {
            const idOrName = args.id ?? args.name;
            if (!idOrName) throw new Error("action=get requires id or name");
            return {
              action: "get",
              namespace: await getNamespace(sql, user.id, idOrName),
            };
          }
          case "update": {
            const idOrName = args.id ?? args.name;
            if (!idOrName)
              throw new MemoryError(
                "invalid_input",
                "action=update requires id or name",
              );
            if (!args.new_name && !args.description)
              throw new MemoryError(
                "invalid_input",
                "action=update requires new_name or description",
              );
            return {
              action: "update",
              namespace: await updateNamespace(sql, user.id, idOrName, {
                name: args.new_name,
                // Schema defaults description to ""; passing it through on a
                // rename-only update would wipe the existing description.
                description: args.description || undefined,
              }),
            };
          }
          case "delete": {
            const idOrName = args.id ?? args.name;
            if (!idOrName) throw new Error("action=delete requires id or name");
            return {
              action: "delete",
              deleted: await deleteNamespace(sql, user.id, idOrName),
            };
          }
        }
      },
    ),
  );
}
