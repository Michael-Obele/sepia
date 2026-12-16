/**
 * MCP tool-surface tests for manage_namespace ensure/update — the actions
 * that were declared in the schema but missing from the server handler.
 * Drives the real tmcp validation path before the handler, like memory.test.ts.
 * SAFETY: fixtures live under ns-suite+<run>@sepia.test, deleted in afterAll.
 * Skips without DATABASE_URL.
 */
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test as bunTest,
} from "bun:test";
import { and, inArray, like, lt } from "drizzle-orm";
import type { McpServer } from "tmcp";
import { NamespaceToolInput, users } from "@sepia/shared";
import { db } from "../db.ts";
import { registerNamespaceTools } from "./namespace.ts";

const hasDb = Boolean(process.env.DATABASE_URL);

const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const OWNER_EMAIL = "ns-suite+" + RUN + "@sepia.test";
const NS = "ns-suite-" + RUN;
const RENAMED = "ns-suite-renamed-" + RUN;
const SETUP_TIMEOUT_MS = 60_000;
const TEST_TIMEOUT_MS = 30_000;

const test = (name: string, fn: () => void | Promise<unknown>) =>
  bunTest(name, fn, TEST_TIMEOUT_MS);

interface NamespaceRow {
  id: string;
  name: string;
  description: string;
}

interface NamespaceResult {
  action: string;
  created?: boolean;
  namespace?: NamespaceRow;
}

interface RawResult {
  text: string;
  isError: boolean;
  validationIssues?: unknown;
}

describe.skipIf(!hasDb)("manage_namespace MCP tool", () => {
  let ownerId = '';
  let handler:
    | ((args: Record<string, unknown>) => Promise<unknown>)
    | undefined;
  let ensuredId = '';

  async function raw(args: Record<string, unknown>): Promise<RawResult> {
    if (!handler)
      throw new Error("the manage_namespace tool was never registered");
    const validated = await NamespaceToolInput["~standard"].validate(args);
    if ("issues" in validated) {
      // tmcp turns issues into an isError tool result; mirror that shape.
      return {
        text: JSON.stringify({ validation_issues: validated.issues }),
        isError: true,
        validationIssues: validated.issues,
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

  async function call(args: Record<string, unknown>): Promise<NamespaceResult> {
    const r = await raw(args);
    expect(r.isError, r.text).toBe(false);
    return JSON.parse(r.text) as NamespaceResult;
  }

  beforeAll(async () => {
    const conn = db();

    await conn
      .delete(users)
      .where(
        and(
          like(users.email, "ns-suite%@sepia.test"),
          lt(users.createdAt, new Date(Date.now() - 3_600_000)),
        ),
      );

    const [owner] = await conn
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        name: "NS Suite",
        email: OWNER_EMAIL,
        plan: "pro",
      })
      .returning({ id: users.id });
    ownerId = String(owner!.id);

    const stub = {
      ctx: { custom: { user: { id: ownerId, plan: "pro" } } },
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

  test("ensure creates a new namespace (created true)", async () => {
    const result = await call({ action: "ensure", name: NS, description: "initial" });
    expect(result.action).toBe("ensure");
    expect(result.created).toBe(true);
    expect(result.namespace?.name).toBe(NS);
    expect(result.namespace?.description).toBe("initial");
    expect(result.namespace?.id).toBeTruthy();
    ensuredId = String(result.namespace!.id);
  });

  test("ensure is idempotent on a second call (created false, same id)", async () => {
    const result = await call({ action: "ensure", name: NS, description: "initial" });
    expect(result.created).toBe(false);
    expect(result.namespace?.id).toBe(ensuredId);
  });

  test("update changes the description", async () => {
    const result = await call({
      action: "update",
      id: ensuredId,
      description: "updated description",
    });
    expect(result.action).toBe("update");
    expect(result.namespace?.description).toBe("updated description");
    expect(result.namespace?.name).toBe(NS);
  });

  test("update with neither new_name nor description is invalid_input", async () => {
    const r = await raw({ action: "update", id: ensuredId });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("invalid_input");
  });

  test("update renames and preserves the description", async () => {
    const result = await call({
      action: "update",
      name: NS,
      new_name: RENAMED,
    });
    expect(result.namespace?.name).toBe(RENAMED);
    expect(result.namespace?.description).toBe("updated description");
    expect(result.namespace?.id).toBe(ensuredId);
  });

  test("ensure without name returns an invalid_input error", async () => {
    const r = await raw({ action: "ensure" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("invalid_input");
    expect(r.text).toContain("requires name");
  });

  test("schema validation rejects an unknown action", async () => {
    const r = await raw({ action: "bogus_action", name: NS });
    expect(r.isError).toBe(true);
    expect(r.validationIssues).toBeDefined();
    expect(r.text).toContain("validation_issues");
  });
});
