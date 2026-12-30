import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stub the shell (an async Server Component that reads the session) so this
// focuses on the route's loading UI. See `@/test/mocks`.
vi.mock("@/components/shell/logged-in-template", async () => ({
  default: (await import("@/test/mocks")).LoggedInTemplateMock,
}));

import AboutLoading from "./loading";

describe("About loading", () => {
  it("mirrors the page: 'About' title and four card skeletons", () => {
    render(<AboutLoading />);

    expect(screen.getByTestId("title")).toHaveTextContent("About");
    // Application + App + Service + Engine cards.
    expect(
      screen.getByTestId("body").querySelectorAll(".animate-pulse"),
    ).toHaveLength(4);
  });
});
