import PageLoading, { CardSkeleton } from "@/components/shell/page-loading";

/**
 * Instant loading UI for `/about` (shown on navigation while the page
 * server-renders; the service/engine values come from a `GET /version` fetch).
 * Mirrors the page's four stacked cards: the short Application identity card,
 * then the taller App, Service, and Engine component cards.
 */
export default function AboutLoading() {
  return (
    <PageLoading title="About">
      <CardSkeleton className="h-32" />
      <CardSkeleton className="h-60" />
      <CardSkeleton className="h-60" />
      <CardSkeleton className="h-60" />
    </PageLoading>
  );
}
