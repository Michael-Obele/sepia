/**
 * Owner-scoped export and import of the whole memory graph.
 *
 * Export pages every list (500/page, 100k cap per collection) and probes one
 * extra row at the cap so `truncated` is exact rather than inferred from a full
 * page. Import is sequential and always owner-scoped: ids are reused only when
 * they are free or already the owner's, namespaces are resolved by name, and a
 * bundle can never write into another account's rows.
 */
import type { Db } from "../client.ts";
import { MemoryError, isUniqueViolation } from "../errors.ts";
import type { InferInput } from "valibot";
import { and, eq } from "drizzle-orm";
import {
  entities,
  memories,
  memoryEntityLinks,
  namespaces,
  relations,
} from "../schema.ts";
import {
  DEFAULT_IMPORTANCE,
  DEFAULT_NAMESPACE,
  IMPORTANCE_MAX,
  IMPORTANCE_MIN,
  MEMORY_TYPES,
  normalizeEntityType,
  normalizeTags,
} from "../../types.ts";
import { ImportInput } from "../../schemas.ts";
import { UUID_RE, findNamespaceByName } from "./util.ts";
import { findEntities } from "./entities.ts";
import { queryMemories } from "./memories.ts";
import { listRelations } from "./relations.ts";
import { listNamespaces, type NamespaceStats } from "./namespaces.ts";
import { applySecretRedactions } from "./redact.ts";

/** One export page, and the per-collection cap. */
const PAGE = 500;
const EXPORT_MAX = 100_000;

export interface ExportCounts {
  namespaces: number;
  entities: number;
  memories: number;
  relations: number;
}

export interface ExportBundle {
  exportedAt: string;
  namespaces: NamespaceStats[];
  entities: Awaited<ReturnType<typeof findEntities>>;
  memories: (Awaited<ReturnType<typeof queryMemories>>[number] & {
    entity_ids: string[];
  })[];
  relations: Awaited<ReturnType<typeof listRelations>>;
  truncated: boolean;
  counts: ExportCounts;
}

/**
 * Page `fetchPage` until it is exhausted or `max` rows are collected, then ask
 * for one more row: a full last page is ambiguous, the probe is not.
 */
async function pageThrough<T>(
  max: number,
  fetchPage: (limit: number, offset: number) => Promise<T[]>,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  let offset = 0;
  while (rows.length < max) {
    const want = Math.min(PAGE, max - rows.length);
    const page = await fetchPage(want, offset);
    rows.push(...page);
    offset += page.length;
    if (page.length < want) return { rows, truncated: false };
  }
  const probe = await fetchPage(1, offset);
  return { rows, truncated: probe.length > 0 };
}

/** Everything the owner has, with entity links attached to each memory. */
export async function exportData(
  db: Db,
  ownerId: string,
): Promise<ExportBundle> {
  const namespaceRows = await listNamespaces(db, ownerId);

  const entityResult = await pageThrough(EXPORT_MAX, (limit, offset) =>
    findEntities(db, ownerId, undefined, undefined, undefined, limit, offset),
  );

  const memoryRows: Awaited<ReturnType<typeof queryMemories>> = [];
  let memoriesTruncated = false;
  let remaining = EXPORT_MAX;
  // Archived rows are part of an export: restoring must not resurrect them as active.
  for (const archived of [false, true]) {
    if (remaining === 0) {
      const probe = await queryMemories(db, ownerId, {
        archived,
        limit: 1,
        offset: 0,
      });
      if (probe.length > 0) memoriesTruncated = true;
      break;
    }
    const result = await pageThrough(remaining, (limit, offset) =>
      queryMemories(db, ownerId, { archived, limit, offset }),
    );
    memoryRows.push(...result.rows);
    remaining -= result.rows.length;
    if (result.truncated) {
      memoriesTruncated = true;
      break;
    }
  }

  const relationResult = await pageThrough(EXPORT_MAX, (limit, offset) =>
    listRelations(db, ownerId, { limit, offset }),
  );

  // Links are scoped through the memory's namespace, so only the owner's links
  // (and therefore only the owner's memories) can appear.
  const linkRows = await db
    .select({
      memoryId: memoryEntityLinks.memoryId,
      entityId: memoryEntityLinks.entityId,
    })
    .from(memoryEntityLinks)
    .innerJoin(memories, eq(memories.id, memoryEntityLinks.memoryId))
    .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
    .where(eq(namespaces.ownerId, ownerId));
  const entityIdsByMemory = new Map<string, string[]>();
  for (const link of linkRows) {
    const key = String(link.memoryId);
    const list = entityIdsByMemory.get(key);
    if (list) list.push(String(link.entityId));
    else entityIdsByMemory.set(key, [String(link.entityId)]);
  }

  const memoryBundle = memoryRows.map((row) => ({
    ...row,
    entity_ids: entityIdsByMemory.get(String(row.id)) ?? [],
  }));

  return {
    exportedAt: new Date().toISOString(),
    namespaces: namespaceRows,
    entities: entityResult.rows,
    memories: memoryBundle,
    relations: relationResult.rows,
    truncated:
      entityResult.truncated ||
      memoriesTruncated ||
      relationResult.truncated,
    counts: {
      namespaces: namespaceRows.length,
      entities: entityResult.rows.length,
      memories: memoryBundle.length,
      relations: relationResult.rows.length,
    },
  };
}

/** The accepted bundle shape (extra keys from the export are ignored). */
export type ImportBundle = InferInput<typeof ImportInput>;

export interface ImportOptions {
  mode?: "skip" | "replace" | "fail";
}

export interface ImportResult {
  namespaces: { created: number; existing: number };
  entities: { inserted: number; replaced: number; skipped: number };
  memories: { inserted: number; replaced: number; skipped: number };
  relations: { inserted: number; replaced: number; skipped: number };
  links: { inserted: number };
  /** Rows whose incoming id belonged to someone else and had to be re-keyed. */
  remapped: number;
}

function isUuid(value: string | undefined): value is string {
  return value !== undefined && UUID_RE.test(value);
}

/** Parse an incoming timestamp; the columns are stored as ISO strings. */
function parseDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

function clampImportance(
  value: number | null | undefined,
  fallback = DEFAULT_IMPORTANCE,
): number {
  const n = value === null || value === undefined ? fallback : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, IMPORTANCE_MIN), IMPORTANCE_MAX);
}

function plainMetadata(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringTags(value: string[] | null | undefined): string[] {
  return normalizeTags((value ?? []).filter((tag) => typeof tag === "string"));
}

function memoryType(
  value: string | null | undefined,
): (typeof MEMORY_TYPES)[number] {
  return MEMORY_TYPES.find((type) => type === value) ?? "fact";
}

/**
 * Restore a bundle into the owner's account. `mode` decides what an existing
 * row means: skip (default), replace its fields, or fail the whole import.
 */
export async function importData(
  db: Db,
  ownerId: string,
  input: ImportBundle,
  opts: ImportOptions = {},
): Promise<ImportResult> {
  const mode = opts.mode ?? "skip";
  const result: ImportResult = {
    namespaces: { created: 0, existing: 0 },
    entities: { inserted: 0, replaced: 0, skipped: 0 },
    memories: { inserted: 0, replaced: 0, skipped: 0 },
    relations: { inserted: 0, replaced: 0, skipped: 0 },
    links: { inserted: 0 },
    remapped: 0,
  };

  const existingNamespaces = await db
    .select({ id: namespaces.id, name: namespaces.name })
    .from(namespaces)
    .where(eq(namespaces.ownerId, ownerId));
  const namespaceIdByName = new Map(
    existingNamespaces.map((row) => [String(row.name), String(row.id)]),
  );
  /** Incoming namespace id → name, so entity.namespaceId can be resolved. */
  const namespaceNameByOldId = new Map<string, string>();

  async function ensureNamespace(
    name: string,
    description = "",
  ): Promise<string> {
    const existing = namespaceIdByName.get(name);
    if (existing !== undefined) return existing;
    const id = crypto.randomUUID();
    const inserted = await db
      .insert(namespaces)
      .values({ id, ownerId, name, description })
      .onConflictDoNothing()
      .returning({ id: namespaces.id });
    const resolved = inserted[0]
      ? String(inserted[0].id)
      : String((await findNamespaceByName(db, ownerId, name))!.id);
    namespaceIdByName.set(name, resolved);
    result.namespaces.created++;
    return resolved;
  }

  function incomingNamespaceName(row: {
    namespace?: string;
    namespaceId?: string;
  }): string {
    if (row.namespace !== undefined) return row.namespace;
    if (row.namespaceId !== undefined) {
      const mapped = namespaceNameByOldId.get(row.namespaceId);
      if (mapped !== undefined) return mapped;
    }
    return DEFAULT_NAMESPACE;
  }

  async function resolveNamespace(row: {
    namespace?: string;
    namespaceId?: string;
  }): Promise<string> {
    return ensureNamespace(incomingNamespaceName(row));
  }

  // ── Namespaces declared by the bundle ───────────────────────────────────
  for (const row of input.namespaces ?? []) {
    const existed = namespaceIdByName.has(row.name);
    await ensureNamespace(row.name, row.description ?? "");
    if (existed) result.namespaces.existing++;
    if (row.id !== undefined) {
      namespaceNameByOldId.set(row.id, row.name);
    }
  }

  // ── Entities ────────────────────────────────────────────────────────────
  /** Incoming entity id → the id actually stored (new or existing). */
  const entityMap = new Map<string, string>();

  async function entityExistsById(id: string) {
    const [row] = await db
      .select({ id: entities.id })
      .from(entities)
      .where(eq(entities.id, id))
      .limit(1);
    return row !== undefined;
  }

  async function ownedEntityById(id: string) {
    const [row] = await db
      .select({ id: entities.id })
      .from(entities)
      .innerJoin(namespaces, eq(namespaces.id, entities.namespaceId))
      .where(and(eq(entities.id, id), eq(namespaces.ownerId, ownerId)))
      .limit(1);
    return row === undefined ? undefined : String(row.id);
  }

  async function entityByName(namespaceId: string, name: string) {
    const [row] = await db
      .select({ id: entities.id })
      .from(entities)
      .where(
        and(eq(entities.namespaceId, namespaceId), eq(entities.name, name)),
      )
      .limit(1);
    return row === undefined ? undefined : String(row.id);
  }

  for (const row of input.entities ?? []) {
    const namespaceId = await resolveNamespace(row);
    const oldId = isUuid(row.id) ? row.id : undefined;
    const payload = {
      namespaceId,
      name: row.name,
      type: normalizeEntityType(row.type ?? "concept").type,
      summary: row.summary ?? "",
      importance: clampImportance(row.importance),
      metadata: plainMetadata(row.metadata),
      tags: stringTags(row.tags),
    };

    const existingId =
      (oldId !== undefined ? await ownedEntityById(oldId) : undefined) ??
      (await entityByName(namespaceId, row.name));

    if (existingId !== undefined) {
      if (mode === "fail") {
        throw new MemoryError(
          "already_exists",
          `entity '${row.name}' already exists (import mode fail)`,
        );
      }
      if (mode === "replace") {
        try {
          await db
            .update(entities)
            .set({
              ...payload,
              updatedAt: parseDate(row.updatedAt) ?? new Date().toISOString(),
            })
            .where(eq(entities.id, existingId));
          result.entities.replaced++;
        } catch (error) {
          if (isUniqueViolation(error)) {
            throw new MemoryError(
              "already_exists",
              `entity '${row.name}' conflicts with an existing entity in that namespace`,
            );
          }
          throw error;
        }
      } else {
        result.entities.skipped++;
      }
      if (oldId !== undefined) entityMap.set(oldId, existingId);
      continue;
    }

    let newId = oldId ?? crypto.randomUUID();
    if (oldId !== undefined && (await entityExistsById(oldId))) {
      // The id is another account's row: never reuse it.
      newId = crypto.randomUUID();
      result.remapped++;
    }
    const inserted = await db
      .insert(entities)
      .values({
        id: newId,
        ...payload,
        createdAt: parseDate(row.createdAt),
        updatedAt: parseDate(row.updatedAt),
      })
      .onConflictDoNothing()
      .returning({ id: entities.id });
    if (inserted[0]) {
      result.entities.inserted++;
      if (oldId !== undefined) entityMap.set(oldId, String(inserted[0].id));
      continue;
    }
    // Lost a race on (namespace, name) or id: resolve the row that won.
    const racedId = await entityByName(namespaceId, row.name);
    if (racedId !== undefined) {
      if (mode === "fail") {
        throw new MemoryError(
          "already_exists",
          `entity '${row.name}' already exists (import mode fail)`,
        );
      }
      if (mode === "replace") {
        await db
          .update(entities)
          .set({ ...payload })
          .where(eq(entities.id, racedId));
        result.entities.replaced++;
      } else {
        result.entities.skipped++;
      }
      if (oldId !== undefined) entityMap.set(oldId, racedId);
    }
  }

  // ── Memories ────────────────────────────────────────────────────────────
  type ImportMemoryRow = NonNullable<ImportBundle["memories"]>[number];

  async function ownedMemoryById(id: string) {
    const [row] = await db
      .select({ id: memories.id })
      .from(memories)
      .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
      .where(and(eq(memories.id, id), eq(namespaces.ownerId, ownerId)))
      .limit(1);
    return row === undefined ? undefined : String(row.id);
  }

  async function insertMemory(
    id: string,
    row: ImportMemoryRow,
    payload: typeof memories.$inferInsert,
  ): Promise<string | undefined> {
    const inserted = await db
      .insert(memories)
      .values({ id, ...payload, createdAt: parseDate(row.createdAt) })
      .onConflictDoNothing()
      .returning({ id: memories.id });
    if (inserted[0]) {
      result.memories.inserted++;
      return String(inserted[0].id);
    }
    const racedId = await ownedMemoryById(id);
    if (mode === "fail") {
      throw new MemoryError(
        "already_exists",
        `memory '${id}' already exists (import mode fail)`,
      );
    }
    if (racedId === undefined) {
      // The winner is another account's row: never attach links to it.
      result.memories.skipped++;
      return undefined;
    }
    if (mode === "replace") {
      await db.update(memories).set({ ...payload }).where(eq(memories.id, racedId));
      result.memories.replaced++;
    } else {
      result.memories.skipped++;
    }
    return racedId;
  }

  for (const row of input.memories ?? []) {
    const namespaceId = await resolveNamespace(row);
    const oldId = isUuid(row.id) ? row.id : undefined;
    const payload: typeof memories.$inferInsert = {
      namespaceId,
      // A credential is a credential whoever wrote it: mask before it lands.
      content: applySecretRedactions(row.content).text,
      type: memoryType(row.type),
      importance: clampImportance(row.importance),
      source: row.source ?? null,
      metadata: plainMetadata(row.metadata),
      tags: stringTags(row.tags),
      archived: row.archived === true,
      updatedAt: parseDate(row.updatedAt),
    };

    let resolvedId: string | undefined;
    const existingId =
      oldId !== undefined ? await ownedMemoryById(oldId) : undefined;
    if (existingId !== undefined) {
      if (mode === "fail") {
        throw new MemoryError(
          "already_exists",
          `memory '${existingId}' already exists (import mode fail)`,
        );
      }
      if (mode === "replace") {
        await db
          .update(memories)
          .set({
            ...payload,
            updatedAt: payload.updatedAt ?? new Date().toISOString(),
          })
          .where(eq(memories.id, existingId));
        result.memories.replaced++;
      } else {
        result.memories.skipped++;
      }
      resolvedId = existingId;
    } else if (oldId !== undefined) {
      const [anyById] = await db
        .select({ id: memories.id })
        .from(memories)
        .where(eq(memories.id, oldId))
        .limit(1);
      // Another account owns this id: insert under a fresh one.
      const newId = anyById ? crypto.randomUUID() : oldId;
      if (anyById) result.remapped++;
      resolvedId = await insertMemory(newId, row, payload);
    } else {
      resolvedId = await insertMemory(crypto.randomUUID(), row, payload);
    }
    if (resolvedId === undefined) continue;

    for (const oldEntityId of row.entity_ids ?? []) {
      if (!isUuid(oldEntityId)) continue;
      const entityId = entityMap.get(oldEntityId);
      if (entityId === undefined) continue;
      const inserted = await db
        .insert(memoryEntityLinks)
        .values({ memoryId: resolvedId, entityId })
        .onConflictDoNothing()
        .returning({ memoryId: memoryEntityLinks.memoryId });
      if (inserted.length > 0) result.links.inserted++;
    }
  }

  // ── Relations ───────────────────────────────────────────────────────────
  for (const row of input.relations ?? []) {
    const sourceId = entityMap.get(row.source_id);
    const targetId = entityMap.get(row.target_id);
    if (
      sourceId === undefined ||
      targetId === undefined ||
      sourceId === targetId
    ) {
      result.relations.skipped++;
      continue;
    }

    let namespaceId: string;
    if (row.namespace !== undefined || row.namespaceId !== undefined) {
      namespaceId = await resolveNamespace(row);
    } else {
      const [source] = await db
        .select({ namespaceId: entities.namespaceId })
        .from(entities)
        .where(eq(entities.id, sourceId))
        .limit(1);
      namespaceId = source
        ? String(source.namespaceId)
        : await ensureNamespace(DEFAULT_NAMESPACE);
    }

    const oldId = isUuid(row.id) ? row.id : undefined;
    let existingId: string | undefined;
    if (oldId !== undefined) {
      const [owned] = await db
        .select({ id: relations.id })
        .from(relations)
        .innerJoin(namespaces, eq(namespaces.id, relations.namespaceId))
        .where(and(eq(relations.id, oldId), eq(namespaces.ownerId, ownerId)))
        .limit(1);
      if (owned) existingId = String(owned.id);
    }
    if (existingId === undefined) {
      const [byKey] = await db
        .select({ id: relations.id })
        .from(relations)
        .where(
          and(
            eq(relations.sourceId, sourceId),
            eq(relations.targetId, targetId),
            eq(relations.relationType, row.relation_type),
          ),
        )
        .limit(1);
      if (byKey) existingId = String(byKey.id);
    }

    const weight = clampImportance(row.weight);
    if (existingId !== undefined) {
      if (mode === "fail") {
        throw new MemoryError(
          "already_exists",
          `relation '${row.relation_type}' already exists (import mode fail)`,
        );
      }
      if (mode === "replace") {
        await db
          .update(relations)
          .set({ namespaceId, weight })
          .where(eq(relations.id, existingId));
        result.relations.replaced++;
      } else {
        result.relations.skipped++;
      }
      continue;
    }

    let newId = oldId ?? crypto.randomUUID();
    if (oldId !== undefined) {
      const [anyById] = await db
        .select({ id: relations.id })
        .from(relations)
        .where(eq(relations.id, oldId))
        .limit(1);
      if (anyById) {
        newId = crypto.randomUUID();
        result.remapped++;
      }
    }
    const inserted = await db
      .insert(relations)
      .values({
        id: newId,
        namespaceId,
        sourceId,
        targetId,
        relationType: row.relation_type,
        weight,
        createdAt: parseDate(row.createdAt),
      })
      .onConflictDoNothing()
      .returning({ id: relations.id });
    if (inserted[0]) result.relations.inserted++;
    else result.relations.skipped++;
  }

  return result;
}
