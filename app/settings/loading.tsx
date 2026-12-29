import PageLoading, { CardSkeleton } from "@/components/shell/page-loading";

/**
 * Instant loading UI for `/settings` (shown on navigation). Mirrors the page:
 * title "Settings", one card standing in for the Theme card.
 */
export default function SettingsLoading() {
  return (
    <PageLoading title="Settings">
      <CardSkeleton className="h-48" />
    </PageLoading>
  );
}
