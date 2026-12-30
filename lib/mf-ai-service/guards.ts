/**
 * Small internal helpers shared by the endpoint groups (`batches`, `files`,
 * `version`): the record shape-guard every JSON body check builds on, and the
 * `assertOk` status guard every call ends with. A leaf module (no imports) so
 * every part of the client can depend on it without a cycle, and NOT re-exported
 * from the barrel — these are internal plumbing, not public API.
 */

/**
 * Narrow an unknown value to a plain object keyed by string — the first step of
 * every response shape-guard, telling a real JSON object from `null`, a
 * primitive, or an array (a misconfigured proxy's HTML parses to none of them).
 * Arrays are excluded: a `[...]` is never one of the object envelopes the
 * guards go on to read fields from.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Throw a uniform, diagnosable error on a non-2xx response. `context` is the
 * call being made (e.g. `"mf_ai_service GET /batches"`); the thrown message
 * appends `" failed: <status> <statusText>"`. Call it AFTER any status→typed-error
 * mapping (404 → {@link BatchNotFoundError}, 409 → …), so those specific cases
 * win and this stays the generic catch-all. A no-op on a 2xx.
 */
export function assertOk(response: Response, context: string): void {
  if (!response.ok) {
    throw new Error(
      `${context} failed: ${response.status} ${response.statusText}`,
    );
  }
}
