import { fromOnePassword, LettingsSession } from "../lettings/mod.ts";
import "@std/dotenv/load";

const session = LettingsSession.get(
    "default",
    fromOnePassword(Deno.env.get("LETTINGS_OP_VAULT")!, Deno.env.get("LETTINGS_OP_ITEM")!)
);

console.log(await session.json<Record<"Key" | "Value", number>>("/Controls/Notifications/NotificationHandler.ashx", { command: "fetchcounts" }));
