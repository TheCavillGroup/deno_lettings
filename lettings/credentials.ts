import "@std/dotenv/load"
import { configure, getSecrets } from "@tangerie/1password";
import { totp } from "./totp.ts";
import { config } from "./config.ts";
import type { CredentialsProvider } from "./types.ts";

let opConfigured = false;

/**
 * Credentials from a 1Password item via `@tangerie/1password`. The item needs `username`,
 * `password` and a one-time password field (label from `LETTINGS_OP_OTP_FIELD`, default
 * `one-time-password`). The OTP seed is read once and codes are generated locally with
 * {@linkcode totp}.
 *
 * Configures 1Password from `OP_TOKEN`, `OP_NAME` and `OP_VERSION` on first use.
 *
 * @example
 * ```ts
 * const session = LettingsSession.get("default", fromOnePassword("Automation", "Reapit"));
 * ```
 */
export function fromOnePassword(vault : string, item : string, agentName : string | undefined = Deno.env.get("LETTINGS_AGENT_NAME")) : CredentialsProvider {
    return async () => {
        if(!agentName) throw new Error("Agent name required");
        if(!opConfigured) {
            await configure(Deno.env.get("OP_TOKEN")!, Deno.env.get("OP_NAME") ?? "lettings", Deno.env.get("OP_VERSION") ?? "1.0.0");
            opConfigured = true;
        }

        // Fetch the seed not the code - @tangerie/1password caches every ref forever
        const [username, password, seed] = await getSecrets(vault, item, "username", "password", config.OP_OTP_FIELD);

        return {
            agentName,
            username,
            password,
            otp: () => totp(seed)
        }
    }
}

/**
 * Credentials from `LETTINGS_AGENT_NAME`, `LETTINGS_USERNAME`, `LETTINGS_PASSWORD` and
 * `LETTINGS_TOTP_SECRET` (base32 seed or `otpauth://` URI).
 *
 * @example
 * ```ts
 * const session = LettingsSession.get("default", fromEnv());
 * ```
 */
export function fromEnv() : CredentialsProvider {
    return () => {
        const [agentName, username, password, seed] = ["LETTINGS_AGENT_NAME", "LETTINGS_USERNAME", "LETTINGS_PASSWORD", "LETTINGS_TOTP_SECRET"]
            .map(x => Deno.env.get(x));
        if(!agentName || !username || !password || !seed) return Promise.reject(new Error("Missing LETTINGS_* env"));

        return Promise.resolve({
            agentName,
            username,
            password,
            otp: () => totp(seed)
        });
    }
}
