import PageLoading, { CardSkeleton } from "@/components/shell/page-loading";

/**
 * Instant loading UI for `/about` (shown on navigation while the page
 * server-renders; the service/engine versions come from a `GET /version`
 * fetch). Mirrors the page's three stacked cards: Application, Service, Engine.
 */
export default function AboutLoading() {
  return (
    <PageLoading title="About">
      <CardSkeleton className="h-56" />
      <CardSkeleton className="h-40" />
      <CardSkeleton className="h-40" />
    </PageLoading>
  );
}
