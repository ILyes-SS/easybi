# PyBI Studio — AI use report

**LLM used:** Claude Fable 5.2 (Anthropic), through the Claude Code command-line agent.
It wrote code, ran commands and tests, and drove a browser to check the result.

Each entry has the same sections. *"My verification"* and *"What I kept or changed"*
are for me (the student) to complete after checking the work myself.

---

## Entry 1 — Initial brief and architecture proposal

### Prompt

````text
You are helping me build PyBI Studio, a university project (Data Visualization, ING4) that I also want to grow into a SaaS later. I must be able to understand, explain, debug and modify every line you write, so prefer simple, readable code over clever code.

## The brief (summary)
A working application that lets a non-programmer explore data, create meaningful interactive visualizations and get useful analytical results, inspired by BI tools such as Power BI. It must:
- work with different datasets (business, education, engineering…) without changes to the source code
- let users load data, examine data quality and prepare data for analysis
- let users produce and customize charts, filters and summary indicators
- support an analytical dashboard or report that can be reused or exported
- include an introductory machine-learning capability for prediction or classification, with results a non-expert can understand

## Stack (decided)
- App: Next.js (TypeScript). It serves the interface, owns the database and hosts the MCP server.
- Database: Neon (PostgreSQL) with Prisma, owned by the Next.js app. It stores metadata only (datasets list, recipes, dashboards, saved models), not the dataset rows themselves; uploaded datasets are stored as files.
- Analysis engine: Python (FastAPI). All data processing, analysis and ML logic lives in Python. It is stateless and never accesses the database: it receives data plus steps and returns results (tables, chart data, model metrics).
- No authentication and no payments for now, but don't make choices that would force a rewrite to add them later.

## Features
1. Data import: CSV, Excel and JSON files, coping with different separators, encodings, date formats and number formats (e.g. "1 234,50").
2. Data quality report: column types, missing values, duplicates, outliers and unique counts, shown visually.
3. Data preparation: one-click fixes for the issues found. Every fix is recorded as a step that can be undone, and the list of steps forms a reusable "recipe".
4. Recipe replay: apply a saved recipe to a new file with the same structure (e.g. next month's sales export) and get the updated dashboard.
5. Column understanding: detect what each column is (date, category, numeric measure, identifier, free text) so everything works on any dataset.
6. Auto-dashboard: suggest relevant KPIs and charts based on the detected columns.
7. Chart builder: choose chart type, axes, grouping, aggregation and colors; charts are interactive (hover, zoom, click to filter).
8. Filters and KPI cards that apply across the whole dashboard.
9. Dashboard editor with drag-and-drop layout (move and resize charts and cards).
10. Save, reload and duplicate dashboards; export a dashboard as PDF and HTML, and the prepared data as CSV/Excel.
11. ML wizard: the user picks a column to predict; the app decides between classification and regression, trains a simple baseline and a better model, and explains the results in plain language (performance compared with the baseline, most important factors, errors explained in a sentence).
12. What-if simulator: change input values and see the model's prediction update.
13. Forecasting: when the data has a date and a measure, forecast the next periods with an uncertainty range.
14. Templates for common use cases (sales, student results, sensor/energy data).
15. MCP server: expose the app's capabilities (list datasets, inspect quality, apply preparation steps, create charts and dashboards, run predictions and forecasts, export reports) as MCP tools, so a user can connect an AI assistant such as Claude or ChatGPT and do everything by asking in natural language. It lives in the Next.js app and calls the Python engine for any analysis.

## How to work
- Start by proposing the architecture, folder structure, data model and a build plan split into small milestones. Wait for my approval before writing code.
- Build one milestone at a time. After each one, tell me how to run it and what to check.
- Atomic commits: one logical change per commit, with clear conventional commit messages (feat:, fix:, refactor:, docs:, test:). Never mix unrelated changes in one commit.
- Modular code: small, single-purpose components and modules with clear boundaries (UI components, data access, API routes, MCP server, Python analysis engine, ML). The Python analysis logic must not depend on the web framework, so it can be tested on its own.
- Pipeline-ready steps: store each preparation step with an ID and the IDs of its input steps, so the recipe can later become a visual node pipeline (like n8n). Don't build the node editor yet.
- Comments and documentation: a docstring/JSDoc for every public function, comments that explain *why* for anything non-obvious, and a short README in each major folder.
- Interface: beautiful, modern and consistent, with icons throughout, drag and drop where it feels natural (file upload, dashboard layout), clear empty, loading and error states written for non-programmers, responsive layout, light and dark mode.
- Tests: run the full flow (import → quality → preparation → dashboard → ML) on at least three sample datasets from different domains (business, education, engineering), and include those datasets in the repo.
- Running: one documented command or script that starts the whole app locally, plus a .env.example.

## Documents to write (in /docs, plus the root README)
1. README.md (root): what the app does, requirements, setup and run instructions, how to connect the MCP server to an AI assistant.
2. technical-report.md: the problem, design choices and why, architecture (with a diagram), implemented functions, and evidence that the app works on different datasets (test results plus placeholders for screenshots).
3. ai-use-report.md: sections for the significant prompts, the LLM used, generated outputs, what I kept or changed, problems encountered and how I verified the results. Add this prompt as the first entry, and after each milestone append an entry summarizing what you generated so I can complete it with my own verification notes.
4. demo-guide.md: a script for the live demo, the key code to explain, and where to make common small modifications quickly.
````

Follow-up prompts: *"5 is max number of milestones"*, then *"start"*.

### Generated output

No code. A written proposal: architecture (browser → Next.js → stateless Python
engine, metadata in PostgreSQL, files on disk), library choices, folder structure,
data model, engine endpoints, and a build plan. The plan first had 12 milestones;
after my follow-up it was regrouped into 5:

1. Foundation and import (features 1, 2, 5)
2. Preparation (3, part of 10)
3. Dashboards (4, 6, 7, 8, 9, 14, rest of 10)
4. ML (11, 12, 13)
5. MCP and delivery (15, tests, final docs)

Decisions the AI proposed and I accepted by replying "start": interface in English,
PDF export through the browser's print function, ECharts for charts, recipe steps
stored as a JSON list on the recipe.

### What I kept or changed

- Changed: the number of milestones (12 → 5).
- *To complete.*

### Problems encountered

- None at this stage.

### My verification

- *To complete (e.g. did I read and agree with the architecture? anything I would do differently?).*

---

## Entry 2 — Milestone 1: foundation, import, quality report, column roles

### Prompt

*"start"* (approval of the plan above).

### Generated output

| Area | Files | What it does |
|---|---|---|
| Engine: import | `engine/pybi/io.py` | Reads CSV/Excel/JSON; detects encoding, separator, number style and date order |
| Engine: roles | `engine/pybi/roles.py` | Classifies each column as date, measure, category, identifier or free text |
| Engine: quality | `engine/pybi/profiling.py` | Missing values, duplicates, outliers (IQR), distributions, plain-language issues |
| Engine: API | `engine/api/main.py` | `GET /health`, `POST /profile` |
| Datasets | `datasets/generate.py` + 3 files | Synthetic, deliberately messy sales, students and sensors data |
| Tests | `engine/tests/test_import_quality.py` | 9 tests: parser edge cases and the three datasets |
| Web: data layer | `web/prisma/schema.prisma`, `web/src/lib/` | `Dataset` table, file storage, engine client, import/delete services |
| Web: API | `web/src/app/api/datasets/` | Upload and delete routes |
| Web: interface | `web/src/app/`, `web/src/components/` | Home page with drag-and-drop upload and dataset list; quality report page; light/dark mode; empty, loading and error states |
| Tooling | `dev.sh`, `web/.env.example`, READMEs | One command to start everything |
| Documents | `docs/` | Technical report, demo guide, this report |

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| pandas 3 stores text columns with a new `str` type, so the first "is this a text column?" check never matched | Tests on the sample files | Use `pd.api.types.is_string_dtype` |
| Date order: pandas' "mixed" parsing silently switched day/month *per value*, so `13/02` and `01/03` in one column came out inconsistent | A unit test failed | Decide the order once per column by looking for a value above 12 |
| ISO dates (`2024-01-05`) were read as 1 May when day-first was assumed | Manual check after the previous fix | Year-first dates are never treated as day-first; test added |
| Duplicate rows made identifier columns look non-unique, so they were labelled "category" | Tests on `sales.csv` and `students.xlsx` | "More than 95% unique" instead of "all unique" |
| `npm install prisma@latest` installed a release candidate (8.0.0-rc) that did not match the client library | Reading the installed versions | Pinned Prisma to the stable 7.10.1 |
| Next.js 16 changed page rendering (data must load inside `<Suspense>`) | Reading the docs bundled with the framework before writing pages | Pages follow the new pattern |
| Identifier values shown as `1,001` and with a meaningless distribution chart | Looking at the page in a browser | Identifiers are shown as plain labels |

### How the AI verified the results

- `uv run pytest`: 9 passed.
- `npx tsc --noEmit` and ESLint: no errors.
- Real browser session (Playwright) against the running app with a local PostgreSQL:
  uploaded the three files, checked row counts, roles and issues on each report,
  tried an empty file (friendly error, nothing stored), deleted a dataset (row and
  file removed), opened an unknown dataset (not-found page), toggled dark mode,
  checked a 390 px wide screen for horizontal overflow.
- Not verified by the AI: the Neon database itself (a local PostgreSQL was used).

### What I kept or changed

- *To complete.*

### My verification

- *To complete (run `./dev.sh` with my Neon URL, upload the three files, read the code listed in `demo-guide.md`).*
