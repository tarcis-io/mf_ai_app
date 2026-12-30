"use client";

import { type ReactNode } from "react";

import { SECONDARY_SURFACE } from "@/components/ui/button-styles";
import Spinner from "@/components/ui/spinner";

/**
 * Presentational building blocks (footer, buttons, error banner) shared by the
 * three batch dialogs so they stay identical. Markup and styling only — no form
 * state, no data fetching. Paired with the shared `Dialog` shell, which provides
 * the modal element, header, and backdrop/Escape behaviour.
 *
 * Shared busy treatment: every button takes a `busy` prop; while it's set they
 * show a leading {@link Spinner} and set `aria-busy` (the same in-flight look as
 * the "Download all" button). The caller still swaps the label (e.g. "Saving…",
 * "Deleting…") and typically keeps the button `disabled` for the duration.
 */

/** The actions row pinned to a dialog's bottom: top border, right-aligned buttons. */
export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end gap-3 border-t border-foreground/[.08] px-6 py-4">
      {children}
    </div>
  );
}

/**
 * The secondary/"Cancel" action: a bordered, low-emphasis button. Always
 * `type="button"` (never submits), and disabled while a request is in flight so
 * the dialog can't be dismissed out from under it. (Shared `busy` treatment:
 * see the module docstring.)
 */
export function SecondaryButton({
  onClick,
  disabled = false,
  busy = false,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
      className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${SECONDARY_SURFACE}`}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

/**
 * The primary (affirmative) action in the brand colour. Defaults to
 * `type="submit"` (the new/edit dialogs use it as the form submit); pass
 * `type="button"` to trigger an action imperatively. (Shared `busy` treatment:
 * see the module docstring.)
 */
export function PrimaryButton({
  type = "submit",
  onClick,
  disabled = false,
  busy = false,
  children,
}: {
  type?: "submit" | "button";
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
      className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-background outline-none transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

/**
 * The destructive action (e.g. confirm delete) in the danger colour. Triggered
 * imperatively, so `type="button"` with an `onClick`. (Shared `busy` treatment:
 * see the module docstring.)
 */
export function DangerButton({
  onClick,
  disabled = false,
  busy = false,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
      className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-danger-strong px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-danger-text focus-visible:ring-2 focus-visible:ring-danger-strong disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

/**
 * The inline error banner at the top of a dialog body on a failed action.
 * Carries `role="alert"` so it's announced on appearance. The optional `id` lets
 * a form/field associate it via `aria-describedby` (new/edit dialogs do; delete
 * has no field to tie it to).
 */
export function ErrorBanner({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <p
      id={id}
      role="alert"
      className="rounded-lg border border-danger/30 bg-danger/[.08] px-3 py-2 text-sm text-danger-text"
    >
      {children}
    </p>
  );
}
