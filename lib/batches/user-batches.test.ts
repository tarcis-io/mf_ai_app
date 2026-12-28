import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBatch } from "@/test/factories";

// The loaders read the session via `auth()` and fetch via `@/lib/mf-ai-service`:
// loadUserBatchSummary fetches the per-user summary (`getBatchSummary`, for the
// home card), loadUserBatchesPage fetches one page (`listBatches`, for the
// list). Stub all three so we test the loaders' own orchestration (session
// check, error shaping, logging) without the Auth.js runtime or a real network
// call. The card consumers (summary-card / list-card) also exercise these
// end-to-end.
const { auth, getBatchSummary, listBatches } = vi.hoisted(() => ({
  auth: vi.fn(),
  getBatchSummary: vi.fn(),
  listBatches: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/mf-ai-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mf-ai-service")>();
  return { ...actual, getBatchSummary, listBatches };
});

import { loadUserBatchSummary, loadUserBatchesPage } from "./user-batches";

/** A representative BatchSummary (the app-side shape getBatchSummary returns). */
const SUMMARY = {
  total: 3,
  counts: { creating: 2, created: 0, processing: 0, processed: 1, error: 0 },
  storageBytes: 16,
};

beforeEach(() => {
  auth.mockReset();
  getBatchSummary.mockReset();
  listBatches.mockReset();
  auth.mockResolvedValue({ user: { id: "user-123" } });
  getBatchSummary.mockResolvedValue(SUMMARY);
  listBatches.mockResolvedValue({ batches: [makeBatch()], nextCursor: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadUserBatchSummary", () => {
  it("returns the summary for the signed-in user, passing the id to getBatchSummary", async () => {
    auth.mockResolvedValue({ user: { id: "google-sub-xyz" } });

    const result = await loadUserBatchSummary("Test");

    expect(result).toEqual({ summary: SUMMARY });
    expect(getBatchSummary).toHaveBeenCalledWith("google-sub-xyz");
  });

  it("returns an error result (without fetching) when the session has no user id", async () => {
    auth.mockResolvedValue({ user: {} });

    const result = await loadUserBatchSummary("Test");

    expect(result).toEqual({ error: true });
    expect(getBatchSummary).not.toHaveBeenCalled();
  });

  it("returns an error result when the fetch throws, and logs it with the label", async () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    getBatchSummary.mockRejectedValue(
      new Error("mf_ai_service GET /batches/summary failed: 500"),
    );

    const result = await loadUserBatchSummary("BatchesCard");

    expect(result).toEqual({ error: true });
    // The failure is logged server-side (with the caller's label) so a backend
    // outage is diagnosable rather than a silent error state.
    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0]![0]).toContain("BatchesCard");
  });

  it("re-throws Next's hanging-promise rejection instead of swallowing it", async () => {
    // Regression guard for the production error: under Cache Components / PPR,
    // Next aborts a still-in-flight fetch() when the prerender completes by
    // rejecting it with an internal error whose digest is
    // `HANGING_PROMISE_REJECTION`. That control-flow signal must propagate — not
    // be caught and turned into `{ error: true }`. `unstable_rethrow` recognizes
    // it by that digest; we reproduce one here.
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const hangingPromise = Object.assign(
      new Error("During prerendering, fetch() rejects when the prerender is complete."),
      { digest: "HANGING_PROMISE_REJECTION" },
    );
    getBatchSummary.mockRejectedValue(hangingPromise);

    await expect(loadUserBatchSummary("BatchesCard")).rejects.toBe(hangingPromise);
    // It's control flow, not a real failure, so it must NOT be logged as one.
    expect(logSpy).not.toHaveBeenCalled();
  });
});

describe("loadUserBatchesPage", () => {
  it("returns one page for the signed-in user, forwarding the id + options to listBatches", async () => {
    auth.mockResolvedValue({ user: { id: "google-sub-xyz" } });
    listBatches.mockResolvedValue({
      batches: [makeBatch({ id: "b1" })],
      nextCursor: "eyJ…",
    });

    const result = await loadUserBatchesPage("BatchesListCard", {
      cursor: "prev-cursor",
      limit: 100,
    });

    expect(result).toEqual({ batches: [makeBatch({ id: "b1" })], nextCursor: "eyJ…" });
    expect(listBatches).toHaveBeenCalledWith("google-sub-xyz", {
      cursor: "prev-cursor",
      limit: 100,
    });
  });

  it("defaults to no options (first page) when none are given", async () => {
    await loadUserBatchesPage("BatchesListCard");

    expect(listBatches).toHaveBeenCalledWith("user-123", {});
  });

  it("returns an error result (without fetching) when the session has no user id", async () => {
    auth.mockResolvedValue({ user: {} });

    const result = await loadUserBatchesPage("BatchesListCard", { limit: 100 });

    expect(result).toEqual({ error: true });
    expect(listBatches).not.toHaveBeenCalled();
  });

  it("returns an error result when the fetch throws, and logs it with the label", async () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    listBatches.mockRejectedValue(
      new Error("mf_ai_service GET /batches failed: 500"),
    );

    const result = await loadUserBatchesPage("loadMoreBatchesAction", {
      cursor: "c1",
    });

    expect(result).toEqual({ error: true });
    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0]![0]).toContain("loadMoreBatchesAction");
  });

  it("re-throws Next's hanging-promise rejection instead of swallowing it", async () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const hangingPromise = Object.assign(
      new Error("During prerendering, fetch() rejects when the prerender is complete."),
      { digest: "HANGING_PROMISE_REJECTION" },
    );
    listBatches.mockRejectedValue(hangingPromise);

    await expect(
      loadUserBatchesPage("BatchesListCard", { limit: 100 }),
    ).rejects.toBe(hangingPromise);
    expect(logSpy).not.toHaveBeenCalled();
  });
});
