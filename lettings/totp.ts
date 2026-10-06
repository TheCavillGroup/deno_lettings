import { decodeBase32 } from "@std/encoding/base32";

/**
 * RFC 6238 TOTP (HMAC-SHA1). Accepts a base32 seed (spaces and padding ignored) or an
 * `otpauth://` URI, in which case `digits` and `period` are respected.
 *
 * @example
 * ```ts
 * await totp("JBSWY3DPEHPK3PXP");                                  // "123456"
 * await totp("otpauth://totp/IRE?secret=JBSWY3DPEHPK3PXP&digits=8"); // "12345678"
 * ```
 */
export async function totp(secret : string, time : number = Date.now()) : Promise<string> {
    const params = secret.startsWith("otpauth://") ? new URL(secret).searchParams : new URLSearchParams();
    const seed = params.get("secret") ?? secret;
    const digits = parseInt(params.get("digits") ?? "6");
    const period = parseInt(params.get("period") ?? "30");

    const key = await crypto.subtle.importKey(
        "raw",
        decodeBase32(seed.replace(/[\s=]/g, "").toUpperCase()),
        { name: "HMAC", hash: "SHA-1" },
        false,
        ["sign"]
    );

    const counter = new DataView(new ArrayBuffer(8));
    counter.setBigUint64(0, BigInt(Math.floor(time / 1000 / period)));

    const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter.buffer));
    const offset = hmac[hmac.length - 1] & 0xf;
    const code = (new DataView(hmac.buffer).getUint32(offset) & 0x7fffffff) % 10 ** digits;

    return code.toString().padStart(digits, "0");
}
