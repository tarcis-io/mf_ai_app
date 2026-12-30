import type React from "react";

// Shared component mocks for Next.js primitives that don't work (or add noise)
// under jsdom. Reference them from a `vi.mock` factory with the async-import
// form so hoisting is respected, e.g.:
//
//   vi.mock("next/link", async () => ({
//     default: (await import("@/test/mocks")).LinkMock,
//   }));
//   vi.mock("next/image", async () => ({
//     default: (await import("@/test/mocks")).ImageMock,
//   }));

/**
 * Stand-in for `next/link`: a plain `<a>` that forwards `href` and any other
 * anchor props (including `onClick`), so tests can query it by role/text and
 * click it without the real Link's router coupling.
 */
export function LinkMock({
  children,
  href,
  ...rest
}: {
  children: React.ReactNode;
  href: string;
} & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}

/**
 * Stand-in for `next/image`: a plain `<img>`. The real component needs the Next
 * image pipeline, which isn't present under jsdom. `alt` defaults to `""` so a
 * decorative image stays out of the accessibility tree, matching Next's own
 * handling.
 */
export function ImageMock({
  alt = "",
  ...rest
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} {...rest} />;
}

/**
 * Stand-in for `@/components/shell/logged-in-template`: the real one is an async
 * Server Component that reads the session (via AppShell → `@/auth`, whose import
 * runs env validation). Tests of a page/`loading.tsx` that only care about the
 * title + body can mock it with this minimal shell, which surfaces `title`,
 * `showUserLabel`, and `children` as queryable test ids. LoggedInTemplate has
 * its own tests. Wire it with the async-import form so hoisting is respected:
 *
 *   vi.mock("@/components/shell/logged-in-template", async () => ({
 *     default: (await import("@/test/mocks")).LoggedInTemplateMock,
 *   }));
 */
export function LoggedInTemplateMock({
  title,
  showUserLabel = true,
  children,
}: {
  title: React.ReactNode;
  showUserLabel?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div data-testid="shell" data-user-label={String(showUserLabel)}>
      <div data-testid="title">{title}</div>
      <div data-testid="body">{children}</div>
    </div>
  );
}
