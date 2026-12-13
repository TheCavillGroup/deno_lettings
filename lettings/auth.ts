import makeFetchCookie from "fetch-cookie";
import { AUTH_TTL, BASE_URL, COMMON_HEADERS, CONNECT_HOST, LOGIN_PATH, MAX_LOGIN_STEPS } from "./constants.ts";
import { hiddenInputs, parseHtml } from "./webforms.ts";
import type { Credentials } from "./types.ts";
import type { AuthState } from "./internal_types.ts";

const APP_HOST = new URL(BASE_URL).host;

export async function authenticate(creds : Credentials) : Promise<AuthState> {
    const jar = new makeFetchCookie.toughCookie.CookieJar();
    const fetchCookie = makeFetchCookie(fetch, jar) as typeof fetch;

    let url = new URL(BASE_URL + LOGIN_PATH);

    const postForm = (target : URL, fields : Record<string, string> | Array<[string, string]>) => fetchCookie(target, {
        method: "POST",
        headers: {
            ...COMMON_HEADERS,
            "content-type": "application/x-www-form-urlencoded",
            "origin": url.origin,
            "referer": url.href
        },
        redirect: "manual",
        body: new URLSearchParams(fields)
    });

    let res = await fetchCookie(url, {
        headers: { ...COMMON_HEADERS },
        redirect: "manual"
    });

    const token = hiddenInputs(parseHtml(await res.text()))["__RequestVerificationToken"];
    if(!token) throw new Error("Login token not found");

    // res = await postForm(url, [
    //     ["__RequestVerificationToken", token],
    //     ["AgentName", creds.agentName],
    //     ["UserName", creds.username],
    //     ["Password", ""],
    //     ["RememberMe", "true"],
    //     ["RememberMe", "false"],
    //     ["RCLogin", "enabled"]
    // ]);
    res = await postForm(url, { __RequestVerificationToken: token, Email: creds.username });

    let lastStep = "";

    for(let i = 0; i < MAX_LOGIN_STEPS; i++) {
        const location = res.headers.get("location");

        if(location) {
            await res.body?.cancel();
            url = new URL(location, url);

            if(url.host === APP_HOST && !url.pathname.startsWith("/Identity/") && !url.pathname.startsWith("/signin-reapit")) {
                return {
                    jar: JSON.stringify(jar.serializeSync()),
                    username: creds.username,
                    expires: Date.now() + AUTH_TTL
                }
            }

            res = await fetchCookie(url, {
                headers: { ...COMMON_HEADERS },
                redirect: "manual"
            });
            continue;
        }

        const html = await res.text();
        if(res.status >= 400) throw new Error(`Login failed (${res.status}) at ${url.pathname}`);

        // Same page twice means the password or code was rejected
        const step = url.host + url.pathname;
        if(step === lastStep) throw new Error("Login failed at " + url.pathname);
        lastStep = step;

        const doc = parseHtml(html);
        const inputs = hiddenInputs(doc);
        const formAction = doc.querySelector("form")?.getAttribute("action") ?? "";

        if(url.host === CONNECT_HOST && url.pathname === "/u/login/identifier") {
            res = await postForm(url, { state: inputs.state, username: creds.username, action: "default" });
        } else if(url.host === CONNECT_HOST && url.pathname === "/u/login/password") {
            res = await postForm(url, { state: inputs.state, username: creds.username, password: creds.password, action: "default" });
        } else if(url.host === CONNECT_HOST && url.pathname === "/u/mfa-otp-challenge") {
            res = await postForm(url, { state: inputs.state, code: await creds.otp(), action: "default" });
        } else if(formAction.endsWith("/signin-reapit")) {
            const target = new URL(formAction, url);
            res = await postForm(target, inputs);
            url = target;
        } else {
            throw new Error("Unhandled login step " + url.pathname);
        }
    }

    throw new Error("Too many login steps");
}
