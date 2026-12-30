"use client";

import { useRef, useState } from "react";

import { SECONDARY_SURFACE } from "@/components/ui/button-styles";
import DownloadIcon from "@/components/ui/icons/download";
import Spinner from "@/components/ui/spinner";

/**
 * "Download all" button for the batch Files card.
 *
 * A plain `<a download>` link gives no completion signal, so while a slow
 * archive builds the user gets no feedback and every extra click starts another
 * download (the bug this fixes). This fetches the archive itself, so it can
 * disable and show a spinner for the duration of the request, then hand the
 * result to the browser as a download.
 *
 * Because the request is owned here, two things a native link can't do come for
 * free and are wired up: a failed archive surfaces an inline error (instead of
 * failing silently — the per-file links are native `download`s, so this is the
 * one path that can report trouble), and an in-flight build can be cancelled via
 * an `AbortController` (the upstream zip is deliberately un-timed-out, so a stuck
 * build would otherwise pin the button in its loading state forever).
 *
 * Trade-off: the archive is buffered in memory so we know when the request
 * finishes — the price of real feedback (a native link streams to disk but
 * reports nothing back). Fine for result archives; revisit if batches can carry
 * very large inputs.
 */
export default function DownloadAllButton({ href }: { href: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref as well as the `disabled` attribute: a second activation in the same
  // tick — before React re-renders the now-disabled button — still can't start a
  // second request.
  const inFlight = useRef(false);
  // The in-flight request's controller, so Cancel can abort it. Null between
  // requests.
  const abortRef = useRef<AbortController | null>(null);

  const handleDownload = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch(href, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`archive download failed: ${response.status}`);
      }
      const blob = await response.blob();
      const filename =
        filenameFromContentDisposition(
          response.headers.get("content-disposition"),
        ) ?? "batch-files.zip";
      saveBlob(blob, filename);
    } catch (err) {
      // A user-initiated Cancel aborts the fetch, which rejects here — that's
      // not a failure, so reset quietly (the `finally` still clears the loading
      // state). Any other rejection is a real failure: log it and show the user
      // an inline message (re-enabling the button is the recovery path).
      if (controller.signal.aborted) return;
      console.error("DownloadAllButton: failed to download archive", err);
      setError("Couldn't download the files. Please try again.");
    } finally {
      abortRef.current = null;
      inFlight.current = false;
      setLoading(false);
    }
  };

  // Abort the in-flight build; the fetch rejects, the catch sees `aborted` and
  // resets without an error. No-op if nothing is in flight.
  const handleCancel = () => abortRef.current?.abort();

  return (
    <div className="flex flex-col items-end gap-2">
      {error ? (
        <p role="alert" className="text-sm text-danger-strong">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        {loading ? (
          <button
            type="button"
            onClick={handleCancel}
            className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium motion-reduce:transition-none ${SECONDARY_SURFACE}`}
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleDownload}
          disabled={loading}
          aria-busy={loading}
          className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none ${SECONDARY_SURFACE}`}
        >
          {loading ? <Spinner /> : <DownloadIcon />}
          {loading ? "Downloading…" : "Download all"}
        </button>
      </div>
    </div>
  );
}

/** Parse the download filename from a `Content-Disposition` header, if present. */
function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  // RFC 5987 `filename*=UTF-8''…` wins over a plain `filename=` when both exist.
  const encoded = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // Malformed encoding — fall back to the plain form below.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1]?.trim() ?? null;
}

/** Hand a blob to the browser as a download via a temporary object URL + anchor. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke after the click has been handled so the download isn't cut short.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
