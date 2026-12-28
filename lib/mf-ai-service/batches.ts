/**
 * The batch endpoints of mf_ai_service (`/batches…`): the list (`listBatches`),
 * the per-user `getBatchSummary` (counts + storage), and single-batch CRUD. Each
 * call sends `X-User-Id` (the caller's Google `sub`), scoping the batch to its
 * owner; mf_ai_service returns `422` without it. The response shape-guards used only
 * here are kept private to this module.
 */

import { mfFetch, ACCEPT_JSON } from "./client";
import {
  BatchIncompleteError,
  BatchNotFoundError,
  DuplicateBatchNameError,
} from "./errors";
import {
  BATCH_FILE_FIELDS,
  BATCH_STATUSES,
  DEFAULT_BATCH_PAGE_SIZE,
  MAX_BATCH_PAGE_SIZE,
  type AbundanceConfig,
  type Batch,
  type BatchCreation,
  type BatchFilename,
  type BatchPage,
  type BatchStatus,
  type BatchSummary,
} from "./types";

/**
 * Narrow a parsed JSON value to a {@link Batch} by shape — an object with the
 * `id` and `status` the app reads — enough to tell a real `BatchResponse` from a
 * misconfigured proxy's HTML. `status` isn't constrained to a known
 * `BatchStatus` (the service owns that enum), so this guards shape, not
 * vocabulary.
 */
function isBatch(value: unknown): value is Batch {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Record<string, unknown>).id === "string" &&
    typeof (value as Record<string, unknown>).status === "string"
  );
}

/**
 * Parse a single-batch response body, throwing a clear error if it isn't a batch
 * object. Shared by {@link createBatch}/{@link renameBatch} so an unexpected 2xx
 * body (e.g. proxy HTML) fails diagnosably rather than as a bare `SyntaxError`
 * or a silent cast.
 */
async function parseBatchResponse(
  response: Response,
  context: string,
): Promise<Batch> {
  const body: unknown = await response.json();
  if (!isBatch(body)) {
    throw new Error(`${context} returned an unexpected body (not a batch object)`);
  }
  return body;
}

/**
 * Clamp a caller-supplied page size to what `GET /batches` accepts: a positive
 * integer no larger than {@link MAX_BATCH_PAGE_SIZE}. An omitted, non-finite, or
 * out-of-range value falls back to {@link DEFAULT_BATCH_PAGE_SIZE} rather than
 * reaching the wire as an invalid `?limit=` the service would reject.
 */
function clampPageSize(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_BATCH_PAGE_SIZE;
  const floored = Math.floor(limit);
  if (!Number.isFinite(floored) || floored < 1) return DEFAULT_BATCH_PAGE_SIZE;
  return Math.min(floored, MAX_BATCH_PAGE_SIZE);
}

/**
 * Narrow + convert a parsed `GET /batches` body — the `{ batches, next_cursor }`
 * envelope — to a {@link BatchPage}. Throws (not filters) on a wrong shape so a
 * 2xx that isn't a real page (proxy HTML, an error envelope, a partial payload)
 * fails diagnosably instead of flowing through to the UI as if it were batches.
 * The messages keep the historic "non-array"/"non-batch element" wording so the
 * cause is obvious in logs even though the array is now nested under `batches`.
 */
function parseBatchPage(body: unknown): BatchPage {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new Error(
      `mf_ai_service GET /batches returned a non-object body (got ${
        Array.isArray(body) ? "array" : typeof body
      })`,
    );
  }
  const record = body as Record<string, unknown>;

  const batches = record.batches;
  if (!Array.isArray(batches)) {
    throw new Error(
      `mf_ai_service GET /batches returned a non-array "batches" field (got ${typeof batches})`,
    );
  }
  // Throw (not filter) on a wrong element so it's a failure, not a silent undercount.
  if (!batches.every(isBatch)) {
    throw new Error(
      'mf_ai_service GET /batches returned a "batches" array with a non-batch element',
    );
  }

  // Treat a missing `next_cursor` as "last page" (null); reject any other
  // non-string so a malformed token can't be sent back as the next `?cursor=`.
  const rawCursor = record.next_cursor;
  if (rawCursor !== undefined && rawCursor !== null && typeof rawCursor !== "string") {
    throw new Error(
      `mf_ai_service GET /batches returned a "next_cursor" that is neither a string nor null (got ${typeof rawCursor})`,
    );
  }

  return { batches, nextCursor: typeof rawCursor === "string" ? rawCursor : null };
}

/**
 * Fetch ONE page of the batches owned by `userId`, newest first, via
 * `GET {MF_AI_SERVICE_URL}/batches?limit=&cursor=` (cursor-paginated).
 *
 *   - `limit`  — how many to return; clamped to [1, {@link MAX_BATCH_PAGE_SIZE}],
 *                defaulting to {@link DEFAULT_BATCH_PAGE_SIZE} (100). Always sent,
 *                so the page size is explicit regardless of the service default.
 *   - `cursor` — the previous page's {@link BatchPage.nextCursor}; omitted for
 *                the first page (and omitted when `null`/empty).
 *
 * Returns the page's batches plus `nextCursor` (`null` on the last page).
 * Cursor-based rather than offset-based, so deep paging stays cheap. Throws on a
 * non-2xx and on a body that isn't the `{ batches, next_cursor }` envelope (see
 * {@link parseBatchPage}). For per-user counts + storage (without listing), see
 * {@link getBatchSummary}.
 */
export async function listBatches(
  userId: string,
  options: { limit?: number; cursor?: string | null } = {},
): Promise<BatchPage> {
  const query = new URLSearchParams({ limit: String(clampPageSize(options.limit)) });
  // Opaque token — only sent when we actually have one (first page omits it).
  if (options.cursor) {
    query.set("cursor", options.cursor);
  }

  const response = await mfFetch(`/batches?${query.toString()}`, {
    userId,
    headers: ACCEPT_JSON,
  });

  if (!response.ok) {
    throw new Error(
      `mf_ai_service GET /batches failed: ${response.status} ${response.statusText}`,
    );
  }

  return parseBatchPage(await response.json());
}

/**
 * Narrow a parsed `GET /batches/summary` body to the shape the app reads: a
 * numeric `total`, a `by_status` object, and a numeric `storage_bytes`. Guards
 * shape so a misconfigured proxy's HTML or a partial payload fails diagnosably
 * instead of rendering as `NaN`/empty counts.
 */
function isBatchSummaryBody(
  value: unknown,
): value is { total: number; by_status: Record<string, unknown>; storage_bytes: number } {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.total === "number" &&
    typeof record.storage_bytes === "number" &&
    typeof record.by_status === "object" &&
    record.by_status !== null
  );
}

/**
 * Fetch the caller's batch summary via `GET {MF_AI_SERVICE_URL}/batches/summary`:
 * the total batch count, a per-status count, and `storage_bytes` (the live total
 * size of every file stored across the user's batches). mf_ai_service computes
 * these, so the home card needs one small request instead of listing (and paging
 * through) every batch just to count them.
 *
 * Maps the wire shape to the app's: `by_status` → `counts`, rebuilt over
 * {@link BATCH_STATUSES} so every status is present (`0` when absent) and any
 * unknown status the service might add is ignored (keeping the rendered rows
 * stable); `storage_bytes` → `storageBytes`. `total` is taken as the service
 * reports it (the authority). Throws on a non-2xx or an unexpected body.
 */
export async function getBatchSummary(userId: string): Promise<BatchSummary> {
  const response = await mfFetch("/batches/summary", {
    userId,
    headers: ACCEPT_JSON,
  });

  if (!response.ok) {
    throw new Error(
      `mf_ai_service GET /batches/summary failed: ${response.status} ${response.statusText}`,
    );
  }

  const body: unknown = await response.json();
  if (!isBatchSummaryBody(body)) {
    throw new Error(
      "mf_ai_service GET /batches/summary returned an unexpected body (not a summary object)",
    );
  }

  const byStatus = body.by_status;
  const counts = Object.fromEntries(
    BATCH_STATUSES.map((status) => {
      const count = byStatus[status];
      return [status, typeof count === "number" ? count : 0];
    }),
  ) as Record<BatchStatus, number>;

  return { total: body.total, counts, storageBytes: body.storage_bytes };
}

/**
 * Fetch one batch owned by `userId` via `GET {MF_AI_SERVICE_URL}/batches/{id}`.
 * Throws {@link BatchNotFoundError} on `404` — the batch is absent or owned by
 * someone else (mf_ai_service scopes by `(user_id, id)`, so another user's batch
 * reads as absent).
 */
export async function getBatch(userId: string, id: string): Promise<Batch> {
  const response = await mfFetch(`/batches/${encodeURIComponent(id)}`, {
    userId,
    headers: ACCEPT_JSON,
  });

  if (response.status === 404) {
    throw new BatchNotFoundError(id);
  }
  if (!response.ok) {
    throw new Error(
      `mf_ai_service GET /batches/${id} failed: ${response.status} ${response.statusText}`,
    );
  }

  return parseBatchResponse(response, `mf_ai_service GET /batches/${id}`);
}

/**
 * Narrow a parsed `POST /batches` body to {@link BatchCreation}: a `batch`
 * object (by {@link isBatch}) plus an `upload_urls` map carrying a string URL for
 * every one of the five required filenames. Guards shape so a misconfigured
 * proxy's HTML or a partial payload fails diagnosably instead of leaving the
 * upload step with missing URLs.
 */
function isBatchCreation(
  value: unknown,
): value is { batch: Batch; upload_urls: Record<BatchFilename, string> } {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (!isBatch(record.batch)) return false;
  const urls = record.upload_urls;
  if (typeof urls !== "object" || urls === null) return false;
  const urlMap = urls as Record<string, unknown>;
  return BATCH_FILE_FIELDS.every(
    ({ filename }) => typeof urlMap[filename] === "string",
  );
}

/**
 * Step 1 of the three-step create flow: `POST /batches` with a JSON body of the
 * required `name` plus any {@link AbundanceConfig} the caller sets (`statistic`,
 * `measure`, `fields`). Unset options are omitted from the body so mf_ai_service
 * applies its own defaults (`mean` / `area` / engine-chosen grouping) — a
 * `undefined` is dropped by `JSON.stringify`, so it never reaches the wire as a
 * `null` that would override the default. Returns the new batch (status
 * `creating`) and a signed upload URL per required file (see
 * {@link BatchCreation}); the caller uploads the bytes browser→Cloud Storage,
 * then calls {@link completeBatch}. Throws {@link DuplicateBatchNameError} on
 * `409` (name taken). (See the module's shared call conventions.)
 */
export async function createBatch(
  userId: string,
  name: string,
  config: AbundanceConfig = {},
): Promise<BatchCreation> {
  const response = await mfFetch("/batches", {
    userId,
    method: "POST",
    // name is required; statistic/measure/fields ride along only when set.
    body: JSON.stringify({
      name,
      statistic: config.statistic,
      measure: config.measure,
      fields: config.fields,
    }),
    headers: { ...ACCEPT_JSON, "Content-Type": "application/json" },
  });

  if (response.status === 409) {
    throw new DuplicateBatchNameError(name);
  }

  if (!response.ok) {
    throw new Error(
      `mf_ai_service POST /batches failed: ${response.status} ${response.statusText}`,
    );
  }

  const body: unknown = await response.json();
  if (!isBatchCreation(body)) {
    throw new Error(
      "mf_ai_service POST /batches returned an unexpected body (not a batch + upload URLs)",
    );
  }
  return { batch: body.batch, uploadUrls: body.upload_urls };
}

/**
 * Step 3 of the create flow: `POST /batches/{id}/complete`, called once every
 * file has been uploaded to its signed URL. Moves the batch from `creating` to
 * `created`. Throws {@link BatchNotFoundError} on `404` (batch absent or another
 * user's) and {@link BatchIncompleteError} on `409` — mf_ai_service returns `409`
 * both when a required file is still missing and when the batch isn't in
 * `creating` (e.g. already completed); the caller shows the message either way.
 */
export async function completeBatch(userId: string, id: string): Promise<Batch> {
  const response = await mfFetch(
    `/batches/${encodeURIComponent(id)}/complete`,
    { userId, method: "POST", headers: ACCEPT_JSON },
  );

  if (response.status === 404) {
    throw new BatchNotFoundError(id);
  }
  if (response.status === 409) {
    throw new BatchIncompleteError(id);
  }
  if (!response.ok) {
    throw new Error(
      `mf_ai_service POST /batches/${id}/complete failed: ${response.status} ${response.statusText}`,
    );
  }

  return parseBatchResponse(response, `mf_ai_service POST /batches/${id}/complete`);
}

/**
 * Rename a batch via `PATCH /batches/{id}` with a JSON `{ name }` body (name is
 * the only mutable field). Returns the updated `Batch`. Throws
 * {@link DuplicateBatchNameError} on `409` and {@link BatchNotFoundError} on
 * `404`.
 */
export async function renameBatch(
  userId: string,
  id: string,
  name: string,
): Promise<Batch> {
  const response = await mfFetch(`/batches/${encodeURIComponent(id)}`, {
    userId,
    method: "PATCH",
    body: JSON.stringify({ name }),
    headers: { ...ACCEPT_JSON, "Content-Type": "application/json" },
  });

  if (response.status === 409) {
    throw new DuplicateBatchNameError(name);
  }
  if (response.status === 404) {
    throw new BatchNotFoundError(id);
  }
  if (!response.ok) {
    throw new Error(
      `mf_ai_service PATCH /batches/${id} failed: ${response.status} ${response.statusText}`,
    );
  }

  return parseBatchResponse(response, `mf_ai_service PATCH /batches/${id}`);
}

/**
 * Delete a batch via `DELETE /batches/{id}`. Resolves on success (a `200`/`204`
 * that may carry no body, so nothing is returned). Throws
 * {@link BatchNotFoundError} on `404`.
 */
export async function deleteBatch(userId: string, id: string): Promise<void> {
  const response = await mfFetch(`/batches/${encodeURIComponent(id)}`, {
    userId,
    method: "DELETE",
    headers: ACCEPT_JSON,
  });

  if (response.status === 404) {
    throw new BatchNotFoundError(id);
  }
  if (!response.ok) {
    throw new Error(
      `mf_ai_service DELETE /batches/${id} failed: ${response.status} ${response.statusText}`,
    );
  }
}
