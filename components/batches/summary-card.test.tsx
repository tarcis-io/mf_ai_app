import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BatchSummary } from "@/lib/mf-ai-service";

// The card reads the session via `auth()` and fetches the summary via
// `@/lib/mf-ai-service`. Both are stubbed here so the test drives the card's
// rendering directly, without the Auth.js runtime or a real network call. (The
// client's own behavior is covered in `lib/mf-ai-service.test.ts`.)
const { auth, getBatchSummary } = vi.hoisted(() => ({
  auth: vi.fn(),
  getBatchSummary: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));

// Keep the real `BATCH_STATUSES` (the card iterates it); only the network call
// `getBatchSummary` is stubbed.
vi.mock("@/lib/mf-ai-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mf-ai-service")>();
  return { ...actual, getBatchSummary };
});

// next/link's real click handler hands off to the App Router, which isn't wired
// up in jsdom. The card only needs Link to render an anchor with its href (the
// "View all batches" action), so stub it with the shared plain-anchor mock.
vi.mock("next/link", async () => ({
  default: (await import("@/test/mocks")).LinkMock,
}));

import { STATUS_COLORS, STATUS_LABELS } from "./status-badge";
import BatchesCard from "./summary-card";

/** A BatchSummary with zeroed defaults; override any field per test. */
function makeSummary(overrides: Partial<BatchSummary> = {}): BatchSummary {
  return {
    total: 0,
    counts: { creating: 0, created: 0, processing: 0, processed: 0, error: 0 },
    storageBytes: 0,
    ...overrides,
  };
}

/** Render the async Server Component by awaiting its resolved tree. */
async function renderCard() {
  render(await BatchesCard());
}

beforeEach(() => {
  auth.mockResolvedValue({ user: { id: "user-123" } });
  getBatchSummary.mockReset();
  getBatchSummary.mockResolvedValue(makeSummary());
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("BatchesCard", () => {
  it("passes the session user id through to getBatchSummary (the X-User-Id)", async () => {
    auth.mockResolvedValue({ user: { id: "google-sub-xyz" } });
    getBatchSummary.mockResolvedValue(makeSummary());

    await renderCard();

    expect(getBatchSummary).toHaveBeenCalledWith("google-sub-xyz");
  });

  it("shows the total and a breakdown of all five statuses", async () => {
    getBatchSummary.mockResolvedValue(
      makeSummary({
        total: 5,
        counts: { creating: 0, created: 2, processing: 1, processed: 1, error: 1 },
      }),
    );

    await renderCard();

    const card = screen.getByRole("region", { name: "Batches" });

    // Total.
    expect(within(card).getByText("5")).toBeInTheDocument();
    expect(within(card).getByText("batches total")).toBeInTheDocument();

    // Every status label is present...
    for (const label of [
      "Creating",
      "Created",
      "Processing",
      "Processed",
      "Error",
    ]) {
      expect(within(card).getByText(label)).toBeInTheDocument();
    }

    // ...and each count sits next to its label (a <div> row: <dt>label</dt><dd>n</dd>).
    const row = (label: string) =>
      within(card).getByText(label).closest("div")!;
    expect(within(row("Created")).getByText("2")).toBeInTheDocument();
    expect(within(row("Processing")).getByText("1")).toBeInTheDocument();
    expect(within(row("Creating")).getByText("0")).toBeInTheDocument();
  });

  it("shows the total storage used, formatted", async () => {
    getBatchSummary.mockResolvedValue(makeSummary({ total: 3, storageBytes: 2048 }));

    await renderCard();

    const card = screen.getByRole("region", { name: "Batches" });
    // 2048 bytes → "2 KiB" via formatBytes.
    expect(within(card).getByText("2 KiB stored")).toBeInTheDocument();
  });

  it("uses the singular 'batch' when the total is exactly one", async () => {
    getBatchSummary.mockResolvedValue(
      makeSummary({ total: 1, counts: { creating: 0, created: 1, processing: 0, processed: 0, error: 0 } }),
    );

    await renderCard();

    expect(screen.getByText("batch total")).toBeInTheDocument();
  });

  it("shows an error state (not a throw) when the summary fails to load", async () => {
    // The card renders the shared error body for any failed load. The specific
    // failure branches (service throws, missing session) are covered once in
    // `lib/batches/user-batches.test.ts`; here we only assert the card's own rendering.
    getBatchSummary.mockRejectedValue(
      new Error("mf_ai_service GET /batches/summary failed: 500"),
    );

    await renderCard();

    expect(screen.getByText(/couldn't load batches/i)).toBeInTheDocument();
    // The title still renders — only the body degrades.
    expect(screen.getByRole("heading", { name: "Batches" })).toBeInTheDocument();
  });

  it("renders the batches icon in the card title", async () => {
    getBatchSummary.mockResolvedValue(makeSummary());

    await renderCard();

    // The shared batches glyph sits beside the heading text. It's decorative
    // (aria-hidden), so the heading's accessible name stays "Batches"; reach the
    // svg through the heading element rather than by role.
    const heading = screen.getByRole("heading", { name: "Batches" });
    const icon = heading.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("renders a colored indicator dot for every status", async () => {
    getBatchSummary.mockResolvedValue(
      makeSummary({ total: 1, counts: { creating: 0, created: 1, processing: 0, processed: 0, error: 0 } }),
    );

    await renderCard();

    const card = screen.getByRole("region", { name: "Batches" });
    // One dot per status row, each carrying its status's semantic color inline.
    // Derive the expectations from the source maps (STATUS_LABELS/STATUS_COLORS)
    // so a palette change updates the test automatically instead of breaking it.
    for (const [status, label] of Object.entries(STATUS_LABELS)) {
      const row = within(card).getByText(label).closest("div")!;
      // The dot is the decorative span inside the row's <dt>.
      const dot = row.querySelector('span[aria-hidden="true"]');
      expect(dot).not.toBeNull();
      expect(dot).toHaveStyle({
        backgroundColor: STATUS_COLORS[status as keyof typeof STATUS_COLORS],
      });
    }
  });

  it("links to the full batches page from the card", async () => {
    getBatchSummary.mockResolvedValue(makeSummary());

    await renderCard();

    const link = screen.getByRole("link", { name: /view all batches/i });
    expect(link).toHaveAttribute("href", "/batches");
  });

  it("keeps the batches link available even in the error state", async () => {
    // The link lives in the card shell (shared by both states), so a failed
    // load still offers a way through to the full page.
    getBatchSummary.mockRejectedValue(new Error("boom"));

    await renderCard();

    expect(screen.getByText(/couldn't load batches/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /view all batches/i }),
    ).toHaveAttribute("href", "/batches");
  });
});
