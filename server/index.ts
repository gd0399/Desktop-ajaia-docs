import { createApp } from "./app";
import { openDb } from "./db";

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set in production");
}

const port = Number(process.env.PORT) || 3000;
const app = createApp(await openDb());
app.listen(port, () => console.log(`Listening on http://localhost:${port}`));
