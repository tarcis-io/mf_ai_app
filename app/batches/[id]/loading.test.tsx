import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stub the shell (an async Server Component that reads the session) so this
// focuses on the route's loading UI. See `@/test/mocks`.
vi.mock("@/components/shell/logged-in-template", async () => ({
  default: (await import("@/test/mocks")).LoggedInTemplateMock,
}));

import BatchDetailLoading from "./loading";

describe("Batch detail loading", () => {
  it("shows a skeleton title (name not known yet) and two card skeletons", () => {
    render(<BatchDetailLoading />);

    // The batch name isn't known at request time, so the title is itself a skeleton.
    expect(
      screen.getByTestId("title").querySelector(".animate-pulse"),
    ).not.toBeNull();
    // Stands in for the detail + results/files cards.
    expect(
      screen.getByTestId("body").querySelectorAll(".animate-pulse"),
    ).toHaveLength(2);
  });
});
