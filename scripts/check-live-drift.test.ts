/** Pure tests for the live-drift verdict — no network. */
import { describe, expect, test } from "bun:test";
import {
  compareDottedVersions,
  driftVerdict,
  resolveDriftBase,
} from "./check-live-drift.ts";

describe("compareDottedVersions", () => {
  test("compares numerically, not lexicographically (1.10 > 1.9)", () => {
    expect(compareDottedVersions("1.10.0", "1.9.0")).toBe(1);
    expect(compareDottedVersions("1.9.0", "1.10.0")).toBe(-1);
  });

  test("missing segments count as zero (1.17 == 1.17.0)", () => {
    expect(compareDottedVersions("1.17", "1.17.0")).toBe(0);
    expect(compareDottedVersions("1.17.0", "1.17")).toBe(0);
  });

  test("equal versions compare to 0", () => {
    expect(compareDottedVersions("1.17.0", "1.17.0")).toBe(0);
  });
});

describe("driftVerdict", () => {
  test("match when local equals served", () => {
    expect(driftVerdict("1.17.0", "1.17.0")).toBe("match");
  });

  test("local-ahead when local is newer than served", () => {
    expect(driftVerdict("1.17.0", "1.16.0")).toBe("local-ahead");
  });

  test("local-behind when local is older than served", () => {
    expect(driftVerdict("1.16.0", "1.17.0")).toBe("local-behind");
  });
});

describe("resolveDriftBase", () => {
  test("first non-flag arg wins over the env var", () => {
    expect(
      resolveDriftBase(["http://localhost:8484"], {
        SEPIA_BASE_URL: "https://example.test",
      }),
    ).toBe("http://localhost:8484");
  });

  test("flags are skipped when looking for the arg", () => {
    expect(resolveDriftBase(["--verbose", "http://localhost:8484"])).toBe(
      "http://localhost:8484",
    );
  });

  test("env SEPIA_BASE_URL is the fallback, trailing slash stripped", () => {
    expect(
      resolveDriftBase([], { SEPIA_BASE_URL: "https://example.test/" }),
    ).toBe("https://example.test");
  });

  test("defaults to the hosted server", () => {
    expect(resolveDriftBase([], {})).toBe("https://sepia.fly.dev");
  });
});