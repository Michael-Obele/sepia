/**
 * Static guard: every action literal in a tool input schema must have a
 * matching case in its handler (and vice versa). This is the bug class that
 * left manage_namespace ensure/update declared but unhandled.
 * DB-free: pure source text, no handler execution.
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

const root = new URL("../../", import.meta.url);
const schemasText = readFileSync(
  new URL("packages/shared/src/schemas.ts", root),
  "utf8",
);

const TOOLS = [
  { schema: "NamespaceToolInput", file: "namespace.ts" },
  { schema: "EntityToolInput", file: "entity.ts" },
  { schema: "RelationToolInput", file: "relation.ts" },
  { schema: "MemoryToolInput", file: "memory.ts" },
] as const;

function schemaActions(schemaName: string): string[] {
  const start = schemasText.indexOf("export const " + schemaName);
  if (start === -1) throw new Error(schemaName + ' not found');
  const rest = schemasText.slice(start);
  const next = rest.indexOf("\nexport const ", 1);
  const block = next === -1 ? rest : rest.slice(0, next);
  return [...block.matchAll(/v\.literal\("([^"]+)"\)/g)].map((m) => m[1]!);
}

function handlerCases(file: string): string[] {
  const text = readFileSync(new URL("src/tools/" + file, root), "utf8");
  return [...text.matchAll(/case\s+"([^"]+)"/g)].map((m) => m[1]!);
}

describe("tool action coverage (schema literals vs handler cases)", () => {
  for (const { schema, file } of TOOLS) {
    test(schema + " actions match cases in src/tools/" + file, () => {
      const fromSchema = schemaActions(schema);
      const fromHandler = handlerCases(file);
      expect(fromSchema.length).toBeGreaterThan(0);
      expect(fromHandler.length).toBeGreaterThan(0);
      expect([...fromHandler].sort()).toEqual([...fromSchema].sort());
    });
  }
});
