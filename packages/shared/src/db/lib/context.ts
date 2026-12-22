/**
 * Context packs: a task-scoped slice of the graph, packed under a token budget.
 *
 * Budget mode ranks through `search` and keeps items until the next one would
 * exceed the budget; full mode is the deliberate no-cap read (a browsing
 * caller, or a task that must see everything in scope). Both report exact
 * counts so a truncated pack never looks complete.
 */
import type { Db } from "../client.ts";
import { and, desc, eq, sql } from "drizzle-orm";
import { entities, memories, namespaces } from "../schema.ts";
import { CONTEXT_BUDGET_DEFAULT } from "../../types.ts";
import { ENTITY_DETAIL_COLUMNS, MEMORY_DETAIL_COLUMNS } from "./list-columns.ts";
import { resolveNamespaceId } from "./util.ts";
import { listRelations } from "./relations.ts";
import { search, type SearchHit } from "./search.ts";

/** ~4 characters per token. Deliberately cheap and model-agnostic. */
export function estimateTokens(text: string): number {
  return text.length === 0 ? 0 : Math.ceil(text.length / 4);
}

export type ContextKind = "memory" | "entity" | "relation";

/** One candidate, before packing. Content is already the text to show. */
export interface ContextCandidate {
  kind: ContextKind;
  id: string;
  namespace: string;
  type: string;
  importance?: number;
  updated_at?: string;
  title?: string;
  content: string;
  tags?: string[];
  score?: number;
  matched_terms?: number;
}

export interface ContextItem {
  kind: ContextKind;
  id: string;
  namespace: string;
  type: string;
  importance?: number;
  updated_at?: string;
  title?: string;
  content: string;
  tags?: string[];
  score?: number;
  matched_terms?: number;
  /** Estimated tokens of this item's line. */
  tokens: number;
}

export interface ContextPack {
  mode: "budget" | "full";
  task: string;
  namespace?: string;
  /** The budget in effect; null in full mode. */
  budget_tokens: number | null;
  tokens: number;
  total_items: number;
  returned: number;
  truncated: boolean;
  items: ContextItem[];
  /** The rendered pack, one line per item. */
  text: string;
}

export interface ContextOptions {
  task?: string;
  namespace?: string;
  budget_tokens?: number;
  full?: boolean;
}

function formatLine(candidate: ContextCandidate, content: string): string {
  switch (candidate.kind) {
    case "memory":
      return `- [memory:${candidate.id}] ${content}`;
    case "entity":
      return `- [entity:${candidate.id}] ${candidate.title ?? ""}: ${content}`;
    case "relation":
      return `- [relation:${candidate.id}] ${content}`;
  }
}

function makeItem(
  candidate: ContextCandidate,
  content: string,
  line = formatLine(candidate, content),
): ContextItem {
  return {
    kind: candidate.kind,
    id: candidate.id,
    namespace: candidate.namespace,
    type: candidate.type,
    ...(candidate.importance !== undefined
      ? { importance: candidate.importance }
      : {}),
    ...(candidate.updated_at !== undefined
      ? { updated_at: candidate.updated_at }
      : {}),
    ...(candidate.title !== undefined ? { title: candidate.title } : {}),
    content,
    ...(candidate.tags !== undefined ? { tags: candidate.tags } : {}),
    ...(candidate.score !== undefined ? { score: candidate.score } : {}),
    ...(candidate.matched_terms !== undefined
      ? { matched_terms: candidate.matched_terms }
      : {}),
    tokens: estimateTokens(line),
  };
}

/** Flatten whitespace so a multi-line memory costs one line in the pack. */
function compactContent(content: string): string {
  return content.trim().replace(/\s+/g, " ");
}

/**
 * Pack candidates in order. `full` (or a zero budget) includes everything with
 * no cap; otherwise stop at the first item that would push the rendered text
 * over budget. A first item that alone exceeds the budget is clipped rather
 * than dropped, so a tiny budget still returns something.
 */
export function buildContext(
  candidates: ContextCandidate[],
  opts: {
    task: string;
    namespace?: string;
    budget_tokens?: number;
    full?: boolean;
  },
): ContextPack {
  const task = opts.task;
  const namespace = opts.namespace;
  const full = opts.full === true || opts.budget_tokens === 0;

  if (full) {
    const lines = candidates.map((c) => formatLine(c, c.content));
    const items = candidates.map((c, i) => makeItem(c, c.content, lines[i]!));
    const text = lines.join("\n");
    return {
      mode: "full",
      task,
      ...(namespace !== undefined ? { namespace } : {}),
      budget_tokens: null,
      tokens: estimateTokens(text),
      total_items: candidates.length,
      returned: items.length,
      truncated: false,
      items,
      text,
    };
  }

  const budget = opts.budget_tokens ?? CONTEXT_BUDGET_DEFAULT;
  const lines: string[] = [];
  const items: ContextItem[] = [];
  let cut = false;

  for (const candidate of candidates) {
    const content = compactContent(candidate.content);
    const line = formatLine(candidate, content);
    if (estimateTokens([...lines, line].join("\n")) > budget) {
      if (items.length === 0) {
        // Nothing fits: keep a prefix of the first item so the pack is not empty.
        const maxChars = budget * 4;
        const clippedLine = `${line.slice(0, Math.max(maxChars - 1, 0))}…`;
        if (clippedLine) {
          const prefixLength = line.length - content.length;
          const prefix = line.slice(0, prefixLength);
          const clippedContent = clippedLine.startsWith(prefix)
            ? clippedLine.slice(prefixLength)
            : clippedLine;
          lines.push(clippedLine);
          items.push(makeItem(candidate, clippedContent, clippedLine));
          cut = clippedLine !== line;
        }
      }
      break;
    }
    lines.push(line);
    items.push(makeItem(candidate, content, line));
  }

  const text = lines.join("\n");
  const omitted = candidates.length - items.length;
  return {
    mode: "budget",
    task,
    ...(namespace !== undefined ? { namespace } : {}),
    budget_tokens: budget,
    tokens: estimateTokens(text),
    total_items: candidates.length,
    returned: items.length,
    truncated: omitted > 0 || cut,
    items,
    text,
  };
}

function hitToCandidate(hit: SearchHit): ContextCandidate {
  const base = {
    id: hit.id,
    namespace: hit.namespace,
    type: hit.type,
    importance: hit.importance,
    updated_at: hit.updated_at,
    score: hit.score,
    matched_terms: hit.matched_terms,
  };
  if (hit.kind === "entity") {
    return {
      ...base,
      kind: "entity",
      title: hit.name,
      content: hit.snippet || hit.content || hit.name || "",
    };
  }
  return { ...base, kind: "memory", content: hit.snippet || hit.content || "" };
}

/** Page size and cap for the full-mode relation sweep. */
const RELATION_PAGE = 500;
const RELATION_MAX = 10_000;

/**
 * Build a context pack for `task`. Budget mode is ranked retrieval via
 * `search` (25 candidates max); full mode reads every non-archived memory,
 * every entity and every relation in scope, uncapped by tokens.
 */
export async function getContext(
  db: Db,
  ownerId: string,
  opts: ContextOptions = {},
): Promise<ContextPack> {
  const task = (opts.task ?? "").trim();
  const full = opts.full === true || opts.budget_tokens === 0;

  // Validate once: a typo'd namespace must throw, not look like an empty pack.
  let namespaceId: string | undefined;
  if (opts.namespace !== undefined) {
    namespaceId = await resolveNamespaceId(db, ownerId, opts.namespace);
  }

  if (!full) {
    const hits = await search(db, ownerId, {
      q: task,
      namespace: opts.namespace,
      limit: 25,
    });
    return buildContext(hits.map(hitToCandidate), {
      task,
      namespace: opts.namespace,
      budget_tokens: opts.budget_tokens,
      full: false,
    });
  }

  const memoryWhere =
    namespaceId !== undefined
      ? and(
          sql`${memories.archived} IS NOT TRUE`,
          eq(namespaces.ownerId, ownerId),
          eq(memories.namespaceId, namespaceId),
        )
      : and(
          sql`${memories.archived} IS NOT TRUE`,
          eq(namespaces.ownerId, ownerId),
        );
  const memoryRows = await db
    .select({ ...MEMORY_DETAIL_COLUMNS, namespace: namespaces.name })
    .from(memories)
    .innerJoin(namespaces, eq(namespaces.id, memories.namespaceId))
    .where(memoryWhere)
    .orderBy(desc(memories.importance), desc(memories.updatedAt));

  const entityWhere =
    namespaceId !== undefined
      ? and(
          eq(namespaces.ownerId, ownerId),
          eq(entities.namespaceId, namespaceId),
        )
      : eq(namespaces.ownerId, ownerId);
  const entityRows = await db
    .select({ ...ENTITY_DETAIL_COLUMNS, namespace: namespaces.name })
    .from(entities)
    .innerJoin(namespaces, eq(namespaces.id, entities.namespaceId))
    .where(entityWhere)
    .orderBy(desc(entities.importance), desc(entities.updatedAt));

  const relationRows: Array<Record<string, unknown>> = [];
  for (let offset = 0; offset < RELATION_MAX; offset += RELATION_PAGE) {
    const page = (await listRelations(db, ownerId, {
      namespace: opts.namespace,
      limit: RELATION_PAGE,
      offset,
    })) as Array<Record<string, unknown>>;
    relationRows.push(...page);
    if (page.length < RELATION_PAGE) break;
  }

  const namespaceRows = await db
    .select({ id: namespaces.id, name: namespaces.name })
    .from(namespaces)
    .where(eq(namespaces.ownerId, ownerId));
  const namespaceNames = new Map(
    namespaceRows.map((row) => [String(row.id), String(row.name)]),
  );

  const candidates: ContextCandidate[] = [
    ...memoryRows.map((row) => ({
      kind: "memory" as const,
      id: String(row.id),
      namespace: String(row.namespace),
      type: String(row.type ?? "fact"),
      ...(row.importance !== null ? { importance: Number(row.importance) } : {}),
      ...(row.updatedAt !== null ? { updated_at: String(row.updatedAt) } : {}),
      content: String(row.content),
      ...(Array.isArray(row.tags) ? { tags: row.tags.map(String) } : {}),
    })),
    ...entityRows.map((row) => ({
      kind: "entity" as const,
      id: String(row.id),
      namespace: String(row.namespace),
      type: String(row.type),
      ...(row.importance !== null ? { importance: Number(row.importance) } : {}),
      ...(row.updatedAt !== null ? { updated_at: String(row.updatedAt) } : {}),
      title: String(row.name),
      content: String(row.summary || row.name),
      ...(Array.isArray(row.tags) ? { tags: row.tags.map(String) } : {}),
    })),
    ...relationRows.map((row) => {
      const type = String(row.relation_type ?? "related");
      const weight =
        row.weight === null || row.weight === undefined
          ? undefined
          : Number(row.weight);
      return {
        kind: "relation" as const,
        id: String(row.id),
        namespace:
          namespaceNames.get(String(row.namespace_id)) ??
          String(row.namespace_id),
        type,
        ...(row.created_at !== null && row.created_at !== undefined
          ? { updated_at: String(row.created_at) }
          : {}),
        content: `${String(row.source_name)} -> ${String(row.target_name)} (${type}${weight === undefined ? "" : `, ${weight}`})`,
      };
    }),
  ];

  return buildContext(candidates, {
    task,
    namespace: opts.namespace,
    full: true,
  });
}
