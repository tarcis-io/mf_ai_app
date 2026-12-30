import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stub the shell (an async Server Component that reads the session) so this
// focuses on the route's loading UI. See `@/test/mocks`.
vi.mock("@/components/shell/logged-in-template", async () => ({
  default: (await import("@/test/mocks")).LoggedInTemplateMock,
}));

import BatchesLoading from "./loading";

describe("Batches loading", () => {
  it("mirrors the page: 'Batches' title and one card skeleton", () => {
    render(<BatchesLoading />);

    expect(screen.getByTestId("title")).toHaveTextContent("Batches");
    expect(
      screen.getByTestId("body").querySelectorAll(".animate-pulse"),
    ).toHaveLength(1);
  });
});
