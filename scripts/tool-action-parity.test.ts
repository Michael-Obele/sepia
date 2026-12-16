/**
 * Docs/action parity guard: every action literal in a manage_* tool schema
 * must be named in that tool's llms.txt bullet. DB-free — source text only.
 * This is the guard that would have caught llms.txt missing the
 * manage_namespace ensure/update actions.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "bun:test";

const ROOT = resolve(import.meta.dir, "..");
const schemasText = readFileSync(
  resolve(ROOT, "packages/shared/src/schemas.ts"),
  "utf8",
);
const llmsText = readFileSync(resolve(ROOT, "llms.txt"), "utf8");

const TOOLS = [
  {
    tool: "manage_namespace",
    schema: "NamespaceToolInput",
    next: "**`manage_entity`**",
  },
  {
    tool: "manage_entity",
    schema: "EntityToolInput",
    next: "**`manage_relation`**",
  },
  {
    tool: "manage_relation",
    schema: "RelationToolInput",
    next: "**`manage_memory`**",
  },
  {
    tool: "manage_memory",
    schema: "MemoryToolInput",
    next: "**`search`**",
  },
] as const;

function schemaActions(schemaName: string): string[] {
  const start = schemasText.indexOf("export const " + schemaName);
  if (start === -1) throw new Error(schemaName + " not found");
  const rest = schemasText.slice(start);
  const next = rest.indexOf("\nexport const ", 1);
  const block = next === -1 ? rest : rest.slice(0, next);
  return [...block.matchAll(/v\.literal\("([^"]+)"\)/g)].map((m) => m[1]!);
}

function llmsBullet(tool: string, next: string): string {
  const start = llmsText.indexOf("**`" + tool + "`**");
  if (start === -1) throw new Error(tool + " bullet not found in llms.txt");
  const rest = llmsText.slice(start);
  const end = rest.indexOf(next, 1);
  return end === -1 ? rest : rest.slice(0, end);
}

describe("llms.txt names every schema action", () => {
  for (const { tool, schema, next } of TOOLS) {
    test(tool + ": every " + schema + " action appears in its llms.txt bullet", () => {
      const actions = schemaActions(schema);
      expect(actions.length).toBeGreaterThan(0);
      const bullet = llmsBullet(tool, next);
      const missing = actions.filter((a) => !bullet.includes("`" + a + "`"));
      expect(
        missing,
        "llms.txt " + tool + " bullet is missing actions: " + missing.join(", "),
      ).toEqual([]);
    });
  }

  test("manage_namespace bullet names ensure and update", () => {
    const bullet = llmsBullet("manage_namespace", "**`manage_entity`**");
    expect(bullet).toContain("`ensure`");
    expect(bullet).toContain("`update`");
  });
});
