import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
import { createClient } from "redis";

export async function storage(url, redisUrl, folder = "./data") {
  const db = url
    ? new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 })
    : new PGlite(folder);
  await db.query(`CREATE TABLE IF NOT EXISTS reports (
    id uuid PRIMARY KEY, repo text NOT NULL, created timestamptz NOT NULL, report jsonb NOT NULL)`);
  await db.query(
    "CREATE INDEX IF NOT EXISTS reports_recent ON reports(created DESC)",
  );
  const redis = redisUrl
    ? createClient({
        url: redisUrl,
        disableOfflineQueue: true,
        socket: { reconnectStrategy: false, connectTimeout: 2500 },
      })
    : null;
  redis?.on("error", () => console.warn("Redis unavailable, using memory"));
  if (redis) await redis.connect().catch(() => {});
  const memory = new Map();
  return {
    status: () => ({
      database: url ? "PostgreSQL" : "PGlite",
      cache: redis?.isReady ? "Redis" : "Memory",
    }),
    async get(key) {
      if (redis?.isReady) {
        try {
          const value = await redis.get(key);
          if (value) return JSON.parse(value);
        } catch {}
      }
      const item = memory.get(key);
      if (item && item.until > Date.now()) return item.value;
      memory.delete(key);
    },
    async save(key, value) {
      await db.query(
        "INSERT INTO reports(id,repo,created,report) VALUES($1,$2,$3,$4)",
        [value.id, value.name, value.created, JSON.stringify(value)],
      );
      if (redis?.isReady) {
        try {
          await redis.set(key, JSON.stringify(value), { EX: 900 });
          return;
        } catch {}
      }
      if (memory.size >= 100) memory.delete(memory.keys().next().value);
      memory.set(key, { value, until: Date.now() + 900000 });
    },
    async history() {
      return (
        await db.query(
          "SELECT id,repo,created,report->>'mode' AS mode FROM reports ORDER BY created DESC LIMIT 30",
        )
      ).rows;
    },
    async find(id) {
      return (await db.query("SELECT report FROM reports WHERE id=$1", [id]))
        .rows[0]?.report;
    },
    async close() {
      if (redis?.isOpen) redis.destroy();
      await (url ? db.end() : db.close());
    },
  };
}
