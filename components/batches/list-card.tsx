import Card from "@/components/ui/card";
import BatchesCardError from "@/components/batches/summary-card-error";
import BatchesIcon from "@/components/ui/icons/batches";
import BatchesList from "@/components/batches/list";
import NewBatchDialog from "@/components/batches/new-dialog";
import { toBatchListItems } from "@/lib/batches/list-items";
import { DEFAULT_BATCH_PAGE_SIZE } from "@/lib/mf-ai-service";
import { loadUserBatchesPage } from "@/lib/batches/user-batches";

/**
 * Card for the Batches page: the user's batches as a filterable (name + status)
 * list, newest first, loaded a page at a time (see `BatchesList`'s "Load more").
 *
 * A Server Component mirroring `BatchesCard`: it reads the session and fetches
 * the FIRST page via `loadUserBatchesPage` (so the base URL and `X-User-Id`
 * header stay off the browser), formats here, and hands the page plus its
 * `nextCursor` to the `BatchesList` Client Component, which fetches further
 * pages on demand. On failure it renders its own error state (not throwing to
 * `app/error.tsx`), so a backend hiccup degrades just this card. Fetches
 * per-user, uncached data, so the page wraps it in `<Suspense>` for PPR.
 */
export default async function BatchesListCard() {
  return (
    <Card
      id="batches-list-title"
      title="Batches"
      icon={<BatchesIcon className="h-4 w-4" />}
      // "+ New" lives in the header, not the body, so it's available even when
      // the list itself fails to load.
      actions={<NewBatchDialog />}
    >
      {await BatchesListContent()}
    </Card>
  );
}

/** Fetch the first page + format it; session read, fetch, and error handling live in `loadUserBatchesPage`. */
async function BatchesListContent() {
  const result = await loadUserBatchesPage("BatchesListCard", {
    limit: DEFAULT_BATCH_PAGE_SIZE,
  });
  if ("error" in result) {
    return <BatchesCardError />;
  }

  return (
    <BatchesList
      batches={toBatchListItems(result.batches)}
      nextCursor={result.nextCursor}
    />
  );
}
