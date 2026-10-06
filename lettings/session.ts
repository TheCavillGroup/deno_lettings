import makeFetchCookie from "fetch-cookie";
import { authenticate } from "./auth.ts";
import { Cache, type CacheScope } from "@tangerie/utils/cache";
import { SemaphoreQueue, SingularAsync } from "@tangerie/utils/queue";
import { BASE_URL, COMMON_HEADERS, CONNECT_HOST, LANDING_PATH, LOGIN_PATH, MAX_REDIRECTS } from "./constants.ts";
import { collectForm, parseHtml } from "./webforms.ts";
import { config } from "./config.ts";
import type { AuthState, Json } from "./internal_types.ts";
import type { CredentialsProvider, LettingsContext, Page, PostBackOptions, RequestParameters } from "./types.ts";

const isLoggedOut = (url : URL) => url.host === CONNECT_HOST || url.pathname.toLowerCase().startsWith(LOGIN_PATH.toLowerCase());

/**
 * Session against Inspect Real Estate. One instance per key, created and fetched through
 * {@linkcode LettingsSession.get}. Every request runs through a semaphore queue
 * (`LETTINGS_MAX_REQUESTS`, default 5) and is retried once after a fresh login if IRE redirects
 * to its login page or returns 401.
 *
 * @example
 * ```ts
 * const session = LettingsSession.get("default", fromOnePassword("Automation", "Reapit"));
 * const { agentId } = await session.context();
 * ```
 */
export class LettingsSession {
    private static sessions : Record<string, LettingsSession> = {};

    private key : string;
    private provider : CredentialsProvider;
    private cache : CacheScope;

    private queue : SemaphoreQueue;
    private loginSingular : SingularAsync<AuthState>;

    private auth : AuthState | undefined = undefined;
    private jar : InstanceType<typeof makeFetchCookie.toughCookie.CookieJar> | undefined = undefined;
    private fetchCookie : typeof fetch | undefined = undefined;
    private _context : LettingsContext | undefined = undefined;

    private constructor(key : string, provider : CredentialsProvider) {
        this.key = key;
        this.provider = provider;
        this.cache = Cache.scope("lettings").scope(key);
        this.queue = new SemaphoreQueue(config.MAX_REQUESTS);
        this.loginSingular = new SingularAsync();
    }

    /**
     * Get the session for `key`, creating it on first use. `provider` is only required the first
     * time and is only called when a real login is needed (cookie cache empty or expired).
     *
     * The key also scopes the cookie cache, so use one key per IRE login.
     *
     * @example
     * ```ts
     * LettingsSession.get("default", fromOnePassword("Automation", "Reapit"));
     * // later, anywhere
     * const session = LettingsSession.get("default");
     * ```
     */
    public static get(key : string, provider? : CredentialsProvider) : LettingsSession {
        if(key in LettingsSession.sessions) {
            return LettingsSession.sessions[key];
        }

        if(!provider) throw new Error("Credentials required");

        LettingsSession.sessions[key] = new LettingsSession(key, provider);
        return LettingsSession.sessions[key]!;
    }

    async #login() {
        console.log("[Login]", this.key);
        const auth = await authenticate(await this.provider());
        await this.cache.set("auth", auth, auth.expires - Date.now());
        return auth;
    }

    #useAuth(auth : AuthState) {
        if(this.auth === auth && this.jar) return;
        this.auth = auth;
        this.jar = makeFetchCookie.toughCookie.CookieJar.deserializeSync(auth.jar);
        this.fetchCookie = makeFetchCookie(fetch, this.jar) as typeof fetch;
    }

    // ASLBSA etc rotate on every response
    async #save() {
        if(!this.auth || !this.jar) return;
        this.auth = { ...this.auth, jar: JSON.stringify(this.jar.serializeSync()) };
        await this.cache.set("auth", this.auth, this.auth.expires - Date.now());
    }

    /**
     * Ensure the session is logged in. Uses the cached cookie jar unless `force` is set.
     * Concurrent calls share one login. Requests call this for you; call it directly to log in
     * up front or to force a fresh login.
     */
    public async login(force : boolean) : Promise<AuthState> {
        if(!force) {
            const auth = this.auth ?? await this.cache.get<AuthState>("auth");
            if(auth !== undefined) {
                this.#useAuth(auth);
                return auth;
            }
        }
        this.#useAuth(await this.loginSingular.run(() => this.#login()));
        return this.auth!;
    }

    /**
     * Build an IRE URL from a site-absolute path (must start with `/`). Arrays are appended as
     * repeated keys, objects as `key[sub]=`.
     *
     * @example
     * ```ts
     * session.url("/People/Tenants.aspx", { product: 1 });
     * // https://app.inspectrealestate.com.au/People/Tenants.aspx?product=1
     * ```
     */
    public url(path : string | URL, params : URLSearchParams | RequestParameters = new URLSearchParams()) : URL {
        if(typeof path === "string" && !path.startsWith("/")) {
            throw new Error("URL path must start with /");
        }
        const url = typeof path === "string" ? new URL(BASE_URL + path) : path;
        if(params instanceof URLSearchParams) {
            for(const [k, v] of params) {
                url.searchParams.append(k, v);
            }
        } else {
            for(const [key, value] of Object.entries(params)) {
                if(Array.isArray(value)) {
                    for(const item of value) {
                        if(item === undefined) continue;
                        url.searchParams.append(key, String(item))
                    }
                } else if(typeof value === "object") {
                    for(const [subKey, subValue] of Object.entries(value)) {
                        if(subValue === undefined) continue;
                        url.searchParams.append(`${key}[${subKey}]`, String(subValue))
                    }
                } else {
                    if(value === undefined) continue;
                    url.searchParams.append(key, String(value))
                }
            }
        }
        return url;
    }

    // undefined = logged out
    async #fetch(path : string | URL, _init? : RequestInit) : Promise<Response | undefined> {
        let url = this.url(path);
        let init : RequestInit = {
            ...(_init ?? {}),
            headers: {
                ...COMMON_HEADERS,
                ...(_init?.headers ?? {})
            },
            redirect: "manual"
        }

        for(let i = 0; i < MAX_REDIRECTS + 1; i++) {
            const res = await this.fetchCookie!(url, init);
            const location = res.headers.get("location");

            if(res.status === 401) {
                await res.body?.cancel();
                return undefined;
            }

            if(res.status < 300 || res.status >= 400 || !location) {
                await this.#save();
                return res;
            }

            await res.body?.cancel();
            url = new URL(location, url);
            if(isLoggedOut(url)) return undefined;

            // 301/302/303 after a POST become a GET
            if(res.status !== 307 && res.status !== 308) {
                init = { headers: init.headers, redirect: "manual" };
            }
        }

        throw new Error("Too many redirects");
    }

    async #request(path : string | URL, _init? : RequestInit) : Promise<Response> {
        await this.login(false);

        const res = await this.#fetch(path, _init);
        if(res !== undefined) return res;

        await this.login(true);

        const retry = await this.#fetch(path, _init);
        if(retry === undefined) throw new Error("Not logged in");
        return retry;
    }

    /**
     * Authenticated `fetch`. Redirects are followed manually so cookies are kept on every hop and
     * a bounce to the login page triggers a re-login and one retry.
     */
    public request(path : string | URL, _init? : RequestInit) : Promise<Response> {
        return this.queue.run(() => this.#request(path, _init));
    }

    /**
     * GET a page and parse it with deno-dom. Throws on a non 2xx response.
     *
     * @example
     * ```ts
     * const { doc } = await session.page("/RegisterOnline/Rentals/Default.aspx");
     * const rows = doc.querySelectorAll("#MainContent_gvSummaryRentals_gv tr.grid-row");
     * ```
     */
    public async page(path : string | URL, params? : URLSearchParams | RequestParameters, _init? : RequestInit) : Promise<Page> {
        const url = this.url(path, params);
        const res = await this.request(url, _init);

        if(res.status >= 300) {
            await res.body?.cancel();
            throw new Error(`Page failed (${res.status}) ${url.pathname}`);
        }

        const html = await res.text();
        return {
            url: res.url ? new URL(res.url) : url,
            html,
            doc: parseHtml(html)
        }
    }

    /**
     * Run a WebForms postback from a previously fetched page: the form is re-serialised (including
     * `__VIEWSTATE` / `__EVENTVALIDATION`), `__EVENTTARGET` / `__EVENTARGUMENT` are set, `fields`
     * override values and `submit` adds a clicked button. Returns the resulting page, which can be
     * posted back again.
     *
     * Grid sort/filter/page size changes are saved against the logged in user.
     *
     * @example Change a dropdown with autopostback
     * ```ts
     * const PERIOD = "ctl00$MainContent$ddlDatePeriod";
     * const page = await session.page("/MoveMeIn/Default.aspx");
     * const thisYear = await session.postBack(page, PERIOD, { fields: { [PERIOD]: "30" } });
     * ```
     *
     * @example Click a submit button
     * ```ts
     * await session.postBack(page, "", { submit: ["ctl00$MainContent$btnSearch", "Search"] });
     * ```
     */
    public async postBack(page : Page, target : string, { argument = "", fields = {}, submit, form = "#Form1" } : PostBackOptions = {}) : Promise<Page> {
        const { action, fields: body } = collectForm(page.doc, form);

        body.set("__EVENTTARGET", target);
        body.set("__EVENTARGUMENT", argument);
        if(submit) body.set(submit[0], submit[1]);
        for(const key in fields) {
            body.set(key, fields[key]);
        }

        const url = new URL(action || page.url.href, page.url);

        const res = await this.request(url, {
            method: "POST",
            headers: {
                "content-type": "application/x-www-form-urlencoded",
                "origin": BASE_URL,
                "referer": page.url.href
            },
            body
        });

        if(res.status >= 300) {
            await res.body?.cancel();
            throw new Error(`Postback failed (${res.status}) ${url.pathname}`);
        }

        const html = await res.text();
        return {
            url: res.url ? new URL(res.url) : url,
            html,
            doc: parseHtml(html)
        }
    }

    /**
     * Call an XHR style endpoint (usually `.ashx`). Sends `X-Requested-With`, parses JSON when the
     * response is JSON and returns text otherwise. Rejects on a non 2xx response.
     *
     * @example
     * ```ts
     * await session.json<Record<"Key" | "Value", number>>(
     *     "/Controls/Notifications/NotificationHandler.ashx",
     *     { command: "fetchcounts" }
     * );
     * ```
     */
    public async json<T>(path : string, params? : URLSearchParams | RequestParameters, _init? : RequestInit) : Promise<T> {
        const res = await this.request(this.url(path, params), {
            ...(_init ?? {}),
            headers: {
                "x-requested-with": "XMLHttpRequest",
                "accept": "application/json, text/javascript, */*; q=0.01",
                ...(_init?.headers ?? {})
            }
        });

        return new Promise<T>((resolve, reject) => {
            if(res.status >= 300) {
                res.body?.cancel();
                reject(res.statusText)
            } else if(res.headers.get("content-type")?.startsWith("application/json")) {
                resolve(res.json())
            } else {
                resolve(res.text() as Promise<T>)
            }
        });
    }

    /**
     * Call an ASP.NET AJAX PageMethod (`POST {pagePath}/{method}` with a JSON body) and unwrap the
     * `{ d }` envelope.
     *
     * @example
     * ```ts
     * const link = await session.pageMethod<string>("/RegisterOnline/Rentals/Default.aspx", "GetViewDisclosureLink", { pID: 1234567 });
     * ```
     */
    public async pageMethod<T>(pagePath : string, method : string, body : Json = {}) : Promise<T> {
        const res = await this.request(this.url(`${pagePath}/${method}`), {
            method: "POST",
            headers: {
                "content-type": "application/json; charset=utf-8",
                "accept": "application/json",
                "x-requested-with": "XMLHttpRequest"
            },
            body: JSON.stringify(body)
        });

        return new Promise<T>((resolve, reject) => {
            if(res.status >= 300) {
                reject(res.text().then(x => x || res.statusText))
            } else {
                resolve(res.json().then(x => x.d))
            }
        });
    }

    /**
     * Agency details read from the landing page, cached for the life of the session. `agentId` is
     * the `aID` needed by property child pages.
     */
    public async context() : Promise<LettingsContext> {
        if(this._context) return this._context;

        const { doc } = await this.page(LANDING_PATH);
        const value = (id : string) => doc.getElementById(id)?.getAttribute("value") ?? "";

        const ctx = {
            agentId: value("mmiPopUp_hfMMIPopupAgentID"),
            state: value("mmiPopUp_hfMMIPopupAgentState"),
            loggedInUser: value("hfLoggedInUser")
        }
        if(!ctx.agentId) throw new Error("Agent ID not found");

        this._context = ctx;
        return ctx;
    }
}
