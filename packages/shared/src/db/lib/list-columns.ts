import { entities, memories } from "../schema.ts";

/**
 * Dashboard LIST views render only these columns. Detail reads use the
 * *_DETAIL_COLUMNS below: every normal column, still excluding the generated
 * tsvectors (measured 2026-10-02: `haystack_tsv` was 45kB of an 86kB
 * 50-row payload). Nothing outside raw-SQL BM25 reads the generated columns.
 */
export const ENTITY_LIST_COLUMNS = {
  id: entities.id,
  name: entities.name,
  type: entities.type,
  summary: entities.summary,
  importance: entities.importance,
  tags: entities.tags,
  updatedAt: entities.updatedAt,
} as const;

export const MEMORY_LIST_COLUMNS = {
  id: memories.id,
  content: memories.content,
  type: memories.type,
  importance: memories.importance,
  tags: memories.tags,
  archived: memories.archived,
  updatedAt: memories.updatedAt,
} as const;

export const ENTITY_DETAIL_COLUMNS = {
  id: entities.id,
  namespaceId: entities.namespaceId,
  name: entities.name,
  type: entities.type,
  summary: entities.summary,
  metadata: entities.metadata,
  importance: entities.importance,
  accessCount: entities.accessCount,
  tags: entities.tags,
  createdAt: entities.createdAt,
  updatedAt: entities.updatedAt,
} as const;

export const MEMORY_DETAIL_COLUMNS = {
  id: memories.id,
  namespaceId: memories.namespaceId,
  content: memories.content,
  type: memories.type,
  importance: memories.importance,
  source: memories.source,
  metadata: memories.metadata,
  tags: memories.tags,
  createdAt: memories.createdAt,
  updatedAt: memories.updatedAt,
  archived: memories.archived,
} as const;

/**
 * Conversation digests need a little more than the plain list: the digest's
 * title, `conversation_id`, status and source AI all live in `metadata`, and the
 * card also shows `source`. Still excludes the generated tsvector.
 */
export const MEMORY_DIGEST_COLUMNS = {
  ...MEMORY_LIST_COLUMNS,
  metadata: memories.metadata,
  source: memories.source,
} as const;
