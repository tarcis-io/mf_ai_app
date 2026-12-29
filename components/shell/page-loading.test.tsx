import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

// PageLoading renders the real LoggedInTemplate shell, an async Server Component
// that reads the session (via AppShell → auth). Stub it with a minimal shell
// that surfaces the `title`, `showUserLabel`, and children so these tests focus
// on PageLoading's own wiring without the Auth.js runtime. LoggedInTemplate has
// its own tests.
vi.mock("@/components/shell/logged-in-template", () => ({
  default: ({
    title,
    showUserLabel = true,
    children,
  }: {
    title: ReactNode;
    showUserLabel?: boolean;
    children: ReactNode;
  }) => (
    <div data-testid="shell" data-user-label={String(showUserLabel)}>
      <div data-testid="title">{title}</div>
      <div data-testid="body">{children}</div>
    </div>
  ),
}));

import PageLoading, { CardSkeleton } from "./page-loading";

afterEach(() => {
  vi.clearAllMocks();
});

describe("CardSkeleton", () => {
  it("renders a decorative pulsing card with a default height", () => {
    const { container } = render(<CardSkeleton />);
    const card = container.firstElementChild!;
    expect(card).toHaveClass("animate-pulse");
    expect(card).toHaveClass("h-60");
    // Decorative only — not announced.
    expect(card).toHaveAttribute("aria-hidden", "true");
  });

  it("accepts a custom height class", () => {
    const { container } = render(<CardSkeleton className="h-96" />);
    expect(container.firstElementChild).toHaveClass("h-96");
    expect(container.firstElementChild).not.toHaveClass("h-60");
  });
});

describe("PageLoading", () => {
  it("renders its skeleton card children inside the shell", () => {
    render(
      <PageLoading title="Batches">
        <CardSkeleton className="h-80" />
      </PageLoading>,
    );

    const body = screen.getByTestId("body");
    const card = body.querySelector(".animate-pulse");
    expect(card).not.toBeNull();
    expect(card).toHaveClass("h-80");
  });

  it("shows the given title as-is when provided", () => {
    render(
      <PageLoading title="About">
        <CardSkeleton />
      </PageLoading>,
    );

    const title = screen.getByTestId("title");
    expect(title).toHaveTextContent("About");
    // A real title isn't a skeleton.
    expect(title.querySelector(".animate-pulse")).toBeNull();
  });

  it("falls back to a skeleton title when none is given (data-derived title not loaded yet)", () => {
    render(
      <PageLoading>
        <CardSkeleton />
      </PageLoading>,
    );

    expect(screen.getByTestId("title").querySelector(".animate-pulse")).not.toBeNull();
  });

  it("forwards showUserLabel to the shell (so it matches the destination page)", () => {
    const { rerender } = render(
      <PageLoading title="Batches">
        <CardSkeleton />
      </PageLoading>,
    );
    // Defaults to true (most pages show the user label).
    expect(screen.getByTestId("shell")).toHaveAttribute("data-user-label", "true");

    rerender(
      <PageLoading title="Home" showUserLabel={false}>
        <CardSkeleton />
      </PageLoading>,
    );
    expect(screen.getByTestId("shell")).toHaveAttribute("data-user-label", "false");
  });
});
