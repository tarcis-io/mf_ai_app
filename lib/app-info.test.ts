import { describe, expect, it } from "vitest";

import {
  author as pkgAuthor,
  description as pkgDescription,
  version as pkgVersion,
} from "@/package.json";
import {
  APP_DESCRIPTION,
  APP_NAME,
  APP_URL,
  APP_VERSION,
  DEVELOPER,
  REPOSITORY_URLS,
} from "./app-info";

/**
 * `app-info` is the single source of truth for the app's own identity, consumed
 * by the layout metadata, the login page, and the About page. There's no
 * branching here, so these assertions pin the two contracts that matter:
 *   1. `version`/`description`/`author` are sourced from `package.json` (so a
 *      version bump or author edit propagates everywhere) rather than hardcoded, and
 *   2. the repo map carries exactly the three MassFlow AI components the About
 *      page renders a link for.
 */
describe("app-info", () => {
  it("exposes the product display name (not the package id)", () => {
    // The package id is `mf_ai_app`; the product name is what users see.
    expect(APP_NAME).toBe("MassFlow AI");
  });

  it("sources version and description from package.json (not a hardcoded copy)", () => {
    // Asserting equality with the manifest is what guarantees a `package.json`
    // version bump updates the About card / metadata without a second edit here.
    expect(APP_VERSION).toBe(pkgVersion);
    expect(APP_DESCRIPTION).toBe(pkgDescription);
  });

  it("exposes the public URL and the developer (from package.json author)", () => {
    expect(APP_URL).toBe("https://massflowai.com");
    // The developer comes from package.json's `author`, so editing it there
    // updates the About card / login footer without a second edit here.
    expect(DEVELOPER).toEqual(pkgAuthor);
    expect(DEVELOPER.name).toBe("Tarcisio Oliveira");
    expect(DEVELOPER.email).toBe("t@rcis.io");
  });

  it("maps exactly the three MassFlow AI component repositories to GitHub URLs", () => {
    // The About page pulls each repo link by key, so the set must be exactly
    // these three (no more, no fewer) and each must be a GitHub URL.
    expect(Object.keys(REPOSITORY_URLS).sort()).toEqual([
      "mf_ai_app",
      "mf_ai_engine",
      "mf_ai_service",
    ]);
    for (const url of Object.values(REPOSITORY_URLS)) {
      expect(url).toMatch(/^https:\/\/github\.com\/tarcis-io\//);
    }
  });
});
