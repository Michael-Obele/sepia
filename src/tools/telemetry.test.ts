/**
 * Post-handler telemetry for generic tools (via safe()): one event per call,
 * recorded AFTER the handler with real latency, real result size, and the
 * outcome in options — instead of the old pre-handler rows that claimed
 * every call succeeded with no timing. Drives the real manage_namespace tool
 * (validation path included) against a throwaway owner with telemetry on.
 * SAFETY: fixtures live under telemetry-tool+<run>@sepia.test, deleted in
 * afterAll (cascade). Skips without DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, test as bunTest } from "bun:test";
import { and, desc, eq, inArray, like, lt } from "drizzle-orm";
import type { McpServer } from "tmcp";
import {
  NamespaceToolInput,
  setTelemetrySettings,
  telemetryEvents,
  users,
} from "@sepia/shared";
import { db } from "../db.ts";
import { registerNamespaceTools } from "./namespace.ts";

const hasDb = Boolean(process.env.DATABASE_URL);

const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const OWNER_EMAIL = "telemetry-tool+" + RUN + "@sepia.test";
const NS = "telemetry-tool-" + RUN;
const SETUP_TIMEOUT_MS = 60_000;
const TEST_TIMEOUT_MS = 30_000;

const test = (name: string, fn: () => void | Promise<unknown>) =>
  bunTest(name, fn, TEST_TIMEOUT_MS);

interface RawResult {
  text: string;
  isError: boolean;
}

describe.skipIf(!hasDb)("generic tool telemetry (post-handler)", () => {
  let ownerId = "";
  let handler:
    | ((args: Record<string, unknown>) => Promise<unknown>)
    | undefined;

  async function raw(args: Record<string, unknown>): Promise<RawResult> {
    if (!handler)
      throw new Error("the manage_namespace tool was never registered");
    const validated = await NamespaceToolInput["~standard"].validate(args);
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
    return { text: block?.text ?? "", isError: Boolean(result.isError) };
  }

  beforeAll(async () => {
    const conn = db();

    await conn
      .delete(users)
      .where(
        and(
          like(users.email, "telemetry-tool%@sepia.test"),
          lt(users.createdAt, new Date(Date.now() - 3_600_000)),
        ),
      );

    const [owner] = await conn
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        name: "Telemetry Tool Suite",
        email: OWNER_EMAIL,
        plan: "pro",
      })
      .returning({ id: users.id });
    ownerId = String(owner!.id);

    // Telemetry is opt-in (off by default): without a tier, nothing is recorded.
    await setTelemetrySettings(conn, ownerId, { tier: "signals", ttlDays: 30 });

    const stub = {
      ctx: {
        sessionId: "telemetry-tool-session",
        sessionInfo: { clientInfo: { name: "telemetry-tool-test" } },
        custom: { user: { id: ownerId, plan: "pro" } },
      },
      tool(_def: unknown, fn: typeof handler) {
        handler = fn;
      },
    } as unknown as McpServer<any, any>;
    registerNamespaceTools(stub);
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    if (!ownerId) return;
    await db()
      .delete(users)
      .where(inArray(users.email, [OWNER_EMAIL]));
  }, SETUP_TIMEOUT_MS);

  test("success and failure each record exactly one post-handler event", async () => {
    const okCall = await raw({ action: "ensure", name: NS });
    expect(okCall.isError, okCall.text).toBe(false);

    const badCall = await raw({ action: "ensure" });
    expect(badCall.isError).toBe(true);
    expect(badCall.text).toContain("invalid_input");

    // Recording is fire-and-forget after the handler returns: poll (bounded)
    // instead of assuming the insert has landed when the tool result returns.
    const conn = db();
    const fetchRows = () =>
      conn
        .select()
        .from(telemetryEvents)
        .where(
          and(
            eq(telemetryEvents.ownerId, ownerId),
            eq(telemetryEvents.tool, "manage_namespace"),
          ),
        )
        .orderBy(desc(telemetryEvents.createdAt));
    const deadline = Date.now() + 2_000;
    let rows = await fetchRows();
    while (
      Date.now() < deadline &&
      !(
        rows.some((r) => r.options?.outcome === "ok") &&
        rows.some((r) => r.options?.outcome === "error")
      )
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      rows = await fetchRows();
    }

    expect(rows.length, JSON.stringify(rows)).toBe(2);
    const ok = rows.find((r) => r.options?.outcome === "ok");
    const err = rows.find((r) => r.options?.outcome === "error");
    expect(ok, JSON.stringify(rows)).toBeDefined();
    expect(err, JSON.stringify(rows)).toBeDefined();

    expect(ok!.action).toBe("ensure");
    expect(ok!.latencyMs).not.toBeNull();
    expect(ok!.latencyMs!).toBeGreaterThanOrEqual(0);
    expect(ok!.resultChars).not.toBeNull();
    expect(ok!.resultChars!).toBeGreaterThan(0);

    expect(err!.action).toBe("ensure");
    expect(err!.options?.error_code).toContain("invalid_input");
    expect(err!.resultChars).toBe(0);
  });
});
