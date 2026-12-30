import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stub the shell (an async Server Component that reads the session) so this
// focuses on the route's loading UI. See `@/test/mocks`.
vi.mock("@/components/shell/logged-in-template", async () => ({
  default: (await import("@/test/mocks")).LoggedInTemplateMock,
}));

import SettingsLoading from "./loading";

describe("Settings loading", () => {
  it("mirrors the page: 'Settings' title and one card skeleton", () => {
    render(<SettingsLoading />);

    expect(screen.getByTestId("title")).toHaveTextContent("Settings");
    expect(
      screen.getByTestId("body").querySelectorAll(".animate-pulse"),
    ).toHaveLength(1);
  });
});
