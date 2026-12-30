/**
 * The mf_ai_service identity endpoint (`GET /version`), shown on the About page.
 * Not per-user — it sends no `X-User-Id`.
 */

import { mfFetch, ACCEPT_JSON } from "./client";
import { assertOk, isRecord } from "./guards";
import { type ServiceInfo } from "./types";

/**
 * Fetch mf_ai_service's identity/versions via `GET /version`. Not per-user (no
 * `X-User-Id`). Throws if the body lacks the `version`/`engine_version` strings.
 */
export async function getServiceInfo(): Promise<ServiceInfo> {
  // No `userId` → no `X-User-Id` header: /version is service identity, not
  // per-user.
  const response = await mfFetch("/version", { headers: ACCEPT_JSON });

  assertOk(response, "mf_ai_service GET /version");

  // Guard the shape so a 2xx that isn't the expected object (proxy HTML, or an
  // older service) doesn't surface wrong strings on the About card.
  const body: unknown = await response.json();
  if (
    !isRecord(body) ||
    typeof body.version !== "string" ||
    typeof body.engine_version !== "string"
  ) {
    throw new Error(
      "mf_ai_service GET /version returned an unexpected body (missing version/engine_version)",
    );
  }

  // `isRecord` narrowed `body` to `Record<string, unknown>`; the guard above
  // confirmed the two fields the About card reads are strings. Cast via
  // `unknown` (the index signature doesn't directly overlap `ServiceInfo`);
  // `name`/`description` are trusted from the 2xx body, as before.
  return body as unknown as ServiceInfo;
}
