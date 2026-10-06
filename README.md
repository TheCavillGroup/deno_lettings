# [Deno Lettings API](https://jsr.io/@tangerie/lettings)

`deno add jsr:@tangerie/lettings`

## Using
```ts
import { fromOnePassword, LettingsSession } from "@tangerie/lettings";

const session = LettingsSession.get("default", fromOnePassword("Automation", "Reapit"));
const page = await session.page("/People/Tenants.aspx", { product: 1 });
```

Needs `LETTINGS_AGENT_NAME` and `OP_TOKEN`/`OP_NAME`/`OP_VERSION` in `.env`. Run with `-A`.
