/**
 * Context-pack packing, DB-free: token estimation, the budget boundary, the
 * full escape hatch and the line format. The DB-backed `getContext` retrieval
 * is exercised later by the MCP/smoke surface, not here.
 */
import { describe, expect, test } from "bun:test";
import type { ContextCandidate } from "./context.ts";
import { buildContext, estimateTokens } from "./context.ts";

const memory = (id: string, content: string): ContextCandidate => ({
  kind: "memory",
  id,
  namespace: "sepia",
  type: "fact",
  content,
});

describe("estimateTokens", () => {
  test("empty is zero", () => {
    expect(estimateTokens("")).toBe(0);
  });

  test("rounds up at four characters per token", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
    expect(estimateTokens("x".repeat(100))).toBe(25);
  });
});

describe("buildContext", () => {
  // Each line is 19 chars → 5 tokens; two lines joined are 39 chars → 10.
  const three = [memory("m1", "alpha"), memory("m2", "beta!"), memory("m3", "gamma")];

  test("budget mode stops before the line that would exceed the budget", () => {
    const pack = buildContext(three, { task: "t", budget_tokens: 11 });
    expect(pack.mode).toBe("budget");
    expect(pack.budget_tokens).toBe(11);
    expect(pack.returned).toBe(2);
    expect(pack.total_items).toBe(3);
    expect(pack.truncated).toBe(true);
    expect(pack.items.map((i) => i.id)).toEqual(["m1", "m2"]);
    expect(pack.tokens).toBeLessThanOrEqual(11);
  });

  test("an exact budget still fits the line", () => {
    const pack = buildContext(three, { task: "t", budget_tokens: 10 });
    expect(pack.returned).toBe(2);
    expect(pack.tokens).toBe(10);
    expect(pack.tokens).toBe(estimateTokens(pack.text));
  });

  test("tokens always equal the estimate of the rendered text", () => {
    for (const budget of [1, 4, 5, 9, 10, 15, 800]) {
      const pack = buildContext(three, { task: "t", budget_tokens: budget });
      expect(pack.tokens).toBe(estimateTokens(pack.text));
      expect(pack.tokens).toBeLessThanOrEqual(budget);
    }
  });

  test("default budget is 800", () => {
    const pack = buildContext(three, { task: "t" });
    expect(pack.budget_tokens).toBe(800);
    expect(pack.returned).toBe(3);
    expect(pack.truncated).toBe(false);
  });

  test("full includes everything with no budget", () => {
    const pack = buildContext(three, { task: "t", full: true, budget_tokens: 1 });
    expect(pack.mode).toBe("full");
    expect(pack.budget_tokens).toBeNull();
    expect(pack.returned).toBe(3);
    expect(pack.truncated).toBe(false);
    expect(pack.text.split("\n")).toHaveLength(3);
  });

  test("a zero budget is the full mode, not an empty pack", () => {
    const pack = buildContext(three, { task: "t", budget_tokens: 0 });
    expect(pack.mode).toBe("full");
    expect(pack.budget_tokens).toBeNull();
    expect(pack.returned).toBe(3);
  });

  test("a first item larger than the budget is clipped, not dropped", () => {
    const pack = buildContext([memory("m1", "alpha")], {
      task: "t",
      budget_tokens: 4,
    });
    expect(pack.returned).toBe(1);
    expect(pack.truncated).toBe(true);
    expect(pack.tokens).toBeLessThanOrEqual(4);
    // Prefix survives, content is what got cut.
    expect(pack.text.startsWith("- [memory:m1] ")).toBe(true);
    expect(pack.items[0]?.content.endsWith("…")).toBe(true);
  });

  test("no candidates is an empty pack, not a truncation", () => {
    const pack = buildContext([], { task: "t" });
    expect(pack.text).toBe("");
    expect(pack.tokens).toBe(0);
    expect(pack.total_items).toBe(0);
    expect(pack.returned).toBe(0);
    expect(pack.truncated).toBe(false);
  });

  test("each kind has its own line format", () => {
    const pack = buildContext(
      [
        memory("m1", "a fact"),
        {
          kind: "entity",
          id: "e1",
          namespace: "sepia",
          type: "project",
          title: "Sepia",
          content: "the memory server",
        },
        {
          kind: "relation",
          id: "r1",
          namespace: "sepia",
          type: "uses",
          content: "Sepia -> Postgres (uses)",
        },
      ],
      { task: "t", full: true },
    );
    expect(pack.text.split("\n")).toEqual([
      "- [memory:m1] a fact",
      "- [entity:e1] Sepia: the memory server",
      "- [relation:r1] Sepia -> Postgres (uses)",
    ]);
  });

  test("compacts whitespace in budget mode but keeps full content in full mode", () => {
    const source = memory("m1", "line one\n\n   line two");
    expect(buildContext([source], { task: "t", budget_tokens: 100 }).items[0]?.content).toBe(
      "line one line two",
    );
    expect(buildContext([source], { task: "t", full: true }).items[0]?.content).toBe(
      "line one\n\n   line two",
    );
  });

  test("optional fields survive onto the item", () => {
    const pack = buildContext(
      [
        {
          ...memory("m1", "a fact"),
          importance: 0.7,
          updated_at: "2026-01-01T00:00:00.000Z",
          tags: ["always"],
          score: 42,
          matched_terms: 2,
        },
      ],
      { task: "t" },
    );
    const item = pack.items[0]!;
    expect(item.importance).toBe(0.7);
    expect(item.updated_at).toBe("2026-01-01T00:00:00.000Z");
    expect(item.tags).toEqual(["always"]);
    expect(item.score).toBe(42);
    expect(item.matched_terms).toBe(2);
  });
});
