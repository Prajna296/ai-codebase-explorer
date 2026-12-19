import { storage } from "./storage.js";
import { createApp } from "./app.js";

const db = await storage(process.env.DATABASE_URL, process.env.REDIS_URL);
const port = Number(process.env.PORT || 3000);
const server = createApp(db).listen(
  port,
  process.env.HOST || "127.0.0.1",
  () => {
    console.log("Explorer ready at http://127.0.0.1:" + port);
  },
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () =>
    server.close(async () => {
      await db.close();
      process.exit(0);
    }),
  );
}
