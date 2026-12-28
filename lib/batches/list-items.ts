import { formatBatchDate } from "@/lib/format/batch-date";
import { type Batch, type BatchStatus } from "@/lib/mf-ai-service";

/**
 * One row's data for the `/batches` list: a projection of `Batch` carrying only
 * what a row renders, plus `createdLabel` — the date formatted on the server so
 * it's deterministic and can't cause a hydration mismatch. Raw ISO `created` is
 * kept for the `<time dateTime>` value and for ordering.
 *
 * Lives here (not in the client list component) so the server can build it in
 * two places — the first page in `BatchesListCard` and each further page in the
 * `loadMoreBatchesAction` Server Action — both running `formatBatchDate` server-
 * side. The client list only renders and filters these; it never formats dates.
 */
export interface BatchListItem {
  id: string;
  name: string;
  status: BatchStatus;
  /** Raw ISO timestamp from mf_ai_service, e.g. `2026-01-15T09:30:00Z`. */
  created: string;
  /** Server-formatted display date, e.g. `15 Jan 2026`. */
  createdLabel: string;
}

/**
 * Sort a page of batches newest-first by `created`, then project each to a
 * {@link BatchListItem} (adding the server-formatted date label). mf_ai_service
 * already returns `GET /batches` newest-first, but sorting here keeps the order
 * correct even if a page arrives differently and makes the ordering explicit
 * where the rows are built. Compares parsed timestamps (not lexicographically)
 * so a validly-but-differently-formatted timestamp still sorts right. Sorts a
 * copy, not the input.
 */
export function toBatchListItems(batches: Batch[]): BatchListItem[] {
  return [...batches]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .map((batch) => ({
      id: batch.id,
      name: batch.name,
      status: batch.status,
      created: batch.created,
      createdLabel: formatBatchDate(batch.created),
    }));
}
