import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect, parseRepo, summarize } from "../src/analyze.js";
import { createApp } from "../src/app.js";
import { storage } from "../src/storage.js";

test("normalizes GitHub URLs and rejects other hosts and traversal", () => {
  assert.equal(
    parseRepo("https://github.com/Acme/Project.git/"),
    "acme/project",
  );
  for (const name of [
    "http://localhost/a",
    "../repo",
    "owner/..",
    "https://github.com.evil/example/a",
    "a/b/c",
    "",
    null,
  ])
    assert.throws(() => parseRepo(name));
});

async function fixture(name) {
  return inspect(name, async (path) => {
    if (path === name)
      return {
        default_branch: "main",
        description: "Sample app",
        stargazers_count: 1,
      };
    if (path.includes("/trees/"))
      return {
        sha: "123",
        tree: [
          ".env",
          "node_modules/a.js",
          "src/main.js",
          "vendor/test.js",
          "credentials.py",
        ].map((path) => ({ path, type: "blob", sha: "abc", size: 55 })),
      };
    return {
      content: Buffer.from(
        'function hello() {}\nconst password="sensitive"',
      ).toString("base64"),
    };
  });
}
test("filters generated files and secrets and identifies symbols", async () => {
  const data = await fixture("a/b");
  assert.equal(data.files, 1);
  assert.deepEqual(data.samples[0].symbols, ["hello"]);
  assert.doesNotMatch(JSON.stringify(data), /sensitive/);
  assert.match(await summarize(data, "local"), /src\/main.js/);
  await assert.rejects(
    inspect("a/b", async () => ({ private: true })),
    /public/,
  );
});
test("OpenAI-compatible client receives excerpts, with provider failures reported", async () => {
  const data = await fixture("a/b");
  for (const mode of ["ollama", "openai"]) {
    const client = {
      chat: {
        completions: {
          create: async (request) => {
            assert.match(request.messages[1].content, /hello/);
            return { choices: [{ message: { content: "Sample summary" } }] };
          },
        },
      },
    };
    assert.equal(await summarize(data, mode, "demo", client), "Sample summary");
    await assert.rejects(summarize(data, mode, "demo", {}), {
      statusCode: 502,
    });
  }
});
test("API saves only report metadata and summary, handles cache hits and validates input", async (t) => {
  const db = await storage(null, null, "memory://");
  let calls = 0;
  const server = createApp(
    db,
    (name) => {
      calls++;
      return fixture(name);
    },
    {},
  ).listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await db.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  const post = (repo) =>
    fetch(base + "analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo }),
    });
  assert.equal((await post("bad")).status, 400);
  const first = await (await post("a/b")).json();
  assert.equal(first.cached, false);
  assert.equal(first.samples[0].excerpt, undefined);
  const next = await (await post("A/B")).json();
  assert.equal(next.cached, true);
  assert.equal(calls, 1);
  assert.equal((await (await fetch(base + "reports")).json()).length, 1);
  assert.equal(
    (await (await fetch(base + "reports/" + first.id)).json()).summary,
    first.summary,
  );
  assert.equal((await fetch(base + "reports/bad")).status, 400);
  assert.equal(
    (await fetch(base + "reports/" + crypto.randomUUID())).status,
    404,
  );
});
