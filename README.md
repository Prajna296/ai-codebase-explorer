# Atlas · AI Codebase Explorer API

Paste a public GitHub URL to get a project summary, a breakdown by language, and a short reading list of files, symbols and imports. Open previous reports without another GitHub call. The Node.js and Express API serves a small browser dashboard and works independently with Postman.

## Run on Windows

1. Extract the entire ZIP to a writable local folder such as Documents. Open the extracted folder.
2. Double-click **START-WINDOWS.cmd**. It checks for Node.js, tries to install Node.js LTS through Windows Package Manager if needed, then installs the locked dependencies on first launch. Approve the Windows installer if prompted. If winget is unavailable, install [Node.js LTS](https://nodejs.org/) (24.5 or newer) and reopen the launcher.
3. Keep the terminal open. Visit [http://127.0.0.1:3000](http://127.0.0.1:3000) if the browser does not open. Click **Offline demo** for a stored Express example or try **expressjs/express** for a fresh analysis.
4. Analyze the same project again within 15 minutes to see **Cache hit**. Click a previous report to reopen it. Stop with Ctrl+C before switching launchers.

The first installation and fresh GitHub reads need internet. No paid service, database account or API key is required. The default summary extracts text and code facts using rules and term frequency. To generate new prose with a free local model, use **START-LOCAL-AI.cmd** instead. It offers to install [Ollama](https://ollama.com/) and download qwen2.5-coder:1.5b once. Allow several GB of disk space. Inference speed depends on your PC. Check the dashboard for **ollama**. A small model can misread code, so verify its claims against the linked files.

### Manual start on Windows, macOS or Linux

From the folder with package.json, with Node.js 24.5+ installed, run

```sh
npm ci
npm test
npm start
```

The embedded PostgreSQL build (PGlite) saves data in `data/`. Run a single instance per data folder. The default cache keeps up to 100 entries in process memory. Stopping the server clears this cache. History remains on disk.

## Run with PostgreSQL and Redis

With Docker and Compose running, stop the regular launcher and run

```sh
docker compose up --build -d
docker compose ps
```

Open the same URL. Check [health](http://127.0.0.1:3000/api/health) for **PostgreSQL** and **Redis**. Compose runs both locally without a cloud account. The database uses a separate persistent Docker volume. Stop with `docker compose down`. Keep the volume to retain reports. If Redis is unavailable the app uses memory until restart. Start with the default local summary or configure OpenAI below. For Ollama, the host service must be reachable from the container. The native AI launcher is simpler.

To use existing services instead of Docker, set DATABASE_URL and REDIS_URL in .env with the connection URLs of your own local PostgreSQL database and Redis instance. Tables are created at startup.

## Summary providers

Copy .env.example to .env in the project folder for custom settings. In PowerShell use `Copy-Item .env.example .env` once. Restart after edits. Only configure one provider at a time.

| SUMMARY_MODE | What happens |
| --- | --- |
| local | Extracts a README sentence, repository description, language counts and entry file clues locally. |
| ollama | Calls the local Ollama OpenAI-compatible endpoint. For manual setup run `ollama pull qwen2.5-coder:1.5b` and keep Ollama running. |
| openai | Set OPENAI_API_KEY and an available OPENAI_MODEL. Sends selected public excerpts and metadata to OpenAI. API usage may cost money. |

For a quick demo, leave .env untouched. A model error returns HTTP 502 instead of labelling a rule-based answer as AI. The offline demo is a sample snapshot and does not call a model or add a report.

## REST API

| Method | Path | Result |
| --- | --- | --- |
| GET | /api/health | Configured summary mode, model, database and active cache |
| POST | /api/analyze | JSON report, sample paths, imports, symbols, counts, summary, ID and cache status |
| GET | /api/reports | Latest 30 reports, newest first |
| GET | /api/reports/:id | One saved report by UUID |

In Postman choose POST, URL `http://127.0.0.1:3000/api/analyze`, Body → raw → JSON.

```json
{"repo":"https://github.com/expressjs/express"}
```

Or run in Windows PowerShell

```powershell
$r = Invoke-RestMethod http://127.0.0.1:3000/api/analyze -Method Post -ContentType application/json -Body '{"repo":"expressjs/express"}'
$r.summary
Invoke-RestMethod "http://127.0.0.1:3000/api/reports/$($r.id)"
```

## How it works

1. Express normalizes owner/repo, rejects arbitrary hosts, caps JSON requests at 4 KB and limits analysis to 12 requests per minute per IP.
2. A cache hit returns the saved result. A miss starts one shared analysis for simultaneous requests with the same repository, model and mode.
3. GitHub's API supplies metadata, the default branch tree and up to six blobs. The analyzer skips hidden paths, common generated folders, symlinks and likely credential files. It never executes repository code.
4. Files up to 100 KB are ranked by README, manifests, likely entry points and other source files. Up to 2,000 characters per file are used. Language counts use extensions, not bytes. Large GitHub trees may be partial. Symbols and imports are heuristics. Links point to the live branch and can change.
5. PostgreSQL stores a JSONB report and indexes creation time. Raw excerpt fields are removed before saving. The summary may quote source material. A report is cached for 900 seconds, so recent pushes can take that long to appear.

This is a single-user localhost application. Keep it local. No user authentication is included. Use only public code suitable for your selected provider. Secret filtering is best effort. Never commit .env, local data or credentials.

## Publish from Windows

Double-click **PUBLISH-GITHUB.cmd** in a fresh extraction. It checks for Git and GitHub CLI and tries to install missing tools with winget. Sign in through the browser if prompted. Verify the displayed account, then confirm. It initializes Git, commits the project files, creates a **private** repository named ai-codebase-explorer and pushes main. It does not include the local database, .env, dependencies or your résumé. For a recruiter to view it without an invitation, change visibility to public on GitHub after reviewing the contents.

If GitHub already has that repository name, the script will not overwrite it. Choose another name by replacing ai-codebase-explorer in the publishing script in a fresh extraction. If setup is interrupted after creating a repository, check GitHub before retrying. If winget is missing, install [Git](https://git-scm.com/) and [GitHub CLI](https://cli.github.com/) manually, then reopen the script.

## Troubleshooting

- **GitHub 429** — wait for the quota to reset or optionally add a token restricted to public read access as GITHUB_TOKEN in .env. One fresh analysis uses up to eight API requests.
- **404 or 422** — use a public repository with commits and omit file or branch suffixes.
- **Port in use** — close the previous launcher or stop Compose before starting a new instance.
- **AI timeout** — check that Ollama is running and the model is downloaded. Try the lightweight launcher if hardware is limited.
- **Tests** — npm test uses fixtures, in-memory PGlite and simulated AI responses. It requires no paid API credentials.
