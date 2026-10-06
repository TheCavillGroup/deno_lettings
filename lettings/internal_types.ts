/** Cached login state: the serialised cookie jar and when it expires. */
export interface AuthState {
    /** tough-cookie jar, JSON serialised */
    jar : string;
    /** Username the jar belongs to */
    username : string;
    /** Epoch ms after which the cache entry is dropped */
    expires : number;
}

/** JSON request body for {@linkcode LettingsSession.pageMethod}. */
export interface Json {
    /** Any JSON value */
    [x: string]: string|number|boolean|null|Date|Json|JsonArray;
}
/** JSON array value inside {@linkcode Json}. */
export interface JsonArray extends Array<string|number|boolean|null|Date|Json|JsonArray> { }
