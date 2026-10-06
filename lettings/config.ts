import "@std/dotenv/load"

export const config = {
    MAX_REQUESTS: parseInt(Deno.env.get("LETTINGS_MAX_REQUESTS") ?? "5"),
    OP_OTP_FIELD: Deno.env.get("LETTINGS_OP_OTP_FIELD") ?? "one-time password"
} as const;
