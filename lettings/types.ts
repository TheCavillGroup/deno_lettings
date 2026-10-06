import type { HTMLDocument } from "@b-fuze/deno-dom";

/** Query params for {@linkcode LettingsSession.url}. Arrays repeat the key, objects become `key[sub]=`. */
export type RequestParameters = Record<string, string | number | Array<string | number> | Record<string, string | number | undefined> | undefined>;

/** Everything needed for a Reapit Connect login. */
export interface Credentials {
    /** Agency account name from the IRE login form */
    agentName : string;
    /** Reapit Connect login (email) */
    username : string;
    /** Reapit Connect password */
    password : string;
    /** Called once per login for the MFA code */
    otp : () => string | Promise<string>;
}

/** Resolved lazily, only when a real login is needed. See {@linkcode fromOnePassword} and {@linkcode fromEnv}. */
export type CredentialsProvider = () => Promise<Credentials>;

/** A fetched, parsed page. Pass it to {@linkcode LettingsSession.postBack} to post its form. */
export interface Page {
    /** Final URL after redirects, used to resolve the form action */
    url : URL;
    /** Raw response body */
    html : string;
    /** Parsed document */
    doc : HTMLDocument;
}

/** Options for {@linkcode LettingsSession.postBack}. */
export interface PostBackOptions {
    /** `__EVENTARGUMENT` */
    argument? : string;
    /** Field overrides, set after the form is serialised */
    fields? : Record<string, string>;
    /** Clicked submit button as `[name, value]` */
    submit? : [string, string];
    /** Form selector, default `#Form1` */
    form? : string;
}

/** Agency details from {@linkcode LettingsSession.context}. */
export interface LettingsContext {
    /** Agency GUID, the `aID` param on property pages */
    agentId : string;
    /** Agency state, e.g. `NSW` */
    state : string;
    /** `<AgentName>/<username>` */
    loggedInUser : string;
}
