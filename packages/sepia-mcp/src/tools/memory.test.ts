/**
 * DB-free stdio manage_memory routing tests (stub server + fake client).
 */
import { beforeEach, describe, expect, test } from "bun:test";
import type { McpServer } from "tmcp";
import { MemoryToolInput } from "@sepia/shared/schemas";
import type { SepiaClient } from "../client.ts";
import { registerMemoryTools } from "./memory.ts";

const createCalls: Array<Record<string, unknown>> = [];
const ingestCalls: Array<Record<string, unknown>> = [];
const queryCalls: Array<Record<string, unknown>> = [];
const briefingCalls: Array<Record<string, unknown>> = [];
const contextCalls: Array<Record<string, unknown>> = [];

const fakeClient = {
  async createMemory(memory: unknown) {
    const record = memory as Record<string, unknown>;
    createCalls.push(record);
    return { memory: { id: "fake-memory", ...record } };
  },
  async ingestConversation(conversation: unknown) {
    const record = conversation as Record<string, unknown>;
    ingestCalls.push(record);
    return {
      result: {
        conversation_id: record.conversation_id,
        namespace: record.namespace,
      },
    };
  },
  async queryMemories(params: Record<string, unknown>) {
    queryCalls.push(params);
    return { count: 0, memories: [] as unknown[] };
  },
  async getBriefing(params: Record<string, unknown>) {
    briefingCalls.push(params);
    return {
      detail: "core",
      count: 0,
      core_count: 0,
      other_standing: 0,
      truncated: false,
      omitted: 0,
      memories: [] as unknown[],
    };
  },
  async getContext(params: Record<string, unknown>) {
    contextCalls.push(params);
    return {
      mode: "budget",
      task: (params.task as string | undefined) ?? "",
      namespace: params.namespace as string | undefined,
      budget_tokens: (params.budget_tokens as number | undefined) ?? null,
      tokens: 0,
      total_items: 0,
      returned: 0,
      truncated: false,
      items: [] as unknown[],
      text: "",
    };
  },
} as unknown as SepiaClient;

describe("stdio manage_memory namespace routing", () => {
  let handler:
    | ((args: Record<string, unknown>) => Promise<unknown>)
    | undefined;

  const stub = {
    tool(_def: unknown, fn: typeof handler) {
      handler = fn;
    },
  } as unknown as McpServer<any, any>;
  registerMemoryTools(stub, fakeClient);

  interface Outcome {
    text: string;
    isError: boolean;
  }

  async function invoke(args: Record<string, unknown>): Promise<Outcome> {
    if (!handler)
      throw new Error("the manage_memory tool was never registered");
    const validated = await MemoryToolInput["~standard"].validate(args);
    if ("issues" in validated) {
      // tmcp turns issues into an isError tool result; mirror that shape.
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

  beforeEach(() => {
    createCalls.length = 0;
    ingestCalls.length = 0;
    queryCalls.length = 0;
    briefingCalls.length = 0;
    contextCalls.length = 0;
  });

  test("create forwards the top-level namespace to the client", async () => {
    const outcome = await invoke({
      action: "create",
      namespace: "topns",
      memory: { content: "hello top-level" },
    });
    expect(outcome.isError).toBe(false);
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0]?.namespace).toBe("topns");
    expect(createCalls[0]?.content).toBe("hello top-level");
  });

  test("create still honours a nested memory.namespace (backwards compatibility)", async () => {
    const outcome = await invoke({
      action: "create",
      memory: { content: "hello nested", namespace: "nestedns" },
    });
    expect(outcome.isError).toBe(false);
    expect(createCalls[0]?.namespace).toBe("nestedns");
  });

  test("create without any namespace defaults to personal", async () => {
    const outcome = await invoke({
      action: "create",
      memory: { content: "hello default" },
    });
    expect(outcome.isError).toBe(false);
    expect(createCalls[0]?.namespace).toBe("personal");
  });

  test("conflicting create namespaces error before any client call", async () => {
    const outcome = await invoke({
      action: "create",
      namespace: "topns",
      memory: { content: "conflict", namespace: "nestedns" },
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("[invalid_input]");
    expect(outcome.text).toContain("topns");
    expect(outcome.text).toContain("nestedns");
    expect(createCalls).toHaveLength(0);
  });

  test("ingest forwards the top-level namespace to the client", async () => {
    const outcome = await invoke({
      action: "ingest",
      namespace: "ingestns",
      conversation: { summary: "digest", conversation_id: "conv-1" },
    });
    expect(outcome.isError).toBe(false);
    expect(ingestCalls).toHaveLength(1);
    expect(ingestCalls[0]?.namespace).toBe("ingestns");
    expect(ingestCalls[0]?.conversation_id).toBe("conv-1");
  });

  test("conflicting ingest namespaces error before any client call", async () => {
    const outcome = await invoke({
      action: "ingest",
      namespace: "ingestns",
      conversation: {
        summary: "digest",
        conversation_id: "conv-1",
        namespace: "nestedns",
      },
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("[invalid_input]");
    expect(outcome.text).toContain("ingestns");
    expect(outcome.text).toContain("nestedns");
    expect(ingestCalls).toHaveLength(0);
  });

  test("query without a namespace defaults to personal", async () => {
    const outcome = await invoke({ action: "query" });
    expect(outcome.isError).toBe(false);
    expect(queryCalls[0]?.namespace).toBe("personal");
    const parsed = JSON.parse(outcome.text) as {
      filters_applied?: Record<string, unknown>;
    };
    expect(parsed.filters_applied?.namespace).toBe("personal");
  });

  test("create with equal top-level and nested namespaces forwards it", async () => {
    const outcome = await invoke({
      action: "create",
      namespace: "samens",
      memory: { content: "hello equal", namespace: "samens" },
    });
    expect(outcome.isError).toBe(false);
    expect(createCalls[0]?.namespace).toBe("samens");
  });

  test("ingest honours a nested-only conversation.namespace", async () => {
    const outcome = await invoke({
      action: "ingest",
      conversation: {
        summary: "digest",
        conversation_id: "conv-2",
        namespace: "nestedns",
      },
    });
    expect(outcome.isError).toBe(false);
    expect(ingestCalls[0]?.namespace).toBe("nestedns");
  });

  test("query and briefing forward an explicit namespace verbatim", async () => {
    const q = await invoke({ action: "query", namespace: "explicitns", q: "x" });
    expect(q.isError).toBe(false);
    expect(queryCalls[0]?.namespace).toBe("explicitns");
    expect(queryCalls[0]?.q).toBe("x");
    const parsed = JSON.parse(q.text) as {
      filters_applied?: Record<string, unknown>;
    };
    expect(parsed.filters_applied?.namespace).toBe("explicitns");
    const b = await invoke({ action: "briefing", namespace: "explicitns" });
    expect(b.isError).toBe(false);
    expect(briefingCalls[0]?.namespace).toBe("explicitns");
  });

  test("briefing without a namespace defaults to personal", async () => {
    const outcome = await invoke({ action: "briefing" });
    expect(outcome.isError).toBe(false);
    expect(briefingCalls[0]?.namespace).toBe("personal");
  });

  test("context forwards task, namespace, budget and full to the client", async () => {
    const outcome = await invoke({
      action: "context",
      task: "auth flow",
      namespace: "contextns",
      budget_tokens: 400,
      full: true,
    });
    expect(outcome.isError).toBe(false);
    expect(contextCalls).toHaveLength(1);
    expect(contextCalls[0]).toMatchObject({
      task: "auth flow",
      namespace: "contextns",
      budget_tokens: 400,
      full: true,
    });
    const parsed = JSON.parse(outcome.text) as {
      action?: string;
      task?: string;
      mode?: string;
    };
    expect(parsed.action).toBe("context");
    expect(parsed.task).toBe("auth flow");
    expect(parsed.mode).toBe("budget");
  });

  test("unknown action still fails validation and calls nothing", async () => {
    const outcome = await invoke({ action: "bogus" });
    expect(outcome.isError).toBe(true);
    expect(outcome.text).toContain("validation_issues");
    expect(createCalls).toHaveLength(0);
    expect(ingestCalls).toHaveLength(0);
    expect(queryCalls).toHaveLength(0);
    expect(briefingCalls).toHaveLength(0);
    expect(contextCalls).toHaveLength(0);
  });
});
