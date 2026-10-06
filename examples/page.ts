import { fromOnePassword, LettingsSession } from "../lettings/mod.ts";
import "@std/dotenv/load";

const session = LettingsSession.get(
    "default",
    fromOnePassword(Deno.env.get("LETTINGS_OP_VAULT")!, Deno.env.get("LETTINGS_OP_ITEM")!)
);

// Counts only - these grids are tenant PII
const listings = await session.page("/RegisterOnline/Rentals/Default.aspx");
console.log("Listings", listings.doc.querySelector("#MainContent_gvSummaryRentals_tblFooter .NGVGridCount")?.textContent);

const tenants = await session.page("/People/Tenants.aspx", { product: 1 });
console.log("Tenants", tenants.doc.querySelector("#MainContent_occupantsGrid_gvOccupants_tblFooter .NGVGridCount")?.textContent);
