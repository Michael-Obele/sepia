/**
 * DB-free stdio search tests: REST rows are mapped to compact MCP hits.
 */
import { describe, expect, test } from "bun:test";
import type { McpServer } from "tmcp";
import { SearchToolInput } from "@sepia/shared/schemas";
import type { SepiaClient } from "../client.ts";
import { registerSearchTools } from "./search.ts";

const searchCalls: Array<Record<string, unknown>> = [];

const fakeClient = {
  async search(params: Record<string, unknown>) {
    searchCalls.push(params);
    return {
      count: 2,
      terms: ["cold"],
      best_matched_terms: 1,
      partial: false,
      results: [
        {
          kind: "memory",
          id: "mem-1",
          content: "FULL MEMORY BODY",
          type: "fact",
          importance: 0.8,
          updated_at: "2026-01-01T00:00:00.000Z",
          namespace: "personal",
          snippet: "cold snippet",
          score: 1.5,
          matched_terms: 1,
        },
        {
          kind: "entity",
          id: "ent-1",
          name: "Cold Project",
          content: "FULL ENTITY BODY",
          type: "project",
          importance: 0.7,
          updated_at: "2026-01-02T00:00:00.000Z",
          namespace: "personal",
          snippet: "cold entity",
          score: 1.25,
          matched_terms: 1,
        },
      ],
    };
  },
} as unknown as SepiaClient;

describe("stdio search compact hits", () => {
  let handler:
    | ((args: Record<string, unknown>) => Promise<unknown>)
    | undefined;

  const stub = {
    tool(_def: unknown, fn: typeof handler) {
      handler = fn;
    },
  } as unknown as McpServer<any, any>;
  registerSearchTools(stub, fakeClient);

  async function invoke(args: Record<string, unknown>) {
    if (!handler) throw new Error("the search tool was never registered");
    const validated = await SearchToolInput["~standard"].validate(args);
    if ("issues" in validated) {
      return {
        text: JSON.stringify({ validation_issues: validated.issues }),
        isError: true,
      };
    }
    const result = (await handler(
      validated.value as Record<string, unknown>,
    )) as {
      isError?: boolean;
      content?: Array<{ type?: string; text?: string }>;
    };
    const block = result.content?.find((c) => c.type === "text");
    return { text: block?.text ?? "", isError: result.isError === true };
  }

  test("strips full content and retains the compact hub fields", async () => {
    const outcome = await invoke({ q: "cold" });
    expect(outcome.isError).toBe(false);
    expect(searchCalls[0]?.q).toBe("cold");
    expect(outcome.text).not.toContain("FULL MEMORY BODY");
    expect(outcome.text).not.toContain("FULL ENTITY BODY");
    const parsed = JSON.parse(outcome.text) as {
      count: number;
      terms: string[];
      best_matched_terms: number;
      partial: boolean;
      hits: Array<Record<string, unknown>>;
    };
    expect(parsed.count).toBe(2);
    expect(parsed.terms).toEqual(["cold"]);
    expect(parsed.best_matched_terms).toBe(1);
    expect(parsed.partial).toBe(false);
    expect(parsed.hits).toHaveLength(2);
    for (const hit of parsed.hits) expect(hit).not.toHaveProperty("content");
    expect(parsed.hits[0]).toEqual({
      kind: "memory",
      id: "mem-1",
      type: "fact",
      importance: 0.8,
      updated_at: "2026-01-01T00:00:00.000Z",
      namespace: "personal",
      snippet: "cold snippet",
      score: 1.5,
      matched_terms: 1,
    });
    expect(parsed.hits[1]?.name).toBe("Cold Project");
    expect(parsed.hits[1]?.kind).toBe("entity");
  });
});
