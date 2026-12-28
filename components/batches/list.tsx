"use client";

import Link from "next/link";
import { useCallback, useId, useMemo, useState } from "react";

import { loadMoreBatchesAction } from "@/app/batches/actions";
import { StatusBadge } from "@/components/batches/status-badge";
import DeleteBatchDialog from "@/components/batches/delete-dialog";
import EditBatchDialog, {
  type EditableBatch,
} from "@/components/batches/edit-dialog";
import StatusFilterSelect, {
  STATUS_FILTER_ALL,
  type StatusFilterValue,
} from "@/components/batches/status-filter";
import { type BatchListItem } from "@/lib/batches/list-items";

// Re-exported so existing importers (e.g. `BatchesListCard`, tests) can keep
// importing the row type from the list component. The type itself lives in
// `@/lib/batches/list-items` alongside the server-side projection that builds it.
export type { BatchListItem };

interface BatchesListProps {
  /**
   * The FIRST page of the user's batches, sorted newest-first by the server. The
   * list renders these immediately and appends further pages (via "Load more")
   * below them; filtering never reorders.
   */
  batches: BatchListItem[];
  /**
   * Opaque cursor for the next page, or `null` when this is the last (or only)
   * page — then no "Load more" button shows. Optional (defaults to `null`) so a
   * caller rendering a single, complete list can omit it.
   */
  nextCursor?: string | null;
}

/**
 * Interactive list of the user's batches with two filters: a live
 * case-insensitive name filter and a status select (`All statuses` + the five
 * states). Both are local state — nothing hits the URL; filtering is
 * client-side over whatever pages have been loaded so far.
 *
 * A Client Component owning the filter state and the loaded pages. The data
 * fetch stays on the server (the first page in `BatchesListCard`, each further
 * page in the `loadMoreBatchesAction` Server Action) so the `mf_ai_service` base
 * URL and `X-User-Id` header never reach the browser. "Load more" appends the
 * next page of 100; the name/status filters apply to whatever has been loaded.
 * Empty states are contextual: no batches at all vs. none matching the filters.
 */
export default function BatchesList({
  batches,
  nextCursor = null,
}: BatchesListProps) {
  const [nameQuery, setNameQuery] = useState("");
  const [status, setStatus] = useState<StatusFilterValue>(STATUS_FILTER_ALL);

  // The accumulated rows (first page + every page pulled via "Load more") and
  // the cursor for the next page (`null` once there are no more).
  const [items, setItems] = useState<BatchListItem[]>(batches);
  const [cursor, setCursor] = useState<string | null>(nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  // A failed "Load more" shows inline without discarding the rows already shown.
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  // Re-sync when the server hands down a NEW first page — e.g. after a
  // create/rename/delete revalidates `/batches`, or on navigation back here.
  // `batches` keeps a stable identity across this component's own re-renders
  // (filter typing, paging), so this only fires on a genuinely new server page;
  // when it does, reset the accumulated rows + cursor to that fresh page (the
  // React "adjust state on prop change during render" pattern). Filters are left
  // untouched, so the user's name/status selection survives a mutation.
  const [renderedFirstPage, setRenderedFirstPage] = useState(batches);
  if (renderedFirstPage !== batches) {
    setRenderedFirstPage(batches);
    setItems(batches);
    setCursor(nextCursor);
    setLoadMoreError(null);
  }

  // Generated ids so the component can appear more than once per page without
  // colliding label/control associations.
  const nameFilterId = useId();
  const statusFilterId = useId();

  const handleLoadMore = useCallback(async () => {
    // Guard against a double-fire (e.g. a second click before the first
    // resolves) and against calling with no cursor.
    if (cursor === null || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const result = await loadMoreBatchesAction(cursor);
      if (result.ok) {
        // De-dupe by id: if a batch was created between pages, the newest-first
        // window can shift and repeat one — appending blind would duplicate a
        // React key. Keep the already-shown row and drop the repeat.
        setItems((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...result.items.filter((item) => !seen.has(item.id))];
        });
        setCursor(result.nextCursor);
      } else {
        setLoadMoreError(result.error);
      }
    } catch {
      // A thrown action (network/transport) — degrade to the same inline message.
      setLoadMoreError("Couldn't load more batches. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);

  const filtered = useMemo(() => {
    const needle = nameQuery.trim().toLowerCase();
    return items.filter((batch) => {
      const matchesName =
        needle === "" || batch.name.toLowerCase().includes(needle);
      const matchesStatus =
        status === STATUS_FILTER_ALL || batch.status === status;
      return matchesName && matchesStatus;
    });
  }, [items, nameQuery, status]);

  // "No batches yet" reads differently from "nothing matches your filters", so
  // the empty state branches on whether any batches exist at all.
  const hasNoBatches = items.length === 0;

  // Whether a further page exists to pull. The button sits below the list (and
  // its empty states) so it's reachable even while a filter hides every loaded
  // row — the next page may contain matches.
  const hasMore = cursor !== null;

  // Which batch each row-action dialog targets (id + name is all edit/delete need).
  const [editing, setEditing] = useState<EditableBatch | null>(null);
  const [deleting, setDeleting] = useState<EditableBatch | null>(null);

  const closeEdit = useCallback(() => setEditing(null), []);
  const closeDelete = useCallback(() => setDeleting(null), []);

  return (
    <div className="flex flex-col gap-4">
      {/* Filters: stacked on mobile, side by side (name taking the slack) on wider cards. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <label
            htmlFor={nameFilterId}
            className="text-xs font-medium text-foreground/60"
          >
            Filter by name
          </label>
          <input
            id={nameFilterId}
            type="search"
            value={nameQuery}
            onChange={(event) => setNameQuery(event.target.value)}
            placeholder="Search batches…"
            className="h-10 w-full rounded-lg border border-foreground/15 bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-foreground/40 hover:border-foreground/25 focus-visible:border-foreground/25 focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>

        <div className="flex flex-col gap-1 sm:w-48">
          {/* A plain label (not `htmlFor`): the picker is a listbox button, wired
              via `aria-labelledby` to this id, not a labelable form control. */}
          <span
            id={statusFilterId}
            className="text-xs font-medium text-foreground/60"
          >
            Filter by status
          </span>
          <StatusFilterSelect
            value={status}
            onChange={setStatus}
            labelId={statusFilterId}
          />
        </div>
      </div>

      {/* Results. */}
      {hasNoBatches ? (
        <EmptyState>You don&apos;t have any batches yet.</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState>No batches match your filters.</EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-foreground/[.08]">
          {filtered.map((batch) => (
            <li
              key={batch.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              {/* The name/date column links to the batch's detail page. It's a
                  sibling of (not a wrapper around) the edit/delete buttons, so
                  those stay independently clickable and keyboard-reachable — no
                  nested interactives, no click-capture gymnastics. */}
              <Link
                href={`/batches/${batch.id}`}
                aria-label={`View ${batch.name}`}
                className="group flex min-w-0 flex-col gap-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {/* Hover: brand-orange + underline, like the About page's links. */}
                <span className="truncate text-sm font-medium text-foreground underline-offset-4 transition-colors group-hover:text-primary group-hover:underline motion-reduce:transition-none">
                  {batch.name}
                </span>
                <time
                  dateTime={batch.created}
                  className="text-xs text-foreground/50"
                >
                  {batch.createdLabel}
                </time>
              </Link>
              {/* Status, then the per-row edit/delete actions. */}
              <div className="flex shrink-0 items-center gap-1.5">
                <StatusBadge status={batch.status} />
                <div className="flex items-center gap-0.5">
                  <IconButton
                    label={`Edit ${batch.name}`}
                    onClick={() =>
                      setEditing({ id: batch.id, name: batch.name })
                    }
                  >
                    <PencilIcon />
                  </IconButton>
                  <IconButton
                    label={`Delete ${batch.name}`}
                    destructive
                    onClick={() =>
                      setDeleting({ id: batch.id, name: batch.name })
                    }
                  >
                    <TrashIcon />
                  </IconButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* "Load more" — shown only while another page exists. Sits below the
          results (and empty states) so it stays reachable even when a filter
          hides every currently-loaded row. A failed load shows an inline
          message and the rows already on screen stay put. */}
      {hasMore && (
        <div className="flex flex-col items-center gap-2">
          {loadMoreError !== null && (
            <p role="alert" className="text-sm text-danger-strong">
              {loadMoreError}
            </p>
          )}
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-foreground/15 bg-background px-4 text-sm font-medium text-foreground outline-none transition-colors hover:border-foreground/25 hover:bg-foreground/[.03] focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}

      {/* Row-action dialogs, controlled by the state above. `onDone` just clears
          the target — the list refreshes via the actions' revalidatePath. */}
      <EditBatchDialog
        batch={editing}
        open={editing !== null}
        onClose={closeEdit}
        onDone={closeEdit}
      />
      <DeleteBatchDialog
        batch={deleting}
        open={deleting !== null}
        onClose={closeDelete}
        onDone={closeDelete}
      />
    </div>
  );
}

/** A compact, square icon button for the per-row actions. */
function IconButton({
  label,
  onClick,
  destructive = false,
  children,
}: {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground/50 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none ${
        destructive
          ? "hover:bg-danger/[.1] hover:text-danger-strong"
          : "hover:bg-foreground/[.06] hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

/** Pencil glyph for edit — decorative (the button carries the label). */
function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

/** Trash glyph for delete — decorative (the button carries the label). */
function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

/** Centered muted message for the two empty states (no batches / no matches). */
function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-8 text-center text-sm text-foreground/50">{children}</p>
  );
}
