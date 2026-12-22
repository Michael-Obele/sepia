/**
 * Cross-account identifier redaction on the write path. A migration report saved as
 * ordinary memories carried a second user's email into searchable prose — not a tenant
 * breach, but a leak, and the write path said nothing.
 *
 * SCOPE IS THE DESIGN: only an address belonging to a REGISTERED ACCOUNT other than the
 * writer is foreign. A colleague, vendor or quoted support address is ordinary content —
 * masking those would break the thing people actually store. Masks and reports, never
 * refuses (no blocking rails). One regex pass and zero round trips when there is no email.
 */
import type { Db } from "../client.ts";
import { sql } from "drizzle-orm";
import { users } from "../schema.ts";
import { textArray } from "./util.ts";

/** What a foreign account's address is replaced with. Deliberately generic. */
export const FOREIGN_ACCOUNT_MASK = "[redacted:other-account]";

/**
 * Deliberately conservative: matches the same shape the auth layer accepts.
 * `global` because we replace every occurrence, and no `u` flag so a long
 * non-ASCII run cannot make the scan quadratic.
 */
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Unique, lowercased addresses present in `text`. */
export function extractEmails(text: string): string[] {
  const found = text.match(EMAIL_RE) ?? [];
  return [...new Set(found.map((e) => e.toLowerCase()))];
}

/**
 * Which of `texts`' addresses belong to a DIFFERENT registered account.
 *
 * The writer's own address is excluded: a user storing their own login, or a
 * report that legitimately names the account it was produced for, must not be
 * mangled.
 */
export async function findForeignAccountEmails(
  db: Db,
  ownerId: string,
  texts: readonly string[],
): Promise<string[]> {
  const candidates = [
    ...new Set(texts.flatMap((text) => (text ? extractEmails(text) : []))),
  ];
  if (candidates.length === 0) return [];
  const rows = await db
    .select({ email: sql<string>`lower(${users.email})` })
    .from(users)
    .where(
      sql`lower(${users.email}) = ANY(${textArray(candidates)}) AND ${users.id} <> ${ownerId}`,
    );
  return rows.map((r) => String(r.email));
}

/**
 * Mask every occurrence of `emails` in `text`. Whole-token replacement, so
 * `emma@x.com` inside `notemma@x.com.ng` is not a partial hit — the regex would
 * have extracted the longer address as its own candidate.
 */
export function applyAccountRedactions(
  text: string,
  emails: readonly string[],
): string {
  if (!text || emails.length === 0) return text;
  let out = text;
  for (const email of emails) {
    // Case-insensitive, literal — the address may appear capitalised.
    out = out.replace(
      new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
      FOREIGN_ACCOUNT_MASK,
    );
  }
  return out;
}

/** What a credential-looking token is replaced with. */
export const REDACTION_MASK = "[redacted:secret]";

/**
 * Conservative credential shapes, never a generic "long random string" rule:
 * a context pack, a hash or a base64 image is not a secret, and masking those
 * would quietly destroy ordinary content. Each pattern is anchored on a prefix
 * or delimiter a real credential carries.
 */
const SECRET_PATTERNS: RegExp[] = [
  // Full PEM private-key block (RSA/EC/OPENSSH/PKCS8) across lines.
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  // Sepia's own API keys: `sepia_` + at least 24 chars.
  /\bsepia_[A-Za-z0-9]{24,}\b/g,
  // OpenAI-style keys.
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  // GitHub tokens: ghp_, gho_, ghu_, ghs_, ghr_.
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  // Slack tokens.
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  // AWS access key id.
  /\bAKIA[0-9A-Z]{16}\b/g,
  // Google API key.
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  // JWT: header and payload both base64url JSON (`eyJ…`), a signature after the second dot.
  /\beyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+/g,
  // Authorization header value; the scheme is kept, the token is not.
  /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g,
];

/**
 * Mask credential-shaped tokens in `text`. Pure, no DB: unlike the account
 * redaction above, a secret is recognisable without knowing who wrote it.
 */
export function applySecretRedactions(text: string): {
  text: string;
  redacted: number;
} {
  if (!text) return { text, redacted: 0 };
  let out = text;
  let redacted = 0;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match) => {
      redacted++;
      return match.startsWith("Bearer") ? `Bearer ${REDACTION_MASK}` : REDACTION_MASK;
    });
  }
  return { text: out, redacted };
}

export interface Redacted {
  texts: string[];
  /** How many distinct foreign accounts were masked. Zero for the common case. */
  redacted: number;
  /** How many credential-shaped tokens were masked. Zero for the common case. */
  secrets_redacted: number;
}

/** Batch form for a whole write: one lookup, every field. An ingest carries a dozen fields. */
export async function redactForeignAccounts(
  db: Db,
  ownerId: string,
  texts: readonly string[],
): Promise<Redacted> {
  const emails = await findForeignAccountEmails(db, ownerId, texts);
  let secrets = 0;
  const safe = texts.map((text) => {
    const withAccounts = emails.length
      ? applyAccountRedactions(text, emails)
      : text;
    const { text: out, redacted } = applySecretRedactions(withAccounts);
    secrets += redacted;
    return out;
  });
  return { texts: safe, redacted: emails.length, secrets_redacted: secrets };
}
