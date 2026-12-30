import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { APP_DESCRIPTION, APP_VERSION, DEVELOPER } from "@/lib/app-info";

// About composes the shared LoggedInTemplate (an async Server Component that
// reads the session). Stub it with a minimal shell that surfaces the `title`
// prop and children, so this test verifies the page's own content without
// pulling in auth. LoggedInTemplate has its own tests. The `templateSpy` (via
// vi.hoisted so it's reachable in the hoisted mock factory) lets us assert the
// page actually delegates to LoggedInTemplate, not just that a heading renders.
const { templateSpy } = vi.hoisted(() => ({ templateSpy: vi.fn() }));

vi.mock("@/components/shell/logged-in-template", () => ({
  default: (props: { title: string; children: ReactNode }) => {
    templateSpy(props);
    return (
      <div data-testid="logged-in-template">
        <h1>{props.title}</h1>
        {props.children}
      </div>
    );
  },
}));

// next/image renders a plain <img> with props forwarded, which is all the
// Application card's logo icon needs (same approach as app-shell's test).
vi.mock("next/image", async () => ({
  default: (await import("@/test/mocks")).ImageMock,
}));

// The Service/Engine cards fetch mf_ai_service's /version via `getServiceInfo`.
// Stub it so the test doesn't make a network call (its own behavior is covered
// in `lib/mf-ai-service.test.ts`). The resolved values stream from an async
// Server Component inside a Suspense boundary, which RTL can't resolve in jsdom
// (see the note at the bottom) — so the <About> tests assert the static card
// content (names, links, labels) plus the fallback the boundary shows.
const { getServiceInfo } = vi.hoisted(() => ({ getServiceInfo: vi.fn() }));
vi.mock("@/lib/mf-ai-service", () => ({ getServiceInfo }));

import About, { ServiceCards } from "./page";

/** The four cards, each a labelled landmark region keyed by its title. */
function card(name: "Application" | "App" | "Service" | "Engine") {
  return screen.getByRole("region", { name });
}

/** The value `<dd>` paired with a given `<dt>` label inside a card. */
function value(card: HTMLElement, label: string): HTMLElement {
  const dt = within(card).getByText(label);
  const dd = dt.nextElementSibling;
  if (!(dd instanceof HTMLElement)) {
    throw new Error(`no value element found for label "${label}"`);
  }
  return dd;
}

beforeEach(() => {
  getServiceInfo.mockReset();
  getServiceInfo.mockResolvedValue({
    name: "mf_ai_service",
    description: "svc",
    version: "9.9.9",
    engine_version: "8.8.8",
    author: { name: "Svc Author", email: "svc@example.com" },
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("About page", () => {
  it("renders inside the shared LoggedInTemplate shell", () => {
    render(<About />);

    expect(screen.getByTestId("logged-in-template")).toBeInTheDocument();
    expect(templateSpy).toHaveBeenCalledOnce();
  });

  it('passes the "About" title to the template', () => {
    render(<About />);

    expect(templateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: "About" }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "About" }),
    ).toBeInTheDocument();
  });

  it("renders four labelled cards: Application, App, Service, Engine", () => {
    render(<About />);

    for (const name of ["Application", "App", "Service", "Engine"] as const) {
      // Each card is a <section aria-labelledby> → a region with its title as
      // the accessible name, with the title as a level-2 heading.
      expect(card(name)).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { level: 2, name }),
      ).toBeInTheDocument();
    }
  });

  it("gives each card a decorative icon beside its title", () => {
    render(<About />);

    // Application uses the brand logo (an <img> with empty alt); the three
    // component cards use the same decorative inline svg. All are hidden from AT.
    const appIcon = within(card("Application"))
      .getByRole("heading", { level: 2 })
      .querySelector("img, svg");
    expect(appIcon).not.toBeNull();
    expect(appIcon).toHaveAttribute("aria-hidden", "true");

    for (const name of ["App", "Service", "Engine"] as const) {
      const icon = within(card(name))
        .getByRole("heading", { level: 2 })
        .querySelector("svg");
      expect(icon, `icon for ${name}`).not.toBeNull();
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
  });

  describe("Application card", () => {
    it("shows only the name and website", () => {
      render(<About />);

      const app = card("Application");
      expect(value(app, "Name")).toHaveTextContent("MassFlow AI");
      expect(
        within(app).getByRole("link", { name: "massflowai.com" }),
      ).toHaveAttribute("href", "https://massflowai.com");

      // The package details moved to the "App" card — Application is just
      // identity now, so these rows are gone.
      expect(within(app).queryByText("Version")).toBeNull();
      expect(within(app).queryByText("Developed by")).toBeNull();
      expect(within(app).queryByText("Repository")).toBeNull();
    });
  });

  describe("App card", () => {
    it("shows the package details from package.json, plus the repository", () => {
      render(<About />);

      const app = card("App");
      expect(value(app, "Name")).toHaveTextContent("MassFlow AI App");
      // Version + description come from package.json (via app-info); assert
      // against the imported constants so the test tracks them.
      expect(value(app, "Version")).toHaveTextContent(`v${APP_VERSION}`);
      expect(value(app, "Description")).toHaveTextContent(APP_DESCRIPTION);
      expect(
        within(app).getByRole("link", { name: "tarcis-io/mf_ai_app" }),
      ).toHaveAttribute("href", "https://github.com/tarcis-io/mf_ai_app");
    });

    it("shows the developer as 'name - email' with the email linked (from package.json author)", () => {
      render(<About />);

      const app = card("App");
      expect(value(app, "Developed by")).toHaveTextContent(
        `${DEVELOPER.name} - ${DEVELOPER.email}`,
      );
      expect(
        within(app).getByRole("link", { name: DEVELOPER.email }),
      ).toHaveAttribute("href", `mailto:${DEVELOPER.email}`);
    });
  });

  describe("Service card", () => {
    it("shows the mf_ai_service name, a clickable repository, and the field labels", () => {
      render(<About />);

      const service = card("Service");
      expect(value(service, "Name")).toHaveTextContent("mf_ai_service");
      expect(
        within(service).getByRole("link", { name: "tarcis-io/mf_ai_service" }),
      ).toHaveAttribute("href", "https://github.com/tarcis-io/mf_ai_service");
      // Version/description values stream in behind Suspense; the labels are
      // present in the fallback, and Developed by is a known gap.
      expect(within(service).getByText("Version")).toBeInTheDocument();
      expect(within(service).getByText("Description")).toBeInTheDocument();
      // Version/developer/description all stream from /version; their labels are
      // present in the fallback, and the values resolve in the ServiceCards tests.
      expect(within(service).getByText("Developed by")).toBeInTheDocument();
    });
  });

  describe("Engine card", () => {
    it("shows the mf_ai_engine name, a clickable repository, and the field labels", () => {
      render(<About />);

      const engine = card("Engine");
      expect(value(engine, "Name")).toHaveTextContent("mf_ai_engine");
      expect(
        within(engine).getByRole("link", { name: "tarcis-io/mf_ai_engine" }),
      ).toHaveAttribute("href", "https://github.com/tarcis-io/mf_ai_engine");
      expect(within(engine).getByText("Version")).toBeInTheDocument();
      expect(within(engine).getByText("Developed by")).toBeInTheDocument();
    });
  });
});

// The /version values resolve from an async Server Component
// (`await getServiceInfo()`) inside a Suspense boundary, which RTL can't flush
// through <About> in jsdom. So render ServiceCards directly (awaited) to assert
// the resolved values and the "unknown" fallback when the fetch fails or a field
// is absent.
describe("ServiceCards", () => {
  it("renders the service/engine values from getServiceInfo", async () => {
    getServiceInfo.mockResolvedValue({
      name: "mf_ai_service",
      description: "svc",
      version: "9.9.9",
      engine_version: "8.8.8",
      author: { name: "Svc Author", email: "svc@example.com" },
    });

    render(await ServiceCards());

    expect(value(card("Service"), "Version")).toHaveTextContent("v9.9.9");
    expect(value(card("Service"), "Description")).toHaveTextContent("svc");
    expect(value(card("Engine"), "Version")).toHaveTextContent("v8.8.8");
    // /version carries no engine description, so that row is a known gap.
    expect(value(card("Engine"), "Description")).toHaveTextContent("unknown");
    // Developer (name + email) comes from /version's author, with the email
    // linked; both cards share the service's author.
    expect(value(card("Service"), "Developed by")).toHaveTextContent(
      "Svc Author - svc@example.com",
    );
    expect(
      within(card("Service")).getByRole("link", { name: "svc@example.com" }),
    ).toHaveAttribute("href", "mailto:svc@example.com");
    expect(value(card("Engine"), "Developed by")).toHaveTextContent(
      "Svc Author - svc@example.com",
    );
  });

  it("shows 'unknown' for the /version values when getServiceInfo fails", async () => {
    // A backend hiccup must degrade only the /version-sourced values, not throw.
    getServiceInfo.mockRejectedValue(new Error("mf_ai_service down"));
    // The component logs the failure server-side; silence it in the test.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(await ServiceCards());

    expect(value(card("Service"), "Version")).toHaveTextContent("unknown");
    expect(value(card("Service"), "Description")).toHaveTextContent("unknown");
    expect(value(card("Service"), "Developed by")).toHaveTextContent("unknown");
    expect(value(card("Engine"), "Version")).toHaveTextContent("unknown");
    // The cards themselves still render (names + repos), so only the /version
    // values degrade — the page doesn't fail.
    expect(value(card("Service"), "Name")).toHaveTextContent("mf_ai_service");
    expect(errorSpy).toHaveBeenCalled();
  });

  it("re-throws Next's hanging-promise rejection instead of showing 'unknown'", async () => {
    // Under PPR, Next rejects a still-in-flight fetch() with an internal
    // control-flow error when the prerender completes (digest
    // `HANGING_PROMISE_REJECTION`). That must propagate so the framework can
    // finish prerendering — not be swallowed into the "unknown" fallback
    // (which also leaves the rejection unhandled, logged as an error in prod).
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const hangingPromise = Object.assign(
      new Error("During prerendering, fetch() rejects when the prerender is complete."),
      { digest: "HANGING_PROMISE_REJECTION" },
    );
    getServiceInfo.mockRejectedValue(hangingPromise);

    await expect(ServiceCards()).rejects.toBe(hangingPromise);
    // Control flow, not a real failure: it must NOT be logged as one.
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
