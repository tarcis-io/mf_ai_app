import { unstable_rethrow } from "next/navigation";

import { auth } from "@/auth";
import {
  getBatchSummary,
  listBatches,
  type BatchPage,
  type BatchSummary,
} from "@/lib/mf-ai-service";

/**
 * Result of {@link loadUserBatchSummary}: the per-user {@link BatchSummary}
 * (total + per-status counts + storage), or an `error` flag when it couldn't
 * load. A discriminated union so callers branch once (`"error" in result`)
 * instead of repeating the session check and try/catch.
 */
export type LoadUserBatchSummaryResult =
  | { summary: BatchSummary }
  | { error: true };

/**
 * Result of {@link loadUserBatchesPage}: one page ({@link BatchPage}: the batches
 * plus `nextCursor`), or an `error` flag. Same discriminated-union convention as
 * {@link LoadUserBatchSummaryResult} so callers branch once on `"error" in result`.
 */
export type LoadUserBatchesPageResult = BatchPage | { error: true };

/**
 * Load the per-user batch summary for the home `BatchesCard` via a single
 * `GET /batches/summary` (total + per-status counts + storage, computed by
 * mf_ai_service — no listing or paging). Reads the session, fetches (so the base
 * URL and `X-User-Id` header stay off the browser), and turns any failure into
 * an error result rather than throwing to `app/error.tsx` — so a backend hiccup
 * degrades just the card. The failure is logged server-side (with `label` naming
 * the caller) so an outage is diagnosable.
 *
 * Note for callers: do this (throwing) call outside the JSX you return, then
 * branch — building JSX inside a try/catch is flagged by
 * `react-hooks/error-boundaries` (it can't catch a child's render-time errors),
 * and this call is the only thing needing a catch.
 *
 * @param label short caller name, used only in the error log (e.g. `"BatchesCard"`).
 */
export async function loadUserBatchSummary(
  label: string,
): Promise<LoadUserBatchSummaryResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return { error: true };
  }

  try {
    return { summary: await getBatchSummary(userId) };
  } catch (error) {
    // Let Next's own control-flow errors through FIRST. Under Cache Components /
    // PPR the framework aborts a still-in-flight `fetch()` once the prerender
    // completes by rejecting it with an internal signal (digest
    // `HANGING_PROMISE_REJECTION`); because we moved the fetch into this
    // try/catch, that signal lands here. Swallowing it into `{ error: true }`
    // both mislabels the card as failed and leaves the rejection unhandled
    // (logged as an error in prod). `unstable_rethrow` re-throws that class of
    // error (also redirect/notFound/etc.) and is a no-op for a genuine fetch
    // failure, which still degrades to the error result below.
    unstable_rethrow(error);
    console.error(`${label}: failed to load batch summary`, error);
    return { error: true };
  }
}

/**
 * Load ONE page of the user's batches for the paginated `/batches` list — the
 * first page from `BatchesListCard` and each subsequent page from the
 * `loadMoreBatchesAction` Server Action, so both share the session read and
 * error handling. Fetches via `listBatches` (base URL and `X-User-Id` stay off
 * the browser) and returns the page ({@link BatchPage}) or an error result, with
 * the same failure handling as {@link loadUserBatchSummary} (Next control-flow
 * signals re-thrown; genuine failures logged with `label` and degraded to `{ error }`).
 *
 * @param options `cursor` (omit/`null` for the first page) and `limit` (defaults
 *   to mf_ai_service's page size); forwarded straight to `listBatches`.
 */
export async function loadUserBatchesPage(
  label: string,
  options: { cursor?: string | null; limit?: number } = {},
): Promise<LoadUserBatchesPageResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return { error: true };
  }

  try {
    return await listBatches(userId, options);
  } catch (error) {
    // See loadUserBatchSummary: re-throw Next's control-flow signals, log + degrade genuine failures.
    unstable_rethrow(error);
    console.error(`${label}: failed to load batches`, error);
    return { error: true };
  }
}
