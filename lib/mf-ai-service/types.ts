/**
 * The mf_ai_service batch domain: the types and constants its responses and the
 * app's callers share. A leaf module (no imports) — the request layer
 * (`client`), the endpoint groups (`batches`, `files`, `version`), and the app
 * all build on it. The runtime shape-guards live with the endpoint that uses
 * them (`batches`, `files`), so this stays types + constants.
 */

/**
 * Batch lifecycle states, from mf_ai_service's `BatchStatus` enum, in lifecycle
 * order: upload (`creating` → `created`), processing (`processing` →
 * `processed`), then the terminal `error`. UI iterates this, so display order
 * follows the lifecycle.
 */
export const BATCH_STATUSES = [
  "creating",
  "created",
  "processing",
  "processed",
  "error",
] as const;

export type BatchStatus = (typeof BATCH_STATUSES)[number];

/**
 * A batch as one element of `GET /batches`' `batches` array (mf_ai_service's
 * `BatchResponse`). Only the fields this app uses are typed; `error_message` is
 * set only when `status` is `"error"`.
 */
export interface Batch {
  id: string;
  user_id: string;
  name: string;
  created: string;
  status: BatchStatus;
  error_message: string | null;
}

/**
 * Default number of batches `GET /batches` returns when `?limit=` is omitted —
 * mirrors mf_ai_service's own default and is the page size the `/batches` list
 * loads at a time (and "load 100 more" each time the user asks). Kept here so the
 * client, the loaders, and the "load more" action all agree on one number.
 */
export const DEFAULT_BATCH_PAGE_SIZE = 100;

/**
 * Largest `?limit=` mf_ai_service accepts for `GET /batches`; {@link listBatches}
 * clamps the requested page size to this.
 */
export const MAX_BATCH_PAGE_SIZE = 500;

/**
 * One page of `GET /batches`: the batches (newest first) plus the opaque cursor
 * to fetch the next page with (`?cursor=`), or `null` on the last page. The
 * camelCase `nextCursor` is this app's shape; the wire field is `next_cursor`
 * (see {@link listBatches}).
 */
export interface BatchPage {
  batches: Batch[];
  nextCursor: string | null;
}

/**
 * The per-user batch summary from `GET /batches/summary`: the total batch count,
 * a per-status count covering every `BatchStatus` (`0` when none), and
 * `storageBytes` — the live total size of all files stored across the user's
 * batches. The camelCase shape is the app's; the wire fields are `by_status` and
 * `storage_bytes` (see `getBatchSummary`).
 */
export interface BatchSummary {
  total: number;
  counts: Record<BatchStatus, number>;
  storageBytes: number;
}

/**
 * Maximum length (characters) the UI and Server Actions accept for a batch name.
 * This is a frontend defense-in-depth guard that fails fast with a friendly
 * message instead of a 4xx round-trip — mf_ai_service remains the authority on what
 * it stores, so keep this at or below any limit it enforces. Shared so the
 * dialog inputs (`maxLength`) and the actions' validation agree on one number.
 */
export const MAX_BATCH_NAME_LENGTH = 100;

/**
 * Maximum combined size (bytes) of a new batch's five files. A frontend
 * defense-in-depth guard that fails fast with a friendly message before any
 * upload starts — the bytes go browser→Cloud Storage via signed URLs, so this
 * isn't a server limit, just a sanity ceiling the dialog checks pre-submit.
 * mf_ai_service stays the authority on what it ultimately accepts.
 *
 * Binary (IEC): 1 GiB = 1024³ bytes, matching {@link MAX_BATCH_UPLOAD_LABEL} and
 * how `@/lib/format/bytes` renders sizes elsewhere.
 */
export const MAX_BATCH_UPLOAD_BYTES = 1024 * 1024 * 1024; // 1 GiB

/** Human-readable {@link MAX_BATCH_UPLOAD_BYTES} for user-facing messages. */
export const MAX_BATCH_UPLOAD_LABEL = "1 GiB";

/**
 * A stored file of a batch, as returned by `GET /batches/{id}/files` (mf_ai_service's
 * file-listing response). Only the fields the app shows are typed.
 */
export interface BatchFile {
  filename: string;
  size: number;
  content_type: string;
  updated: string;
}

/**
 * The stored filename of a processed batch's results workbook — the `.xlsx`
 * whose FIRST sheet is the annotations table the detail page renders (mf_ai_service
 * produces it once processing completes). A named constant so the fetch and
 * the parser call site can't drift from the stored name.
 */
export const RESULTS_FILENAME = "massflowai.xlsx";

/**
 * The five files a new batch requires, in upload/display order — the single
 * source of truth for the upload contract: the new-batch dialog renders one
 * input per entry, and the create flow PUTs each file to the signed URL that
 * `createBatch` returns under the matching `filename`.
 *   - `key`      — internal id (form state, {@link BatchFiles}, tests); not sent.
 *   - `filename` — the canonical name mf_ai_service keys the file by, both in the
 *                  `upload_urls` map it returns and as the stored object. The
 *                  upload uses THIS, never the user's arbitrary original filename.
 *   - `group`    — source (`mzmine` / `gnps` / `custom`), for grouping the inputs
 *                  in the UI: MZmine and GNPS exports, plus the files you supply.
 *   - `accept`   — expected extension (picker hint + client validation).
 */
export const BATCH_FILE_FIELDS = [
  {
    key: "mzmine_full_feature_table",
    filename: "mzmine_full_feature_table.csv",
    group: "mzmine",
    accept: ".csv",
  },
  {
    key: "gnps_feature_table_reformated",
    filename: "gnps_feature_table_reformated.csv",
    group: "gnps",
    accept: ".csv",
  },
  {
    key: "gnps_merged_results",
    filename: "gnps_merged_results.tsv",
    group: "gnps",
    accept: ".tsv",
  },
  {
    key: "metadata",
    filename: "metadata.csv",
    group: "custom",
    accept: ".csv",
  },
  {
    key: "annotations",
    filename: "annotations.csv",
    group: "custom",
    accept: ".csv",
  },
] as const;

/** The `key` of one required batch file (e.g. `"mzmine_full_feature_table"`). */
export type BatchFileKey = (typeof BATCH_FILE_FIELDS)[number]["key"];

/** The canonical `filename` of one required batch file (e.g. `"metadata.csv"`). */
export type BatchFilename = (typeof BATCH_FILE_FIELDS)[number]["filename"];

/** The chosen file for each required slot, keyed by {@link BatchFileKey}. */
export type BatchFiles = Record<BatchFileKey, File>;

/**
 * The `201` body of `POST /batches`: the new batch (status `creating`) plus one
 * short-lived signed Cloud Storage upload URL per required file, keyed by the
 * canonical {@link BatchFilename}. The browser PUTs each file straight to its URL
 * (the bytes never pass through mf_ai_app or mf_ai_service), then calls
 * {@link completeBatch}. URLs expire quickly (~15 min), so upload promptly.
 */
export interface BatchCreation {
  batch: Batch;
  uploadUrls: Record<BatchFilename, string>;
}

/**
 * Optional abundance configuration for {@link createBatch} — the `POST /batches`
 * body beyond the required `name`. Every field is optional; omit one to let
 * mf_ai_service apply its default (so passing `{}` reproduces the old name-only
 * call).
 */
export interface AbundanceConfig {
  /** How replicates combine. mf_ai_service default: `"mean"`. */
  statistic?: string;
  /** Which per-sample metric to use. mf_ai_service default: `"area"`. */
  measure?: string;
  /**
   * `metadata.csv` column(s) to group abundances by — one `abundances - <field>`
   * tab per field. Omit to let the engine choose (`ATTRIBUTE_Sample_Type` if
   * present, else every candidate column).
   */
  fields?: string[];
}

/**
 * Service identity from `GET /version`: mf_ai_service's own name/description/
 * version/author plus the `mf_ai_engine` version it runs. Shown on the About
 * page; only the fields the app uses are typed. `author` (name + email) is the
 * developer contact the About page shows on the Service and Engine cards.
 */
export interface ServiceInfo {
  name: string;
  description: string;
  version: string;
  engine_version: string;
  author: { name: string; email: string };
}
