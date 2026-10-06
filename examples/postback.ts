import { fromOnePassword, jsVar, LettingsSession } from "../lettings/mod.ts";
import "@std/dotenv/load";

const session = LettingsSession.get(
    "default",
    fromOnePassword(Deno.env.get("LETTINGS_OP_VAULT")!, Deno.env.get("LETTINGS_OP_ITEM")!)
);

const PERIOD = "ctl00$MainContent$ddlDatePeriod";

const page = await session.page("/MoveMeIn/Default.aspx");
console.log(jsVar<Record<string, unknown>>(page.html, "MMIAgentStats")?.HistoryLength);

// 30 = This Year
const thisYear = await session.postBack(page, PERIOD, { fields: { [PERIOD]: "30" } });
console.log(jsVar<Record<string, unknown>>(thisYear.html, "MMIAgentStats")?.HistoryLength);
