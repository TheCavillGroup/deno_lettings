import { fromOnePassword, LettingsSession } from "../lettings/mod.ts";
import "@std/dotenv/load";

const session = LettingsSession.get(
    "default",
    fromOnePassword(Deno.env.get("LETTINGS_OP_VAULT")!, Deno.env.get("LETTINGS_OP_ITEM")!)
);

await session.login(false);

const ctx = await session.context();
console.log("Agent ID", ctx.agentId, ctx.state);
