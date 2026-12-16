/**
 * DB-free guard for safe(): a handler resolving to undefined (e.g. a switch
 * case that was never written) must surface as a tool error, not as a
 * successful result with malformed content.
 */
import { describe, expect, test } from "bun:test";
import * as v from "valibot";
import { WakeToolInput } from "@sepia/shared";
import { safe } from "./util.ts";

interface ToolResult {
  isError?: boolean;
  content?: Array<{ type?: string; text?: string }>;
}

function textOf(result: ToolResult): string {
  return result.content?.find((c) => c.type === "text")?.text ?? "";
}

describe("safe() undefined-result guard", () => {
  test("undefined-returning handler becomes an invalid_input tool error", async () => {
    const wrapped = safe(
      WakeToolInput,
      async (_args: v.InferInput<typeof WakeToolInput>) => undefined,
    );
    const result = (await wrapped(
      {} as v.InferInput<typeof WakeToolInput>,
    )) as ToolResult;
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("[invalid_input]");
    expect(textOf(result)).toContain("tool handler returned no result");
  });

  test("a normal object result still succeeds", async () => {
    const wrapped = safe(
      WakeToolInput,
      async (_args: v.InferInput<typeof WakeToolInput>) => ({ ok: true }),
    );
    const result = (await wrapped(
      {} as v.InferInput<typeof WakeToolInput>,
    )) as ToolResult;
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(textOf(result))).toEqual({ ok: true });
  });
});
