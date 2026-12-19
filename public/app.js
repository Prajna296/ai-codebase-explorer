const $ = (s) => document.querySelector(s);
const result = $("#result"),
  message = $("#message"),
  input = $("input");
function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function show(r) {
  result.replaceChildren();
  add(result, "h2", r.name);
  add(
    result,
    "time",
    [
      r.mode,
      r.model,
      r.cached ? "Cache hit" : r.id ? "Saved report" : "Offline example",
      r.created ? new Date(r.created).toLocaleString() : "",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  add(result, "p", r.summary);
  add(
    result,
    "h3",
    "Languages · " +
      r.files +
      " files after filtering" +
      (r.truncated ? " (partial tree)" : ""),
  );
  for (const [name, n] of Object.entries(r.languages)) {
    add(result, "div", name + " · " + n);
    const bar = add(result, "meter", "");
    bar.max = r.files;
    bar.value = n;
    bar.setAttribute("aria-label", name);
  }
  add(result, "h3", "Sampled files · " + r.samples.length);
  for (const f of r.samples) {
    const el = add(result, r.id ? "a" : "b", f.path);
    if (r.id) {
      el.href =
        "https://github.com/" +
        r.name +
        "/blob/" +
        r.branch.split("/").map(encodeURIComponent).join("/") +
        "/" +
        f.path.split("/").map(encodeURIComponent).join("/");
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    }
    add(
      result,
      "time",
      [
        f.language,
        ...f.symbols,
        ...(f.imports?.length ? ["Imports " + f.imports.join(", ")] : []),
      ].join(" · "),
    );
  }
}
async function historyList() {
  const rows = await api("/api/reports"),
    list = $("#history");
  list.replaceChildren();
  if (!rows.length) add(list, "p", "Your first analysis will appear here.");
  for (const r of rows) {
    const b = add(list, "button", r.repo);
    add(b, "time", r.mode + " · " + new Date(r.created).toLocaleDateString());
    b.onclick = () => run("/api/reports/" + r.id);
  }
}
async function run(path, options) {
  message.textContent = options
    ? "Reading the repository and preparing your summary…"
    : "Loading…";
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    show(await api(path, options));
    message.textContent = "";
    if (options) await historyList();
  } catch (e) {
    message.textContent = e.message;
  } finally {
    document.querySelectorAll("button").forEach((b) => (b.disabled = false));
  }
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  run("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo: input.value }),
  });
};
document.querySelectorAll(".examples button").forEach(
  (b) =>
    (b.onclick = () => {
      input.value = b.textContent;
      $("form").requestSubmit();
    }),
);
$("#demo").onclick = $("#preview").onclick = () => run("/demo.json");
api("/api/health")
  .then((s) => {
    $("#status").textContent = "● " + [s.mode, s.database, s.cache].join(" · ");
    if (s.mode === "openai")
      $("#note").textContent =
        "OpenAI mode sends public file excerpts to OpenAI. API charges may apply.";
    return historyList();
  })
  .catch(() => ($("#status").textContent = "API unavailable"));
