import type { McpServer } from "tmcp";
import { PruneMemoriesToolInput, pruneMemories } from "@sepia/shared";
import { db } from "../db.ts";
import { safe, SEPIA_ICON } from "./util.ts";

export function registerPruneMemoriesTools(server: McpServer<any, any>) {
  server.tool(
    {
      name: "prune_memories",
      title: "Maintenance sweep — NOT for saving memories",
      description:
        'Maintenance sweep — NOT for saving memories. Never call this to store, remember, or persist anything (that is manage_memory), and never call it proactively or to "tidy up". Run it ONLY when the user explicitly asks to prune or clean up their memories. Destructive and not reversible: archives stale memories (importance < 0.3, untouched 90 days), de-duplicates identical content, and permanently deletes rows archived more than 30 days ago.',
      icons: [SEPIA_ICON],
      schema: PruneMemoriesToolInput,
      annotations: { destructiveHint: true },
    },
    // Counters only (via safe's post-handler telemetry): this tool is
    // destructive and content-touching, so record that it ran, never what it swept.
    safe(
      PruneMemoriesToolInput,
      async () => {
        const user = server.ctx.custom?.user;
        if (!user) throw new Error("unauthenticated");
        return pruneMemories(db(), user.id);
      },
      { tool: "prune_memories", server },
    ),
  );
}
