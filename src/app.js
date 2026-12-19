import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { fail, inspect, parseRepo, summarize } from "./analyze.js";

export function createApp(store, load = inspect, env = process.env) {
  const app = express();
  const mode = env.SUMMARY_MODE || "local";
  if (!["local", "ollama", "openai"].includes(mode))
    throw Error("Invalid SUMMARY_MODE");
  if (mode === "openai" && !env.OPENAI_API_KEY)
    throw Error("Set OPENAI_API_KEY or use local mode");
  const model =
    mode === "local"
      ? "Extractive"
      : mode === "ollama"
        ? env.OLLAMA_MODEL || "qwen2.5-coder:1.5b"
        : env.OPENAI_MODEL || "gpt-4.1-mini";
  const pending = new Map();
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  app.use(express.static("public"));
  app.use(express.json({ limit: "4kb" }));
  app.get("/api/health", (req, res) =>
    res.json({ ...store.status(), mode, model }),
  );
  app.get("/api/reports", async (req, res) => res.json(await store.history()));
  app.get("/api/reports/:id", async (req, res) => {
    if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(req.params.id))
      fail(400, "Invalid report ID.");
    const report = await store.find(req.params.id);
    if (!report) fail(404, "Unknown report.");
    res.json(report);
  });
  app.post(
    "/api/analyze",
    rateLimit({
      windowMs: 60000,
      limit: 12,
      message: { error: "Please wait one minute." },
    }),
    async (req, res) => {
      if (!req.is("application/json")) fail(415, "Send JSON.");
      const name = parseRepo(req.body?.repo);
      const key = ["explorer:v1", mode, model, name].join(":");
      const cached = await store.get(key);
      if (cached) return res.json({ ...cached, cached: true });
      if (!pending.has(key)) {
        const job = (async () => {
          const info = await load(name);
          const summary = await summarize(info, mode, model);
          const report = {
            ...info,
            id: crypto.randomUUID(),
            mode,
            model,
            summary,
            created: new Date().toISOString(),
            samples: info.samples.map(({ excerpt, ...rest }) => rest),
          };
          await store.save(key, report);
          return report;
        })();
        pending.set(
          key,
          job.finally(() => pending.delete(key)),
        );
      }
      res.json({ ...(await pending.get(key)), cached: false });
    },
  );
  app.use((req, res) => res.status(404).json({ error: "Route unavailable." }));
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Invalid JSON." });
    if (err.type === "entity.too.large")
      return res.status(413).json({ error: "Request too large." });
    if (!err.statusCode) console.error(err.name, err.code);
    res
      .status(err.statusCode || 500)
      .json({
        error: err.statusCode
          ? err.message
          : "Report failed. Check the server and database.",
      });
  });
  return app;
}
