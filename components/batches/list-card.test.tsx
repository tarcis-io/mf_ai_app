import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBatch } from "@/test/factories";

// The card reads the session via `auth()` and fetches via `@/lib/mf-ai-service`.
// Both are stubbed so the test drives rendering directly, without the Auth.js
// runtime or a real network call. (The client's own fetch behavior is covered
// in `lib/mf-ai-service.test.ts`; the list's filtering in `batches-list.test.tsx`.)
const { auth, listBatches } = vi.hoisted(() => ({
  auth: vi.fn(),
  listBatches: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));

// Keep everything else in mf-ai-service real (types, BATCH_STATUSES); stub only the
// network call.
vi.mock("@/lib/mf-ai-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mf-ai-service")>();
  return { ...actual, listBatches };
});

import { DEFAULT_BATCH_PAGE_SIZE } from "@/lib/mf-ai-service";
import BatchesListCard from "./list-card";

/** Render the async Server Component by awaiting its resolved tree. */
async function renderCard() {
  render(await BatchesListCard());
}

/** The batch names in render order (the `.truncate` span in each row). */
function renderedNames() {
  const list = screen.queryByRole("list");
  if (!list) return [];
  return within(list)
    .getAllByRole("listitem")
    .map((li) => li.querySelector("span.truncate")?.textContent ?? "");
}

beforeEach(() => {
  auth.mockResolvedValue({ user: { id: "user-123" } });
  listBatches.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("BatchesListCard", () => {
  it("passes the session user id + default page size through to listBatches (the X-User-Id)", async () => {
    auth.mockResolvedValue({ user: { id: "google-sub-xyz" } });
    listBatches.mockResolvedValue({ batches: [], nextCursor: null });

    await renderCard();

    // The first page: the signed-in user + the default limit (100). No cursor.
    expect(listBatches).toHaveBeenCalledWith("google-sub-xyz", {
      limit: DEFAULT_BATCH_PAGE_SIZE,
    });
  });

  it("renders the batches, newest first, regardless of the service's order", async () => {
    // Deliberately out of order from the service; the card must sort by created
    // descending before handing the list to the client component. Distinct ids
    // so the rendered list's React keys (keyed by id) don't collide.
    listBatches.mockResolvedValue({
      batches: [
        makeBatch({ id: "m", name: "Middle", created: "2026-02-10T00:00:00Z" }),
        makeBatch({ id: "o", name: "Oldest", created: "2026-01-01T00:00:00Z" }),
        makeBatch({ id: "n", name: "Newest", created: "2026-03-20T00:00:00Z" }),
      ],
      nextCursor: null,
    });

    await renderCard();

    expect(renderedNames()).toEqual(["Newest", "Middle", "Oldest"]);
  });

  it("formats the created date (fixed locale + UTC) for display", async () => {
    listBatches.mockResolvedValue({
      batches: [makeBatch({ name: "Alpha", created: "2026-01-15T09:30:00Z" })],
      nextCursor: null,
    });

    await renderCard();

    // en-GB + UTC → "15 Jan 2026", and the raw ISO is kept as the <time> value.
    const time = screen.getByText("15 Jan 2026");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("dateTime", "2026-01-15T09:30:00Z");
  });

  it("surfaces a 'Load more' button when the service reports another page", async () => {
    // A non-null nextCursor from the first page must reach the client list so it
    // can offer to fetch the next 100. (The button's own behavior is covered in
    // list.test.tsx.)
    listBatches.mockResolvedValue({
      batches: [makeBatch({ name: "Alpha" })],
      nextCursor: "eyJ…",
    });

    await renderCard();

    expect(
      screen.getByRole("button", { name: /load more/i }),
    ).toBeInTheDocument();
  });

  it("omits the 'Load more' button on the last page (null cursor)", async () => {
    listBatches.mockResolvedValue({
      batches: [makeBatch({ name: "Alpha" })],
      nextCursor: null,
    });

    await renderCard();

    expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
  });

  it("shows the empty state when the user has no batches", async () => {
    listBatches.mockResolvedValue({ batches: [], nextCursor: null });

    await renderCard();

    expect(screen.getByText(/don't have any batches yet/i)).toBeInTheDocument();
  });

  it("shows an error state (not a throw) when batch loading fails", async () => {
    // The card renders the shared error body for any failed load. The specific
    // failure branches (service throws, missing session) are covered once in
    // `lib/user-batches.test.ts`; here we only assert the card's own rendering.
    listBatches.mockRejectedValue(new Error("mf_ai_service GET /batches failed: 500"));

    await renderCard();

    expect(screen.getByText(/couldn't load batches/i)).toBeInTheDocument();
    // The title still renders — only the body degrades.
    expect(screen.getByRole("heading", { name: "Batches" })).toBeInTheDocument();
  });

  it("renders the batches icon in the card title", async () => {
    listBatches.mockResolvedValue({ batches: [], nextCursor: null });

    await renderCard();

    const heading = screen.getByRole("heading", { name: "Batches" });
    const icon = heading.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });
});
