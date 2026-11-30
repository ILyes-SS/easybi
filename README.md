# PyBI Studio

A web application that lets a non-programmer explore a data file, check and fix
its quality, build interactive dashboards and get simple predictions, inspired by
BI tools such as Power BI. It works on any dataset without code changes.

Each dataset opens as a pipeline of connected nodes, in the spirit of n8n: the
file, the steps that clean it, and the dashboards and models built on it. Click
a node to see what goes in, its settings and what comes out; nodes turn green
when they ran and red, with the reason, when they failed.

It covers the whole path: import a CSV, Excel, JSON or SQL dump file, read its quality
report, fix issues in one click or with your own steps (rename, filter, sort,
replace, replace on a condition, fix a format, compute a column, SQL, or edit
the table by hand), branch the pipeline, merge it
with another dataset, save it as a reusable recipe, build or auto-generate
dashboards with filters and a drag-and-drop layout, export them
(HTML, PDF, CSV, Excel), train a prediction model explained in plain language,
try "what if" scenarios, forecast a trend, and do all of it by talking to an AI
assistant through the built-in MCP server.

## How it is built

| Part | Folder | Role |
|---|---|---|
| Web app (Next.js, TypeScript) | `web/` | Interface, database (Prisma + PostgreSQL/Neon), file storage |
| Analysis engine (Python, FastAPI) | `engine/` | All data processing. Stateless, never touches the database |
| Sample datasets | `datasets/` | Business, education and engineering files used by the tests |
| Documents | `docs/` | Technical report, AI use report, demo guide |

## Requirements

- Node.js 20 or newer
- [uv](https://docs.astral.sh/uv/) (it installs the right Python and packages by itself)
- A PostgreSQL database. A free [Neon](https://neon.tech) project is enough.

## Setup and run

```bash
cp web/.env.example web/.env    # then paste your Neon connection string as DATABASE_URL
./dev.sh                        # installs what is missing, creates the tables, starts everything
```

Open http://localhost:3000. Stop with Ctrl+C.

No Neon account at hand? `cd web && npx prisma dev -d` starts a local PostgreSQL
and prints a `postgres://...` URL to use as `DATABASE_URL`.

## Tests

```bash
cd engine && uv run pytest               # 73 tests: every feature and the full flow on the three sample datasets (about 30 s)
cd web && npx tsc --noEmit               # type check
cd web && node scripts/test-pipeline.mjs # the pipeline's tree logic (no server needed)
cd web && node scripts/test-mcp.mjs      # with the app running: the full flow through the MCP server
```

## Data that changes: watched files and recurring reports

- **New version of a file.** On a dataset's pipeline, "Data" > "Upload a new
  version" replaces the file. The steps, dashboards and models stay and are
  recomputed. "History of changes" lists every replacement and how the steps ran on it.
- **Watched file.** Put a file in the `inbox/` folder (next to `web/`), then
  "Data" > pick it under "Watch a file". Whenever its content changes, it is
  imported by itself.
- **Recurring reports.** On a dashboard, "…" > "Recurring reports" saves the
  dashboard as a report every day, week or month, with the filters it has at
  that moment. Past reports stay available in the same dialog.

The app looks for changes every 5 minutes while it runs (`AUTOMATION_MINUTES`
in `web/.env`). Reports are saved in the app, not sent by email.

## Connecting an AI assistant (MCP)

While the app runs, it is also an MCP server at `http://localhost:3000/api/mcp`
(Streamable HTTP). An assistant connected to it can list datasets, inspect and fix
quality, build dashboards, read their numbers, train models, run what-if
predictions and forecasts, and hand back export links. It uses the same functions
as the web interface.

**Claude Code** (terminal):

```bash
claude mcp add --transport http pybi-studio http://localhost:3000/api/mcp
```

**Claude Desktop**: add this to `claude_desktop_config.json` (Settings > Developer > Edit Config), then restart it.
`mcp-remote` is a small bridge that lets the desktop app talk to an HTTP server.

```json
{ "mcpServers": { "pybi-studio": { "command": "npx", "args": ["-y", "mcp-remote", "http://localhost:3000/api/mcp"] } } }
```

**ChatGPT, or Claude on the web**: these connect from the internet, so they
cannot reach `localhost`. The app must first be given a public HTTPS address
(deployment, or a tunnel such as `cloudflared tunnel --url http://localhost:3000`),
then added as a custom connector with the address `https://<your-address>/api/mcp`.

Things to try once connected: *"Create the sales example and tell me which region
sells the most"*, *"Check the quality of my dataset and fix what you find"*,
*"Train a model to predict final_grade and tell me if it is any good"*.

Security: there are no user accounts yet, so anyone who can reach the app can use
it. On your own computer that is only you. Before exposing it, set `MCP_TOKEN` in
`web/.env`: the MCP server then refuses requests without
`Authorization: Bearer <token>`. Note that this protects the MCP endpoint only, not
the web pages, and that not every assistant lets you configure such a header.

Only the first two ways were set up from documentation; the server itself was
tested with the official MCP client library (see `web/scripts/test-mcp.mjs`).
