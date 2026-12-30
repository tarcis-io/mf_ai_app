import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { DialogBusyContext } from "./dialog";
import { useDialogAction } from "./use-dialog-action";

// Focused tests for the hook's non-obvious behaviours (the single-flight guard
// and the dialog-busy signalling), which the batch dialogs otherwise only
// exercise transitively.

/** A wrapper providing a spyable `setBusy` through DialogBusyContext. */
function busyWrapper(setBusy: (busy: boolean) => void) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <DialogBusyContext.Provider value={setBusy}>
        {children}
      </DialogBusyContext.Provider>
    );
  };
}

/** A promise whose resolution the test controls, to hold an action "in flight". */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("useDialogAction", () => {
  it("is single-flight: a second activation in the same tick is dropped", async () => {
    const { promise, resolve } = deferred();
    const action = vi.fn(() => promise);
    const { result } = renderHook(() => useDialogAction());

    // Two synchronous activations before any re-render: only the first runs.
    await act(async () => {
      result.current.run(action);
      result.current.run(action);
    });
    expect(action).toHaveBeenCalledTimes(1);

    // Once it settles the guard releases, so a fresh activation runs again —
    // proving the `inFlight` ref is cleared in the `finally`, not stuck.
    await act(async () => {
      resolve();
    });
    await act(async () => {
      result.current.run(action);
    });
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("signals the dialog busy while in flight and clears pending when done", async () => {
    const setBusy = vi.fn();
    const { promise, resolve } = deferred();
    const { result } = renderHook(() => useDialogAction(), {
      wrapper: busyWrapper(setBusy),
    });

    await act(async () => {
      result.current.run(() => promise);
    });
    expect(result.current.pending).toBe(true);
    expect(setBusy).toHaveBeenCalledWith(true);

    await act(async () => {
      resolve();
    });
    expect(result.current.pending).toBe(false);
  });

  it("releases the dialog busy state on unmount (so a dialog can't stay pinned)", () => {
    const setBusy = vi.fn();
    const { unmount } = renderHook(() => useDialogAction(), {
      wrapper: busyWrapper(setBusy),
    });

    setBusy.mockClear(); // ignore the mount-time setBusy(false)
    unmount();
    expect(setBusy).toHaveBeenCalledWith(false);
  });

  it("works outside a Dialog (no DialogBusyContext): the guard still holds", async () => {
    const { promise, resolve } = deferred();
    const action = vi.fn(() => promise);
    // No wrapper → context is null → setBusy no-ops, but run/pending still work.
    const { result } = renderHook(() => useDialogAction());

    await act(async () => {
      result.current.run(action);
      result.current.run(action);
    });
    expect(action).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve();
    });
  });
});
