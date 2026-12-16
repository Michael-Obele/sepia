/** Live docs drift check: local DOCS_VERSION vs the served /version. Never deploys. */
import { DOCS_VERSION } from "@sepia/shared/types";
import { compareVersions } from "./docs-manifest.ts";

export type DriftVerdict = "match" | "local-ahead" | "local-behind";

export function compareDottedVersions(a: string, b: string): number {
  return compareVersions(a, b);
}

export function driftVerdict(
  localVersion: string,
  servedVersion: string,
): DriftVerdict {
  const cmp = compareVersions(localVersion, servedVersion);
  return cmp === 0 ? "match" : cmp > 0 ? "local-ahead" : "local-behind";
}

export function resolveDriftBase(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
): string {
  const arg = argv.find((a) => a !== "" && !a.startsWith("-"));
  const raw = arg ?? (env.SEPIA_BASE_URL || "https://sepia.fly.dev");
  return raw.replace(/\/+$/, "") || "https://sepia.fly.dev";
}

/** Dotted-numeric versions only: digits separated by at least one dot. */
export function isDottedNumericVersion(v: string): boolean {
  return /^\d+(\.\d+)+$/.test(v);
}

async function main(): Promise<number> {
  if (!isDottedNumericVersion(DOCS_VERSION)) {
    console.error(
      "error: local DOCS_VERSION " + JSON.stringify(DOCS_VERSION) +
        " is not a dotted-numeric version (expected digits separated by dots, e.g. 1.17.0)",
    );
    return 1;
  }
  const base = resolveDriftBase(process.argv.slice(2));
  const url = base + "/version";
  let served: string;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      console.error("error: GET " + url + " returned " + res.status);
      return 1;
    }
    const body = (await res.json()) as { docs_version?: unknown };
    if (typeof body.docs_version !== "string" || !body.docs_version) {
      console.error("error: " + url + " did not return a docs_version string");
      return 1;
    }
    if (!isDottedNumericVersion(body.docs_version)) {
      console.error(
        "error: served docs_version " + JSON.stringify(body.docs_version) +
          " is not a dotted-numeric version (expected digits separated by dots, e.g. 1.17.0)",
      );
      return 1;
    }
    served = body.docs_version;
  } catch (error) {
    console.error(
      "error: failed to fetch " + url + ": " +
        (error instanceof Error ? error.message : String(error)),
    );
    return 1;
  }

  console.log("local DOCS_VERSION: " + DOCS_VERSION);
  console.log("served docs_version: " + served + " (" + url + ")");
  const verdict = driftVerdict(DOCS_VERSION, served);
  if (verdict === "match") {
    console.log("docs versions are in sync");
    return 0;
  }
  if (verdict === "local-ahead") {
    console.error(
      "drift: local DOCS_VERSION is ahead of the served docs_version — deploy pending: ask before fly deploy, then re-run `bun run check:drift`",
    );
    return 1;
  }
  console.error(
    "drift: local DOCS_VERSION is behind the served docs_version — pull/rebase/stamp docs: pull or rebase onto the deployed version, run `bun run scripts/stamp-docs-version.ts`, then re-run `bun run check:drift`",
  );
  return 1;
}

if (import.meta.main) {
  process.exit(await main());
}
