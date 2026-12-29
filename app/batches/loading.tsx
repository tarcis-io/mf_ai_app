import PageLoading, { CardSkeleton } from "@/components/shell/page-loading";

/**
 * Instant loading UI for `/batches` (shown on navigation while the list
 * server-renders). Mirrors the page: title "Batches", one tall card standing in
 * for the batches list card.
 */
export default function BatchesLoading() {
  return (
    <PageLoading title="Batches">
      <CardSkeleton className="h-80" />
    </PageLoading>
  );
}
