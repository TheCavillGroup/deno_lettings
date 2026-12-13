/**
 * Authenticated session client for Inspect Real Estate (`app.inspectrealestate.com.au`).
 *
 * Logs in through Reapit Connect (password + TOTP MFA), caches the cookie jar for ~40 days via
 * `@tangerie/utils/cache`, and re-logs in automatically when the session expires. IRE is mostly
 * ASP.NET WebForms, so on top of raw requests there are helpers for parsed pages, postbacks,
 * `.ashx` JSON handlers and `Page.aspx/Method` PageMethods.
 *
 * ```ts
 * import { fromOnePassword, LettingsSession } from "@tangerie/lettings";
 *
 * const session = LettingsSession.get("default", fromOnePassword("Automation", "Reapit"));
 *
 * const page = await session.page("/People/Tenants.aspx", { product: 1 });
 * console.log(page.doc.querySelector(".NGVGridCount")?.textContent);
 * ```
 *
 * ## Env
 *
 * | Key | Used by |
 * |---|---|
 * | `LETTINGS_AGENT_NAME` | Agency account name on the IRE login form (e.g. `MyAgencyRE`) |
 * | `OP_TOKEN`, `OP_NAME`, `OP_VERSION` | `fromOnePassword` → `@tangerie/1password` `configure()` |
 * | `LETTINGS_OP_OTP_FIELD` | 1Password OTP field label, default `one-time-password` |
 * | `LETTINGS_USERNAME`, `LETTINGS_PASSWORD`, `LETTINGS_TOTP_SECRET` | `fromEnv` |
 * | `LETTINGS_MAX_REQUESTS` | Concurrent request limit, default `5` |
 * | `TANGERIE_CACHE_DIR` | Where the cookie jar is cached (`.cache/` default) |
 *
 * The cached jar is effectively a 40 day login and the pages contain tenant PII — keep the cache
 * dir out of git and off shared machines.
 *
 * Grid postbacks (sort, filter, page size) are saved server-side against the logged in user, so
 * they change what that user sees in the browser.
 *
 * @module
 */
export { LettingsSession } from "./session.ts";
export { fromOnePassword, fromEnv } from "./credentials.ts";
export { totp } from "./totp.ts";
export { collectForm, hiddenInputs, jsVar, parseHtml } from "./webforms.ts";
export * from "./types.ts";
export type { AuthState, Json, JsonArray } from "./internal_types.ts";
