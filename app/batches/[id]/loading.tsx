import PageLoading, { CardSkeleton } from "@/components/shell/page-loading";

/**
 * Instant loading UI for the batch detail page (`/batches/[id]`). This route is
 * the reason this matters most: it's request-time (`instant = false`) and
 * fetches the batch, its files and — for a processed batch — the results
 * workbook before it can render, so without this a navigation would hang on the
 * previous page. The title is a skeleton (the batch name isn't known yet), and a
 * couple of card skeletons stand in for the detail + results/files cards.
 *
 * Safe despite the shell's `usePathname` (the reason the page sets
 * `instant = false`): the route renders at request time, so this fallback does
 * too — no dynamic-route prerender of the nav.
 */
export default function BatchDetailLoading() {
  return (
    <PageLoading>
      <CardSkeleton className="h-64" />
      <CardSkeleton className="h-96" />
    </PageLoading>
  );
}
