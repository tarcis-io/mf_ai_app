import { type ReactNode } from "react";

import LoggedInTemplate from "@/components/shell/logged-in-template";

/**
 * A pulsing placeholder for a content card while a page loads. Matches the card
 * skeletons the Home/Batches pages already stream behind `<Suspense>`, so a
 * route's `loading.tsx` and the real content that replaces it line up. Height is
 * per-page (cards differ), defaulting to a typical single-card footprint.
 */
export function CardSkeleton({ className = "h-60" }: { className?: string }) {
  return (
    <div
      className={`w-full animate-pulse rounded-xl border border-foreground/[.08] bg-foreground/[.03] ${className}`}
      aria-hidden="true"
    />
  );
}

/** A pulsing bar standing in for the header title when the page's title isn't known yet (e.g. a batch name still loading). */
function TitleSkeleton() {
  return (
    <span
      className="inline-block h-5 w-40 animate-pulse rounded-full bg-foreground/[.06] align-middle"
      aria-hidden="true"
    />
  );
}

interface PageLoadingProps {
  /**
   * The header title. A known static string for pages whose title doesn't depend
   * on data ("Batches", "About"); omit to show a {@link TitleSkeleton} for pages
   * whose title is data-derived and not yet loaded (the batch detail name).
   */
  title?: ReactNode;
  /** Mirror the destination page's `showUserLabel` so the header matches (Home hides it). */
  showUserLabel?: boolean;
  /** The skeleton body — one or more {@link CardSkeleton}s shaped like the page's cards. */
  children: ReactNode;
}

/**
 * Shared loading UI for a logged-in route's `loading.tsx`: the real header shell
 * (so the chrome stays put instead of flashing) with the title or a skeleton,
 * around skeleton card(s). Next renders this instantly when navigating to the
 * route while the page server-renders — giving every page transition the same
 * "card is loading" effect the Home page gets from its in-page `<Suspense>`
 * fallbacks. Most valuable on the batch detail page, which is request-time
 * (`instant = false`) and fetches a lot before it can render.
 */
export default function PageLoading({
  title,
  showUserLabel = true,
  children,
}: PageLoadingProps) {
  return (
    <LoggedInTemplate title={title ?? <TitleSkeleton />} showUserLabel={showUserLabel}>
      <div className="flex flex-col gap-6">{children}</div>
    </LoggedInTemplate>
  );
}
