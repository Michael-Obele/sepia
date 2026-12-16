import { McpError } from "tmcp";
import type { McpServer } from "tmcp";
import { tool } from "tmcp/utils";
import {
  describeError,
  fingerprintSession,
  isPreSendNetworkError,
  recordTelemetrySafe,
} from "@sepia/shared";
import { db, MemoryError } from "../db.ts";

/**
 * Sepia's brain-circuit mark (matches the dashboard favicon), as a data URI.
 * Self-contained: no server round-trip, works in dev and prod, and clients
 * that render tool icons (MCP spec 2026-07-28) can display it.
 */
const SEPIA_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="translate(-0.5455 0.7273) scale(1.272727)" fill="none" stroke="#D4956A" stroke-width="2.28" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18A4 4 0 1 0 19.967 17.483A4 4 0 0 0 20.523 10.895A4 4 0 0 0 17.997 5.125A3 3 0 1 0 12 5Z"/><path d="M11.55 18.4V4.9"/><path d="M13.15 9.9H16.00"/><path d="M13.15 16.9H17.00"/><circle cx="17.45" cy="9.9" r="1.45" fill="#D4956A"/><circle cx="18.45" cy="16.9" r="1.45" fill="#D4956A"/></g></svg>`;

export const SEPIA_ICON: {
  src: string;
  mimeType: string;
  sizes: string[];
} = {
  src: `data:image/svg+xml,${encodeURIComponent(SEPIA_ICON_SVG)}`,
  mimeType: "image/svg+xml",
  sizes: ["any"],
};

/** Post-handler telemetry for safe(): recorded once, after success or failure. */
export interface SafeTelemetryConfig<T> {
  tool: string;
  server: McpServer<any, any>;
  action?: (args: T) => string | null | undefined;
  engine?: (args: T) => string | null | undefined;
}

/**
 * Turn business errors into MCP tool errors (the model reads a message) while letting
 * protocol McpErrors propagate. G2: schemas are `looseObject`, so unknown keys survive
 * validation — we diff actual keys against declared ones and report extras as
 * `ignored_args` (the 2026-09-29 incident: `q` vanished before the handler ran). Top-level
 * only; keys inside nested objects are still stripped by their `v.object`.
 */
export function safe<Schema extends { entries: Record<string, unknown> }, T>(
  schema: Schema,
  handler: (args: T) => Promise<unknown>,
  telemetry?: SafeTelemetryConfig<T>,
) {
  const declared = new Set(Object.keys(schema.entries));
  return async (args: T) => {
    const telemetryUser = telemetry
      ? (telemetry.server.ctx?.custom?.user as { id: string } | undefined)
      : undefined;
    const startedAt = telemetryUser ? Date.now() : 0;
    const record = async (
      outcome: "ok" | "error",
      errorCode: string | undefined,
      resultChars: number,
    ) => {
      if (!telemetry || !telemetryUser?.id) return;
      try {
        const latencyMs = Date.now() - startedAt;
        recordTelemetrySafe(db(), {
          ownerId: telemetryUser.id,
          sessionHash: await telemetrySession(telemetry.server.ctx),
          tool: telemetry.tool,
          action: telemetry.action?.(args) ?? null,
          engine: telemetry.engine?.(args) ?? null,
          latencyMs,
          resultChars,
          options:
            outcome === "ok"
              ? { outcome }
              : { outcome, error_code: errorCode ?? "error" },
        });
      } catch {
        // Telemetry must never surface an error to the caller.
      }
    };
    try {
      const value = await handler(args);
      // A switch with no matching case resolves to undefined — that is a
      // handler bug, not a result. Throwing here turns it into a clean
      // [invalid_input] tool error instead of malformed success content.
      if (value === undefined)
        throw new MemoryError("invalid_input", "tool handler returned no result");
      const sent =
        args && typeof args === "object" ? Object.keys(args as object) : [];
      const ignored = sent.filter((k) => !declared.has(k));
      if (
        ignored.length > 0 &&
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
      ) {
        const text = JSON.stringify(
          {
            ...(value as Record<string, unknown>),
            ignored_args: ignored,
            hint: `Unknown argument(s) ignored: ${ignored.join(", ")}. They are not in this tool's input schema and did NOT apply — match arguments to the schema before retrying.`,
          },
          null,
          2,
        );
        await record("ok", undefined, text.length);
        return tool.text(text);
      }
      const text = JSON.stringify(value, null, 2);
      await record("ok", undefined, text.length);
      return tool.text(text);
    } catch (error) {
      await record(
        "error",
        error instanceof MemoryError ? error.code : "error",
        0,
      );
      if (error instanceof McpError) throw error;
      if (error instanceof MemoryError) {
        return tool.error(`[${error.code}] ${error.message}`);
      }
      // A pre-send connection failure did NOT run the operation, so say that
      // plainly: the model retries instead of inventing a result. The raw
      // Drizzle message (`Failed query: select …`) tells it nothing it can use.
      if (isPreSendNetworkError(error)) {
        return tool.error(
          "[database_unreachable] the database was briefly unreachable and this " +
            "operation did NOT run — retrying the same call is safe.",
        );
      }
      return tool.error(describeError(error));
    }
  };
}

/**
 * Session identity for telemetry correlation — the MCP transport session for the
 * current agent conversation, salted so it cannot be linked across days.
 *
 * Returns null when the transport has no session, so uncorrelated calls are
 * REPORTED as uncorrelated instead of being quietly attributed to a bucket.
 * The summary surfaces that coverage rather than pretending it is complete.
 */
export async function telemetrySession(ctx: {
  sessionId?: string;
  sessionInfo?: { clientInfo?: { name?: string } };
}): Promise<string | null> {
  if (!ctx.sessionId) return null;
  return fingerprintSession([
    ctx.sessionId,
    ctx.sessionInfo?.clientInfo?.name ?? "",
  ]);
}
