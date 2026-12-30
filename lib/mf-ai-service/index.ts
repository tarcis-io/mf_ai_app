/**
 * Server-side client for `mf_ai_service`, the FastAPI batch backend (see its
 * README for the full API contract). Server-only — it reads `MF_AI_SERVICE_URL`
 * and sends per-user/auth headers, so importing it into a Client Component would
 * leak both to the browser.
 *
 * This is the module's public face: a barrel over the split parts, so callers
 * keep importing from `@/lib/mf-ai-service`. The per-call conventions are
 * documented with the part that owns them, not restated here: the shared request
 * scaffold (uncached, timeout-capped) in `client`; the Cloud Run OIDC token in
 * `auth-token`; the per-endpoint `X-User-Id` scoping, status→typed-error mapping,
 * and body-shape guards in the endpoint groups `batches` / `files` / `version`;
 * with `types` and `errors` as leaves.
 *
 * Two independent identities ride every batch call: `X-User-Id` identifies the
 * end user to mf_ai_service (the caller's Google `sub`; see `@/auth`, which pins
 * it to a stable id so batches survive re-login), while a Google-signed OIDC
 * token authenticates *this* service to Cloud Run — minted in production only;
 * local dev talks to an unauthenticated service (see `auth-token`).
 */

export * from "./types";
export * from "./errors";
export * from "./batches";
export * from "./files";
export * from "./version";
