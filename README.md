# PyBI Studio

A web application that lets a non-programmer explore a data file, check and fix
its quality, build interactive dashboards and get simple predictions, inspired by
BI tools such as Power BI. It works on any dataset without code changes.

> Status: milestone 3 of 5 in progress. Done: import, quality report, column
> understanding, data preparation with undo, recipes, CSV/Excel export, dashboards
> with a chart builder and KPI cards. Next: filters, drag-and-drop layout,
> auto-dashboard, templates, PDF/HTML export.
> See `docs/technical-report.md` for what is implemented.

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
cd engine && uv run pytest      # import, quality, preparation and charts on the three sample datasets
cd web && npx tsc --noEmit      # type check
```

## Connecting an AI assistant (MCP)

Planned for milestone 5. This section will explain how to connect Claude or ChatGPT.
