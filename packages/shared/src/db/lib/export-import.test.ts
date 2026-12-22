/**
 * Export/import round trip against a real database.
 *
 * The dangerous half is import: it reuses incoming ids, so the one thing it
 * must never do is write into another account's rows. This suite exports one
 * owner's graph and imports it into a SECOND owner whose ids all already exist
 * under the first, then asserts every row landed in the target account with
 * remapped ids, and that skip/replace/fail behave.
 *
 * SAFETY: throwaway owners under `export-import%@sepia.test`, deleted in
 * `afterAll` (users → namespaces → rows cascade). The self-heal only touches
 * runs older than an hour. Without DATABASE_URL the whole file skips.
 */
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test as bunTest,
} from "bun:test";
import { and, eq, inArray, like, lt } from "drizzle-orm";
import * as v from "valibot";
import type { Db } from "../client.ts";
import { db } from "../client.ts";
import { MemoryError } from "../errors.ts";
import {
  entities,
  memories,
  memoryEntityLinks,
  namespaces,
  relations,
  users,
} from "../schema.ts";
import { ImportInput } from "../../schemas.ts";
import { exportData, importData } from "./export-import.ts";

const hasDb = Boolean(process.env.DATABASE_URL);
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const OWNER_EMAIL = `export-import+${RUN}@sepia.test`;
const TARGET_EMAIL = `export-import-target+${RUN}@sepia.test`;
const NS = `export-import-${RUN}`;
const SETUP_TIMEOUT_MS = 60_000;
const TEST_TIMEOUT_MS = 30_000;

const test = (name: string, fn: () => void | Promise<unknown>) =>
  bunTest(name, fn, TEST_TIMEOUT_MS);

describe.skipIf(!hasDb)("export/import", () => {
  let conn: Db;
  let ownerId = "";
  let targetId = "";
  let entity1 = "";
  let entity2 = "";
  let memoryId = "";
  let archivedId = "";

  beforeAll(async () => {
    conn = db();

    // Self-heal only long-dead runs, never another live run's fixtures.
    await conn
      .delete(users)
      .where(
        and(
          like(users.email, "export-import%@sepia.test"),
          lt(users.createdAt, new Date(Date.now() - 3_600_000)),
        ),
      );

    const seeded = await conn
      .insert(users)
      .values([
        { id: crypto.randomUUID(), name: "Export Owner", email: OWNER_EMAIL },
        { id: crypto.randomUUID(), name: "Import Target", email: TARGET_EMAIL },
      ])
      .returning({ id: users.id, email: users.email });
    ownerId = String(seeded.find((u) => u.email === OWNER_EMAIL)!.id);
    targetId = String(seeded.find((u) => u.email === TARGET_EMAIL)!.id);

    const [ns] = await conn
      .insert(namespaces)
      .values({ ownerId, name: NS, description: "export source" })
      .returning({ id: namespaces.id });
    const nsId = String(ns!.id);

    const entityRows = await conn
      .insert(entities)
      .values([
        {
          namespaceId: nsId,
          name: `Entity one ${RUN}`,
          type: "project",
          summary: "source entity one",
        },
        {
          namespaceId: nsId,
          name: `Entity two ${RUN}`,
          type: "tool",
          summary: "source entity two",
        },
      ])
      .returning({ id: entities.id });
    entity1 = String(entityRows[0]!.id);
    entity2 = String(entityRows[1]!.id);

    const memoryRows = await conn
      .insert(memories)
      .values([
        {
          namespaceId: nsId,
          content: `Memory ${RUN}`,
          type: "fact",
          tags: ["export"],
        },
        {
          namespaceId: nsId,
          content: `Archived ${RUN}`,
          type: "observation",
          archived: true,
        },
      ])
      .returning({ id: memories.id });
    memoryId = String(memoryRows[0]!.id);
    archivedId = String(memoryRows[1]!.id);

    await conn.insert(memoryEntityLinks).values({ memoryId, entityId: entity1 });
    await conn.insert(relations).values({
      namespaceId: nsId,
      sourceId: entity1,
      targetId: entity2,
      relationType: "uses",
      weight: 0.7,
    });
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    if (!conn) return;
    await conn
      .delete(users)
      .where(inArray(users.email, [OWNER_EMAIL, TARGET_EMAIL]));
  }, SETUP_TIMEOUT_MS);

  test("exports the whole graph, archived rows and links included", async () => {
    const bundle = await exportData(conn, ownerId);
    expect(bundle.truncated).toBe(false);
    expect(bundle.counts).toEqual({
      namespaces: 1,
      entities: 2,
      memories: 2,
      relations: 1,
    });
    expect(bundle.namespaces.map((n) => n.name)).toEqual([NS]);
    expect(bundle.memories.find((m) => m.id === memoryId)?.entity_ids).toEqual([
      entity1,
    ]);
    expect(bundle.memories.find((m) => m.id === archivedId)?.archived).toBe(
      true,
    );
    // Timestamps are strings, as the import schema expects.
    expect(typeof bundle.exportedAt).toBe("string");
  });

  test("imports into another owner with every id remapped", async () => {
    const bundle = await exportData(conn, ownerId);
    const input = v.parse(ImportInput, bundle);
    const result = await importData(conn, targetId, input);

    expect(result.namespaces).toEqual({ created: 1, existing: 0 });
    expect(result.entities.inserted).toBe(2);
    expect(result.memories.inserted).toBe(2);
    expect(result.relations.inserted).toBe(1);
    expect(result.links.inserted).toBe(1);
    // 2 entities + 2 memories + 1 relation all collided with the source
    // owner's ids and were re-keyed rather than overwritten.
    expect(result.remapped).toBe(5);

    const targetMemories = await conn
      .select({ id: memories.id, archived: memories.archived })
      .from(memories)
      .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
      .where(eq(namespaces.ownerId, targetId));
    expect(targetMemories.length).toBe(2);
    expect(targetMemories.filter((m) => m.archived).length).toBe(1);
    // No source id survived into the target account.
    expect(targetMemories.some((m) => m.id === memoryId)).toBe(false);

    const targetEntities = await conn
      .select({ id: entities.id })
      .from(entities)
      .innerJoin(namespaces, eq(namespaces.id, entities.namespaceId))
      .where(eq(namespaces.ownerId, targetId));
    const targetEntityIds = new Set(targetEntities.map((e) => String(e.id)));
    const targetRelations = await conn
      .select({ sourceId: relations.sourceId, targetId: relations.targetId })
      .from(relations)
      .innerJoin(namespaces, eq(namespaces.id, relations.namespaceId))
      .where(eq(namespaces.ownerId, targetId));
    expect(targetRelations.length).toBe(1);
    // The relation points at the target's own entities.
    expect(targetEntityIds.has(String(targetRelations[0]!.sourceId))).toBe(
      true,
    );
    expect(targetEntityIds.has(String(targetRelations[0]!.targetId))).toBe(
      true,
    );

    // The source owner is untouched.
    const sourceMemories = await conn
      .select({ id: memories.id })
      .from(memories)
      .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
      .where(eq(namespaces.ownerId, ownerId));
    expect(sourceMemories.length).toBe(2);
  });

  test("skip is the default and is idempotent", async () => {
    // Re-import the target's own graph: its ids are free for it, so nothing is
    // remapped and every row is a true duplicate.
    const bundle = await exportData(conn, targetId);
    const input = v.parse(ImportInput, bundle);
    const again = await importData(conn, targetId, input);
    expect(again.namespaces).toEqual({ created: 0, existing: 1 });
    expect(again.entities.skipped).toBe(2);
    expect(again.memories.skipped).toBe(2);
    expect(again.relations.skipped).toBe(1);
    expect(again.links.inserted).toBe(0);
    expect(again.remapped).toBe(0);
  });

  test("replace rewrites the existing rows", async () => {
    const bundle = await exportData(conn, targetId);
    const input = v.parse(ImportInput, bundle);
    const replaced = await importData(conn, targetId, input, {
      mode: "replace",
    });
    expect(replaced.entities.replaced).toBe(2);
    expect(replaced.memories.replaced).toBe(2);
    expect(replaced.relations.replaced).toBe(1);
    expect(replaced.memories.inserted).toBe(0);
  });

  test("fail refuses the whole import on the first existing row", async () => {
    const bundle = await exportData(conn, targetId);
    const input = v.parse(ImportInput, bundle);
    let caught: unknown;
    try {
      await importData(conn, targetId, input, { mode: "fail" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(MemoryError);
    expect((caught as MemoryError).code).toBe("already_exists");
  });

  test("a bundle without ids still lands, keyed by namespace name", async () => {
    const before = await conn
      .select({ id: memories.id })
      .from(memories)
      .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
      .where(eq(namespaces.ownerId, targetId));

    const result = await importData(conn, targetId, {
      namespaces: [{ name: `${NS}-fresh` }],
      entities: [{ namespace: `${NS}-fresh`, name: `Fresh ${RUN}` }],
      memories: [
        {
          namespace: `${NS}-fresh`,
          content: `Fresh memory ${RUN}`,
          entity_ids: [],
        },
      ],
    });
    expect(result.namespaces.created).toBe(1);
    expect(result.entities.inserted).toBe(1);
    expect(result.memories.inserted).toBe(1);

    const after = await conn
      .select({ id: memories.id })
      .from(memories)
      .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
      .where(eq(namespaces.ownerId, targetId));
    expect(after.length).toBe(before.length + 1);
  });
});
