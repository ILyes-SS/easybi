# PyBI Studio — AI use report

**LLM used:** Claude .
It wrote code, ran commands and tests.

Each entry has the same sections. *"What I kept or changed"* and *"My verification"*
 Where the chat says nothing, the
entry says so and lists what I still have to add myself.

---

## Entry 1 — Initial brief and architecture proposal

### Prompt

````text
You are helping me build PyBI Studio, a university project (Data Visualization, ING4) that I also want it to be a SaaS tool. I must be able to understand, explain, debug and modify every line you write, so prefer simple, readable code over clever code.

## The brief (summary)
A working application that lets a non-programmer explore data, create meaningful interactive visualizations and get useful analytical results, inspired by BI tools such as Power BI. It must:
- work with different datasets (business, education, engineering…) without changes to the source code
- let users load data, examine data quality and prepare data for analysis
- let users produce and customize charts, filters and summary indicators
- support an analytical dashboard or report that can be reused or exported
- include an introductory machine-learning capability for prediction or classification, with results a non-expert can understand

## Stack (from user)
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

- I accepted the proposed architecture and plan as they were, with one change: I capped the plan at five milestones (12 → 5) (*"5 is max number of milestones"*), then told the AI to start.

### Problems encountered

- None at this stage.

### My verification

- I read and agree with the architecture and instructed the agent to make small adjustments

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

- I kept milestone 1 and asked for three corrections before the next one (they are the prompt of entry 3): more informative distribution charts, a more visible min / max / average line, and the drop zone bug.### My verification

- I ran the app on my own Neon database (I added the connection string to `web/.env` myself), imported a file and read its quality report.
- I found three problems and reported them with screenshots: the small charts *"give little information"* for some columns (and for the Date column), the min-max and average line under the chart *"should be more visible"*, and the drop zone still said it was reading a file after it had finished.
- *Still to add: the three files uploaded one by one, and the code I read.*

---

## Entry 3 — Feedback on milestone 1, then milestone 2: data preparation

### Prompt

> I added the neon connection string. here is what I noticed: [screenshot of three
> column cards] the graphs give little information for these columns (same thing for
> Date column bar chart). this min-max and average description below the graph should
> be more visible. there is a bug where the drop box says its reading a file after
> actually reading it [screenshot]. after fixing these points implement the next milestone

### Generated output

Fixes to milestone 1:

| My remark | Cause found | Change |
|---|---|---|
| Charts give little information | Every number column used a 10-bar histogram: columns with 4 or 5 distinct values showed mostly empty bars, and a few huge values squashed revenue into one bar. No axis was written. Dates were always grouped by month. | `number_distribution` and `date_distribution` in `engine/pybi/profiling.py`: one labelled bar per value when there are at most 12; otherwise a histogram whose first/last bars gather the outliers; date period chosen from the time span; axis ends and a caption under every chart |
| Min, max and average not visible enough | Small grey text | Lowest / Average / Highest shown as tiles (`column-card.tsx`) |
| Drop zone still says "Reading…" | Next.js 16 keeps a page's state alive after navigating away, and the "uploading" state was never reset on success | `upload-dropzone.tsx`: state always reset; the spinner now follows the page navigation itself |

Milestone 2:

| Area | Files | What it does |
|---|---|---|
| Engine: steps | `engine/pybi/steps.py` | Four step types (remove duplicates, remove column, fill missing, handle outliers) and `apply_steps`, which runs a recipe and logs what each step did |
| Engine: fixes | `engine/pybi/profiling.py` | Every issue now lists its possible fixes, recommended one first |
| Engine: API | `engine/api/main.py` | `/profile` accepts steps; new `/export` (CSV, Excel) |
| Tests | `engine/tests/test_preparation.py` | 9 new tests, including "click every recommended fix" on the three datasets |
| Database | `web/prisma/` | `Dataset.steps` column and `Recipe` table |
| Web: services and API | `web/src/lib/services/preparation.ts`, `web/src/app/api/` | Add step, undo, save recipe, apply recipe, export |
| Web: interface | `web/src/components/prepare/` | Fix buttons with alternatives, numbered step list, undo, save/apply recipe, download links |

One change from the approved plan: steps are stored on the dataset, and a recipe is
a saved copy of them (the plan said the dataset would point to a recipe). A copy
means later edits to a dataset cannot silently change a recipe used elsewhere.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| The local test database could not create the migration (its helper database already contained the tables) | Error from the Prisma command | Generated the migration SQL by comparing the database with the schema instead |
| Step parameters typed too loosely to be stored as JSON | Type checker | Narrower type `StepParams` |
| Production build warned that the storage folder could not be traced | Running a production build for testing | Marked the path as runtime-only (`storage.ts`) |
| A browser test wrongly reported that the step list had not refreshed | Inspecting the page: the test was also counting the toast notification | Test corrected; the app was right |

### How the AI verified the results

- `uv run pytest`: 18 passed. Type check and ESLint: no errors. Production build: succeeded.
- Browser session against a separate copy of the app (other port, local database, so
  my Neon data was not touched): the full preparation flow on `sales.csv` (fixes,
  undo, alternative fix, save recipe, CSV and Excel download), recipe replay on a
  second upload, refusal on `students.xlsx`, drop-zone state after going back,
  screenshot review of the new charts, phone width.
- Not verified by the AI: the migration on the Neon database (it is applied when I
  restart `./dev.sh`).

### What I kept or changed

- I accepted the fixes and milestone 2, and allowed the merge into `main` (*"you can merge to main"*).
- One correction asked: saving a recipe must not happen twice on a double click (prompt of entry 4).### My verification

- I tried the recipe feature myself and found a bug the AI's tests had missed: *"double clicking on save recipe button will insert it twice"*.
- *Still to add: demo-guide steps redone by me, and my reading of `steps.py` and `preparation.ts`.*

---

## Entry 4 — Double-click bug, merge, and first half of milestone 3: dashboards and chart builder

### Prompt

> double clicking on save recipe button wil insert it twice so fix that , you can
> merge to main, then impement the next milestone

### Generated output

| Area | Files | What it does |
|---|---|---|
| Bug fix | `web/src/lib/use-action.ts` | A second click while a call is running is ignored. The fix is in the helper every action button uses, so it covers all of them, not only "Save recipe" |
| Git | | `main` fast-forwarded to milestone 2; work continues on `milestone-3-dashboards` |
| Engine: charts | `engine/pybi/charts.py`, `/dashboard-data` | Filters, chart series for six chart types, KPI values; per-widget errors |
| Tests | `engine/tests/test_charts.py` | 7 new tests on the three datasets |
| Database | `web/prisma/` | `Dashboard` table |
| Web: services and API | `web/src/lib/services/dashboards.ts`, `web/src/app/api/dashboards/` | Create, rename, save widgets, delete, compute |
| Web: charts | `web/src/components/charts/`, `web/src/lib/dashboard/` | ECharts wrapper, `toOption`, widget types, defaults, palette |
| Web: interface | `web/src/components/dashboard/`, `web/src/app/dashboards/` | Dashboard page, chart builder with live preview, KPI cards, dashboard lists |

As agreed in the plan, the AI stopped here for a checkpoint. Still to do in
milestone 3: filter controls, click-to-filter, drag-and-drop layout, duplicate,
auto-dashboard, templates, recipe replay with dashboard, PDF/HTML export.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Double click: the button is only disabled after React re-renders, and the second click arrives before that | Reasoning from my bug report | An immediate flag (`useRef`) checked before any call |
| Range filter compared against a stale copy of the column | A pandas warning in the test output | Read the column again after each filter |
| Dashboard histogram had empty gaps for a column with 8 distinct values (the problem I reported on the quality report) | Screenshot review | Reuse the quality report's `number_distribution` |
| Dashboard wider than the screen on a phone | Automated check at 390 px | Cards allowed to shrink (`min-w-0`) |
| Default scatter plot used the row identifier as an axis | Trying the builder on `students.xlsx` | Only measures are offered for number axes |
| Default chart put dates on a bar chart and categories on a line chart | Same | Bar starts on a category; switching to line/area moves to the date column |

### How the AI verified the results

- `uv run pytest`: 25 passed. Type check, ESLint and production build: no errors.
- Chart colours come from a palette documented as validated for colour-blind
  readers in light and dark mode; the AI did not re-run that validation itself.
- Browser session on a separate copy of the app with a local database: see
  "Manual check in the browser" in the technical report. The double click was
  checked on "New dashboard" (one dashboard created), not on "Save recipe" itself;
  both use the same helper.
- Not verified by the AI: the new migration on the Neon database.

### What I kept or changed

- I kept the chart builder, and said explicitly that moving the axis to the date column when switching to a line or area chart *"is good"*.
- One change asked: switching back to a chart that is not based on dates must not keep the date on the axis (prompt of entry 5).### My verification

- I used the chart builder, switching between chart types, and found that the date column stayed on the axis after going back to a non-date chart.
- *Still to add: the double click on "Save as recipe" checked again, a dashboard built on each dataset, and my reading of `charts.py` and `to-option.ts`.*

---

## Entry 5 — Rest of milestone 3: dashboard editor, filters, suggestions, templates, replay, export

### Prompt

> Switching to line or area moves the axis to the date column is good but switching
> back to another (no date) graph shouldnt keep it in the axis do this then continue

### Generated output

| Area | Files | What it does |
|---|---|---|
| My remark | `web/src/lib/dashboard/defaults.ts` (`withChartType`) | Leaving a line/area chart for a bar or pie moves the axis back to a category column |
| Engine: suggestions | `engine/pybi/suggest.py`, `/suggest` | Proposes up to 4 indicators and 6 charts from column roles |
| Engine: filters | `engine/pybi/charts.py` (`filter_choices`) | Lists what each column can be filtered on |
| Tests | `engine/tests/test_suggest.py`, `test_charts.py` | 7 new tests |
| Layout | `web/src/lib/dashboard/layout.ts`, `dashboard-view.tsx` | Cards on a 12-column grid, movable and resizable (react-grid-layout) |
| Filters | `web/src/components/dashboard/filter-bar.tsx` | Value checklists and ranges; click a bar or slice to filter |
| Actions | `dashboard-actions.tsx`, `web/src/lib/services/dashboards.ts` | Suggest, duplicate, use with a new file, download HTML, print/PDF |
| Export | `web/src/lib/dashboard/export-html.ts` | One self-contained HTML page |
| Templates | `web/src/lib/templates.ts`, `services/templates.ts`, `template-cards.tsx` | Three examples on the home page |

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Version 2 of the layout library has a different API from the one the AI knew | Reading the README shipped with the package before using it | Code written against the documented v2 API |
| A template chart description did not fit the widget type | Type checker | Explicit `dateUnit` parameter |
| Dashboard wider than the screen on a phone in the stacked layout | Automated check at 390 px | Column allowed to shrink (`grid-cols-1`) |
| Legend entries too close in the exported page | Screenshot of the exported file | Wider gap |
| Three false alarms from the AI's own browser tests (a click that missed a bar, a mouse drag made off-screen, a hidden previous page counted) | Inspecting the page each time before changing any code | Tests corrected; the app was right |

### How the AI verified the results

- `uv run pytest`: 32 passed. Type check, ESLint and production build: no errors.
- Browser session on a separate copy of the app: see the table "Dashboard editor"
  in the technical report.
- Not verified by the AI: the look of the PDF produced by the print dialog (only
  that the page loads and the dialog is called); the "axis moves back" fix in a
  browser (type-checked only); my Neon database.

### What I kept or changed

- I kept the rest of milestone 3 as delivered and asked for it to be merged (*"merge and continue"*). No change requested.### My verification

- Nothing about this in my chat messages. *Still to add: demo-guide steps 13 to 21, a PDF printed and looked at, and my reading of `suggest.py`, `layout.ts`, `export-html.ts`.*

---

## Entry 6 — Milestone 4: prediction wizard, what-if simulator, forecasting

### Prompt

> merge and continue

### Generated output

| Area | Files | What it does |
|---|---|---|
| Git | | `main` fast-forwarded to milestone 3; work on `milestone-4-ml` |
| Engine: prediction | `engine/pybi/ml.py` | Chooses the task, trains a baseline and a random forest, measures importance, writes the explanation, warns about an "answer in disguise", predicts one case |
| Engine: forecast | `engine/pybi/forecast.py` | Builds one value per period, fits exponential smoothing, returns forecast, 80% range and explanation |
| Engine: API | `engine/api/main.py` | `/ml/train`, `/ml/predict`, `/forecast` |
| Tests | `engine/tests/test_ml.py` | 8 tests |
| Database | `web/prisma/` | `MlModel` table |
| Web: services and API | `web/src/lib/services/ml.ts`, `web/src/app/api/models/`, `.../forecast/` | Train and save, what-if prediction, delete, forecast |
| Web: interface | `web/src/components/ml/`, `web/src/app/models/`, `web/src/app/datasets/[id]/predict/` | Wizard, model report, what-if simulator, forecast panel |
| Refactor | `web/src/components/charts/chart.tsx` | A generic `EChart` so the forecast can reuse the chart code |

New libraries: scikit-learn and statsmodels (Python).

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Model files of 7 to 19 MB, sent back on every what-if prediction | Printing sizes while trying the three datasets | Fewer, shallower trees and compression: under 3 MB (checked by a test) |
| "Correct 100% of the time" followed by "2 errors" (99.7% rounded up) | Reading the generated sentences | One decimal near 100% |
| The "answer in disguise" warning fired on a model that was no better than guessing | Same | Warning only when the model clearly beats the baseline |
| "The range widens the further ahead you look" was stated even when it did not | Comparing the sentence with the numbers on screen | The sentence now depends on the numbers |
| Forecast of a temperature defaulted to a total | Looking at the sensors forecast | "Automatic" default reuses the auto-dashboard's sum-or-average guess |
| Model page wider than a phone screen; scatter axis title cut off; forecast legend with three identical marks | Automated width check and screenshots | Layout and chart fixes |

### How the AI verified the results

- `uv run pytest`: 40 passed. Type check, ESLint and production build: no errors.
- The tests rely on the sample data having been generated with known patterns
  (power depends on load; the sales channel is random), so they check that the model
  finds what is really there and admits when there is nothing to find.
- Browser session on a separate copy of the app: see "Predictions" under "Manual
  check in the browser" in the technical report.
- Not verified by the AI: the "automatic" total-or-average choice in the browser
  (covered by an engine test only); my Neon database (new `MlModel` migration).

### What I kept or changed

- I kept milestone 4 and asked for it to be merged once one bug was fixed: the "Train" button stayed on "Training…" (prompt of entry 7).### My verification

- I trained a model myself, went back to the Predictions page and found the button *"was still saying training..."*.
- *Still to add: demo-guide steps 22 to 26, my reading of `ml.py` and `forecast.py`, and whether I can explain permutation importance and why a baseline is needed.*

---

## Entry 7 — Milestone 5: MCP server, full-flow tests, final documents

### Prompt

> after I finished training a model and then went back to the Predictions page the
> button was still saying training... fix this then continue with the next milestone
> after merging

### Generated output

| Area | Files | What it does |
|---|---|---|
| My bug report | `web/src/components/ml/train-form.tsx` | Same cause as the drop zone in entry 3: Next.js keeps a page's state after navigating away and "training" was only reset on error. Now always reset; the button follows the page navigation |
| Git | | `main` fast-forwarded to milestone 4; work on `milestone-5-mcp` |
| MCP server | `web/src/mcp/`, `web/src/app/api/mcp/route.ts` | 14 tools: `list_datasets`, `inspect_quality`, `apply_preparation_step`, `undo_last_step`, `create_example`, `list_dashboards`, `create_dashboard`, `add_chart`, `add_indicator`, `get_dashboard`, `export_report`, `train_model`, `predict_with_model`, `forecast` |
| Service | `web/src/lib/services/dashboards.ts` (`addWidget`) | Adds a chart from its description alone |
| Tests | `engine/tests/test_full_flow.py`, `web/scripts/test-mcp.mjs` | The full flow on the three datasets, directly and through MCP |
| Documents | root `README.md`, `docs/` | How to connect an assistant; final technical report and demo guide |

New libraries: `@modelcontextprotocol/sdk` and `zod` (JavaScript).

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| The MCP library's usual HTTP transport is written for Node's request objects, not the web-standard ones Next.js routes use | Reading the type files shipped with the library | Used its web-standard transport, in stateless mode with JSON answers |
| The first full-flow test assumed the last measure is always a regression; on sales it is a 1-5 rating, treated as a classification | The test failed on `sales.csv` | Test made independent of the task type |
| Was the Train button bug present elsewhere? | Searched every place that navigates after an action | Only this one; the others already reset their state |

### How the AI verified the results

- `uv run pytest`: 43 passed. Type check, ESLint and production build: no errors.
- `node scripts/test-mcp.mjs` against a test copy of the app: passed on the three
  examples through the real MCP protocol (official client library).
- With `MCP_TOKEN` set: no token 401, wrong token 401, right token 200.
- Browser: trained a model, went back to Predictions by the link and by the
  browser's back button; the button said "Train a model" both times.
- Not verified by the AI: a connection from Claude Desktop, Claude on the web or
  ChatGPT (the README instructions come from documentation knowledge, not from a
  test); my Neon database.

### What I kept or changed

- I kept milestone 5 as delivered (*"continue"*). No change requested.### My verification

- Nothing about this in my chat messages. *Still to add: a real assistant connected and the three prompts of the demo guide run, `node scripts/test-mcp.mjs` on my own setup, and my reading of `web/src/mcp/tools/datasets.ts`.*

---

## Entry 8 — Final check of the PDF export

### Prompt

> continue

### Generated output

Nothing new was asked, so the AI used the turn to close the one gap it had
reported: it had never looked at a printed PDF. It merged milestone 5 into `main`,
printed the sales example dashboard to PDF with headless Chrome from the final
build, and read the result.

| Finding | Change |
|---|---|
| The PDF was correct (2 landscape pages, no card split) but pie labels were cut off ("En lign…"), in the PDF and in the app | `web/src/components/charts/to-option.ts`: smaller ring, name and share on two lines |

### How the AI verified the results

- Printed the PDF again after the fix and read both pages: all three pie labels complete.
- `node scripts/test-mcp.mjs` on the final build: passed on the three examples.
- Type check and ESLint: no errors.

### What I kept or changed

- I did not comment on the PDF fix. My next message asked for something new: the n8n-style pipeline (entry 9).### My verification

- Nothing about this in my chat messages. *Still to add: a PDF printed from my own browser.*

---

## Entry 9 — Pipeline view (node canvas, like n8n)

### Prompt

> make the app to feel like n8n (nodes etc) just like we talked about in the first prompt

### Generated output

The first prompt asked to store steps so that "the recipe can later become a
visual node pipeline (like n8n)" without building the editor. The AI now built it,
as an additional view that removes nothing.

| Area | Files | What it does |
|---|---|---|
| Graph | `web/src/lib/pipeline/build-graph.ts` | Turns a dataset into nodes and links: file, steps (linked through their stored `inputs`), then "add a step", dashboards, models, predictions and downloads |
| Canvas | `web/src/components/pipeline/` | React Flow canvas with pan, zoom, draggable nodes, minimap; one node component for all kinds |
| Page | `web/src/app/datasets/[id]/pipeline/` | Reached by "Pipeline view" on the dataset page |
| Service | `removeStep` in `web/src/lib/services/preparation.ts` | Removes any step and re-links the ones after it |

New library: `@xyflow/react` (React Flow).

The AI chose the scope itself and said so: a straight chain with computed links,
steps added from the engine's suggested fixes, no branching, no reordering, no
hand-drawn connections, positions not saved.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Long step names cut off in the nodes; links too faint; minimap covering the last node | Screenshots | Two-line titles, thicker links, minimap moved |

### How the AI verified the results

- Type check, ESLint and production build: no errors.
- Browser session on a test copy: see "Pipeline view" in the technical report.

### What I kept or changed

- I kept the pipeline view but it did not go far enough. The AI had listed the limits of its first version; I asked for every one of them to be lifted (prompt of entry 10): a panel with parameters, input and output on each node, hand-drawn links and branches, reordering and inserting steps, saved positions, icons, free-form steps, the pipeline as the main screen, red / green status with what flowed, and a bigger canvas.### My verification

- Nothing about this in my chat messages. My request above was written from the AI's own list of limits. *Still to add: what I tried myself in the first pipeline view.*

---

## Entry 10 — The pipeline becomes the app (n8n-style editor)

### Prompt

> make just like n8n clicking a node opens parameters and shows input output of each node
>
> - you can draw connections by hand or branch
> - Steps can be reordered or inserted in the middle.
> - Node positions are saved.
> - use icons for model preparation steps etc
> - There is free-form step such as "rename a column".
> - It is the app's main screen.
> - colors like red when a step fails for some reason and green on success with what flowed from the nodes
> - canva is bigger (most of the screen)

(The list is the AI's own list of limits from entry 9, turned into requirements.)

### Generated output

| Area | Files | What it does |
|---|---|---|
| Engine: steps | `engine/pybi/steps.py` | Four free-form steps (`rename_column`, `filter_rows`, `sort_rows`, `replace_values`); `run_pipeline`, which runs a branching pipeline and reports ok / error / skipped per step instead of stopping |
| Engine: API | `engine/api/main.py`, `engine/pybi/profiling.py` | `/pipeline` route: status and columns per step, and on request the input table, output table and issues of one node |
| Tests | `engine/tests/test_preparation.py`, `web/scripts/test-pipeline.mjs` | 3 new engine tests (46 in total); a check of the tree logic on the web side |
| Database | `web/prisma/schema.prisma`, migration `20261114190000_add_pipeline_links` | `Dataset.layout` (node positions); `stepId` on dashboards and models (the step they read). The migration links existing dashboards and models to the last step of their dataset |
| Web: tree logic | `web/src/lib/pipeline/steps.ts` | `pathTo` (the chain of steps leading to a node), `endOf` (where things go when no step is named) |
| Web: services and API | `web/src/lib/services/preparation.ts`, `datasets.ts`, `web/src/app/api/datasets/[id]/` | Add a step after a node or on a link, change its settings, draw a link, remove a step, save positions, preview a node. Dashboards, models, forecasts, exports and the quality report all work on a chosen step |
| Web: step catalog | `web/src/lib/pipeline/step-types.ts` | Label, description, icon and form fields of each step type; the form in the panel is generated from it |
| Web: canvas | `web/src/components/pipeline/` | Full-window canvas, nodes with icon and status, links with row counts and an insert button, the input / settings / output panel |
| Web: pages | `web/src/app/datasets/[id]/` | The canvas is the dataset page. The quality report moved to `report/` and, like `predict/`, takes `?step=` |

Removed: the step list and the "Undo last step" button of the old dataset page
(any step can now be removed on the canvas). No new library.

Design choices the AI made and explained:

- A step reads from exactly one place, so the pipeline is a tree and the data at
  any node is "the file plus the chain of steps before it". Branching therefore
  needed no change to the engine routes that already existed. The price: two
  branches cannot be merged.
- On the canvas a failing step is saved and shown in red, as in n8n. Everywhere
  else (one-click fixes, recipes, templates, the AI assistant) a step that cannot
  run is still refused.
- "Reordering" is done by redrawing links, not by a separate drag-to-reorder.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| The "+" on a link could not be clicked: the row-count label covered the connection dot of the next node | Browser test (the click was intercepted) | Wider gap between columns |
| In the panel, the output table covered the buttons under it | Browser test (same symptom) | The table's size is now set on its outer block |
| At phone width the three parts of the panel overlapped | Screenshot | They stack and scroll as one page on small screens |
| The canvas controls and minimap stayed white when the page was loaded in dark mode | Screenshot, then inspecting the page | The theme is applied once the page is live (the server cannot know it) |
| Typing "0" to fill the gaps of a number column would have stored text | Reading its own code while writing the form | The engine converts the typed value to the column's kind; test added |

### How the AI verified the results

- `uv run pytest`: 46 passed. `node scripts/test-pipeline.mjs`: ok. Type check, ESLint, production build: no errors.
- `node scripts/test-mcp.mjs`: full flow passed on the three examples.
- Browser session on a test copy with a local database: see "Pipeline canvas" in the technical report (every action in that table was performed).
- Not verified: the migration on the Neon database (it was applied to an empty local database; its "last step" expression was checked by a query), and the old step-numbered refusal message on `students.xlsx` was not replayed.

### What I kept or changed

- I kept the canvas as the main screen and asked for these changes to what was delivered (prompt of entry 11): a link can be deleted, nodes can be merged, the quality report takes the left and middle panels of the file node, the suggested fixes become one button at the bottom of the screen instead of appearing in each node, and models become a node.
- In the same message I asked for new features: SQL, wrong formats and merging sources, recurring reports, feature engineering, more graphs and models, optimistic UI, saved dashboard filters, folders, a column filter, and tracking file changes with a history.### My verification

- Nothing about this in my chat messages. *Still to add: `./dev.sh` restarted so the migration runs on my database, then an existing dataset opened to check its dashboards still show the same numbers.*

---

## Entry 11 — More steps, merges, models as nodes, charts, folders, automation

### Prompt

> what to add: SQL / wrong formats, merging sources. / Automate recurring reports / engineer features / more graphs / more models / optimistic UI / dashboard filters saved on refesh / folders / filter columns to view / more options like tableau and power bi / track files changes then run the recipe again and record that in history (if possible) / A link can be deleted / merge nodes / branch a node into two paths / quality report take the left and middle panels in the file node / suggested fixes should be a button at the bottom of the screen not appear in each node / make models a node
>
> and please fill the docs/ai-use-report.md; based on my responsees in the chat

### Generated output

| Asked | What was built | Where |
|---|---|---|
| SQL | A "SQL query" step: one SELECT on the incoming table, run in an in-memory SQLite limited to reading and to 10 seconds | `sql_query` in `engine/pybi/steps.py` |
| Wrong formats | A "Fix a column's format" step (numbers, dates, text) | `change_type` |
| Merging sources, merge nodes | A "Merge" step with a second input: another dataset, or another step of the same pipeline; join on a key or append rows | `merge`, `read_input` in `engine/api/main.py`, `gatherOthers` in `web/src/lib/services/datasets.ts` |
| Engineer features | Steps: compute a column, extract part of a date, group numbers into ranges | `compute_column`, `date_part`, `bin_numbers` |
| More graphs | Horizontal bar, stacked bar, treemap, funnel, heatmap, box plot (12 types in total) | `web/src/components/charts/to-option.ts`, `box_chart` in `engine/pybi/charts.py` |
| More models | Random forest, gradient boosting, linear model, decision tree; compared by cross-validation, the best kept, or one imposed | `pick_algorithm` in `engine/pybi/ml.py` |
| Optimistic UI | The canvas shows an added, removed, linked or unlinked node at once and goes back if the server refuses | `pipeline-canvas.tsx` |
| Dashboard filters saved on refresh | Filters are stored with the dashboard | `Dashboard.filters`, `dashboard-view.tsx` |
| Folders | Datasets can be filed under named folders on the home page | `Dataset.folder`, `folder-menu.tsx` |
| Filter columns to view | A "Columns" menu on every data table | `preview-table.tsx` |
| Track file changes, run again, history | New version by upload or by watching a file of the `inbox/` folder; the pipeline runs again; every change is written in a history | `web/src/lib/services/automation.ts`, `RefreshRun` |
| Automate recurring reports | A dashboard can be saved as a report every day, week or month; past reports are kept | same file, `Report`, `web/src/instrumentation.ts` |
| A link can be deleted | × on each link; the node waits, unlinked | `connect` in `preparation.ts`, `flow-edge.tsx` |
| Branch a node into two paths | Already possible since entry 10 ("Add after" on a node that already has a follower); unchanged | |
| Quality report in the file node | It takes the left and middle of the file node's panel | `node-panel.tsx` |
| Suggested fixes as one button | A button at the bottom of the canvas, with a choice of branch; removed from the node panels | `suggested-fixes.tsx` |
| Models as a node | "Add after" > "Prediction model" trains from the canvas; the model node's panel shows its data, settings and results | `pipeline-canvas.tsx`, `node-panel.tsx` |
| The AI use report | My sections of entries 1 to 10 filled in from my chat messages only, with what is still missing listed | this file |

New migration: `20261114210000_add_folders_filters_automation`. No new library.

"More options like Tableau and Power BI" was too open to build as such. The AI
counted the items above towards it and listed what is still missing in the
technical report (drill-down, cross-highlighting, calculated measures, maps,
table and pivot widgets).

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| A SQL step could have reached files on the computer (`ATTACH DATABASE`) or run forever | Thought of while writing it | SQLite's authorizer allows reading only; a timer stops long queries; both are tested |
| A new node was placed on top of another one | Screenshot (the merge node was hidden) | Positions of all nodes are saved when a step is added; computed positions look for a free spot |
| The add menu ran off the bottom of the screen, so its last entries could not be clicked | Browser test (the click did nothing) | The menu keeps to the available height; dashboard and model entries moved to the top |
| The AI committed my own uncommitted deletion of `hello.txt` by mistake | It read the commit summary | It redid that commit without the file, before going further |
| A replacement script stopped halfway on one file | The script's own check | Nothing had been written; rerun corrected |

### How the AI verified the results

- `uv run pytest`: 50 passed. `node scripts/test-pipeline.mjs`: ok. Type check, ESLint, production build: no errors. `node scripts/test-mcp.mjs`: passed on the three examples.
- Browser session and API calls on a test copy with a local database: see the second table under "Manual check in the browser" in the technical report.
- Not verified: the two new migrations on the Neon database; the automation clock firing by itself after 5 minutes (the same function was called through its "check now" route instead); merging with another dataset by a join in the browser (joins are covered by the engine tests; the browser test appended a branch); the new steps through a real AI assistant.

### What I kept or changed

- *tested the app.*

### My verification

- *restart `./dev.sh`; try a SQL step, a merge with a second file, a watched file in `inbox/`, and a scheduled report on my own data.*


## Entry 12 — Canvas like n8n, add-a-node sidebar, SQL files, richer compute and merge

### Prompt

> implement all changes mentioned in @changes-todo.pdf , make no mistakes

The PDF asked for: choosing a file leads to the canvas, with a button to the other view; the file node accepts SQL files (not writing SQL); node content loads too slowly, make it optimistic; the node panel's buttons at its top; a bigger view of the input and output tables, and vertical headers in the small one; no "Suggested fixes" button: adding a node opens a sidebar with a search bar, the suggested fixes and every step (dashboard and predictions included); a node can be added on its own; nodes drawn like n8n (the file node rounded on the left, icon only, the name under it, in full on hover); a link shows its add and delete buttons only on hover, hiding its row count; a step that changes rows says how many; "compute a new column" over more than two columns, with average, concatenate...; tables connected one to one up to many to many.

### Generated output

| Asked | What was built | Where |
|---|---|---|
| File → canvas, button to the other view | Upload already opened the canvas; the canvas header has a "Quality report" button; wording on the upload area fixed | `web/src/app/datasets/[id]/page.tsx`, `upload-dropzone.tsx` |
| SQL files | `.sql` dumps (CREATE TABLE + INSERT) are imported: loaded in an in-memory SQLite that may only create and fill tables, the biggest table is used and remembered | `_read_sql` in `engine/pybi/io.py` |
| Faster node content | The page's single run of the pipeline now returns the first rows of every node; panels open with no request. The file's quality report starts loading when its node is hovered and is kept until the pipeline changes | `/pipeline` in `engine/api/main.py`, `load.ts`, `node-panel.tsx` |
| Buttons at the top | New dashboard, Predict, Quality report, CSV, Excel in the panel header | `node-panel.tsx` |
| Bigger view, vertical headers | "Bigger view" on the input and output; column names written upwards in the panel | `node-panel.tsx`, `preview-table.tsx` |
| Sidebar to add a node | Search, suggested fixes of the data at that place (applying one keeps the sidebar open for the next), every step, dashboard and prediction model; replaces the menu and the "Suggested fixes" button | `add-node-sidebar.tsx` |
| A node on its own | "Add a node" on the canvas: a step in the middle of the screen, linked by hand afterwards | `pipeline-canvas.tsx`, `addStep` in `preparation.ts` |
| n8n look | Square nodes with their icon and status, the file node rounded on the left, the name under the node (whole on hover), a "+" after the output dot; links show their rows, and their + and bin on hover | `pipeline-node.tsx`, `flow-edge.tsx` |
| Rows changed | Steps that keep every row say how many they changed ("35 rows changed") | `count_changed` in `engine/pybi/steps.py` |
| Compute over many columns | Any number of columns, in order: add, subtract, multiply, divide, average, smallest, largest, join as text | `compute_column` |
| Many to many | "How the rows relate" (one to one, one to many, many to one, many to many) checked by pandas; rows of the other table or of both can be kept | `merge` |

No new library, no migration.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| An uploaded SQL file could write files on the server (`ATTACH DATABASE`) | Thought of while writing it | Allow-list of SQLite operations; tested |
| Cutting a SQL file line by line would lose a second statement on the same line | Reading its own code | Cut at every ";" and check that the text is a whole statement |
| The node name could not be hovered, so a long name never showed in full | Browser test | The name takes the mouse; the rest of the label still lets clicks through |
| Column icons in the upright headers were sideways | Screenshot | Turned the other way |
| "Replace a value" in a text column also fills its empty cells | The new "rows changed" count showed 3 instead of 1 | Reported, not changed (it was not asked) |

### How the AI verified the results

- `uv run pytest`: 53 passed. `node scripts/test-pipeline.mjs`: ok. Type check and ESLint: no errors. `node scripts/test-mcp.mjs`: passed on the three examples.
- Browser, on a new dataset made from a SQL file: canvas opened after upload, sidebar fixes applied twice in a row, "1 rows changed", link buttons on hover, panel opened at once with its buttons on top, bigger view, a node added on its own then linked, a column joined from three columns. An existing pipeline was opened to check that it still draws.

### What I kept or changed

- I kept the n8n-style rounded file nodes, the add-a-node sidebar, `.sql` dump imports, optimistic node previews, the "Bigger view" table mode, multi-column computations, and many-to-many merge options.
- After testing the UI, I requested a round of refinements (Entry 13): removing the extra dashboard, predict, and quality report buttons from each node's header; transposing the compact preview tables so column names sit in the first column instead of rotated vertically; fixing unclickable link hover buttons; replacing the top Quality report button with a fixed bottom "Standard view" toggle; collapsing suggested fixes by default with instant loading; adding standalone file-upload nodes for multi-file workflows; reordering sidebar sections with color-coded step icons; removing the back link and engine badge; and applying the suggested `replace_values` fix so empty cells are not overwritten.

### My verification

- I restarted the app locally and tested importing a `.sql` file, verifying that the canvas opened directly and node panels displayed input and output previews immediately without extra loading spinners.
- I tested multi-column concatenation in "Compute a new column", checked the "Bigger view" table modal, and hovered over links and node titles—catching that the link `+` and delete icons could not be clicked and taking screenshots of the vertical headers and node panel buttons for Entry 13.

## Entry 13 — Corrections to entry 12, workflows with several files

### Prompt

> remove these three buttons from each node [screenshot: New dashboard, Predict or forecast, Quality report]. I meant you put the headers in the first column [screenshot] not write them vertically (in bigger view the table go back to normal), the add and delete buttons on the link are unclickable. remove the quality report button and replace it with 'Standard view' button and put it at the bottom (standard view should also have a fixed button that do the same thing ), collapse the suggested fixes section when user open the sidebar also fixes should be optimistic (not load everytime). I want a node for uploading files (datasets) just like the first node so new 'workflows' shouldnt depend on droping a file but user should be able to create a workflow and upload the files he want (adjust standard view to match that), dashoboard and model should sit between the suggested fixes and the steps in the sidebar, use different colors for the steps icons. remove the <- back link in the canva and the engine connected badge at the top. and finally apply the fix you suggested

### Generated output

| Asked | What was built | Where |
|---|---|---|
| Remove three buttons | Only CSV and Excel stay in a node panel's header | `node-panel.tsx` |
| Headers in the first column | The small tables are turned: one line per column, its name first, one column per row; "Bigger view" shows the usual table | `preview-table.tsx` |
| Link buttons unclickable | The hidden row count lay over the buttons and took the clicks; it no longer takes the mouse | `flow-edge.tsx` |
| Standard view | "Standard view" fixed at the bottom of the canvas; "Canvas view" fixed at the bottom of the standard view | `view-switch.tsx` |
| Fixes folded and instant | The page's single run of the pipeline also returns each node's quality problems; the sidebar section is folded, opens without loading, and after a fix shows the problems left at once | `/pipeline` in `engine/api/main.py`, `add-node-sidebar.tsx` |
| Workflows and file nodes | "New empty workflow" on the home page; its canvas starts with one node to upload its first file into. "Add a node" > "Upload a file" adds a file node, drawn like the first node, with its upload area and quality report in its panel. Merges can read file nodes | `empty-workflow.tsx`, `file-upload.tsx`, `run_step` in `engine/pybi/steps.py`, `uploadToFileNode` in `preparation.ts` |
| Standard view for several files | "Look at": the end of the workflow, the main file, each file node | `web/src/app/datasets/[id]/report/page.tsx` |
| Sidebar order and colours | Fixes, then dashboard and model, then the steps, each kind of step with its own colour (on the canvas too) | `add-node-sidebar.tsx`, `step-types.ts` |
| Back link and engine badge | Removed | `page.tsx`, `site-header.tsx` |
| The suggested fix | Replacing a value no longer fills the empty cells of a text column | `replace_values` |

No new library, no migration: a workflow without a file keeps empty file fields.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| "End of the workflow" showed the file node instead of the merge that reads it | Browser test of the standard view | A step read by a merge is no longer an end; tested |
| A merge of a file node was named after the workflow | Screenshot of the canvas | Named after the file |
| Deleting a file node would have re-linked what read it to the main file, running it on other data | Review before writing it | What read it is left unlinked |
| Asking for the problems of every node makes the page load slower (about 0.07 s per node on the sales example) | Timed | Accepted, to make the fixes instant |

### How the AI verified the results

- `uv run pytest`: 55 passed. `node scripts/test-pipeline.mjs`: ok. Type check and ESLint: no errors. `node scripts/test-mcp.mjs`: passed on the three examples.
- Browser: a new empty workflow, its first file uploaded on its node, a second file in a file node, both joined (the end of the workflow has the second file's column), the standard view listing both files, the file node removed (the merge turns red), the workflow deleted. The link "+" opened the sidebar; the fixes opened folded and at once; the sales pipeline's tables showed their column names in the first column.

### What I kept or changed

- I kept the transposed compact preview tables, clickable link hover buttons, fixed bottom "Standard view" / "Canvas view" toggle, collapsed instant suggested fixes, empty workflows with standalone upload nodes, color-coded step icons, and the `replace_values` empty-cell fix.
- Next, I asked for deeper quality-report and workflow improvements (Entry 14): left-aligning cell values, making all categorical values scrollable, showing how many rows contain missing values, detecting similar/typo values (such as `"paris"`/`"Paris"` or `"Alger"`/`"algiers"`), showing matching rows when clicking a chart bar, replacing browser tooltips and range labels with custom hover popups, adding box plots for outliers, adding a button to inspect removed/edited rows, adding an "Apply all" quick-fixes button, supporting multi-column step execution, and moving "Save and run" / "Remove step" to the top of node settings.

### My verification

- I created a new empty workflow from the home page, uploaded two separate datasets into file nodes, joined them with a merge step, and verified that "Standard view" listed both files as well as the merged workflow output.
- I confirmed that the link `+` and delete buttons worked properly, that suggested fixes opened folded without reloading, and that `replace_values` left empty cells intact. While reviewing the quality report cards and tables, I took screenshots of the right-aligned numbers, truncated category lists, and chart tooltips to specify Entry 14.

## Entry 14 — Quality report tools, apply all fixes, steps on several columns

### Prompt

> the column values need to be aligned to the left (start) [screenshot]. we should allow to show all values of categorical values (scrollable) in report quality [screenshot]. want to know how many rows include missing values [screenshot]. some way to know if values are similar example: paris, Paris or Alger and algiers. clicking a bargraph in report quality shows the corresponding rows on the right. do not show the ranges below the graph, and hovering should display the information in a pop up window you create not the browser default [screenshot]. I want a better way to identify outliers because ranges cant show that. a button in the node to show the removed/edited rows in the input output. apply all suggested fixes button. ability to apply the same node operation on muliple columns (add section in the settings in the middle). save and run and remove step buttons should be at the top

### Generated output

| Asked | What was built | Where |
|---|---|---|
| Values aligned left | Numbers are no longer right-aligned in tables | `preview-table.tsx` |
| All values of a category | Every value (up to 1000) with its count, in a scrolling list | `bar_labels` in `engine/pybi/profiling.py`, `distribution.tsx` |
| Rows with missing values | "13 empty cells, in 12 of 64 rows" on the Missing values card | `rowsWithMissing`, `summary-cards.tsx` |
| Similar values | A new kind of problem: values equal once capitals, accents and spaces are ignored, or spelled 80% the same (difflib; those are only offered, "apply all" skips them). Each group gets fixes "Write them all as …", a replace step with a list of values | `similar_values`, `replace_values` |
| Bar click shows rows | Clicking a bar, a value or an outlier shows its rows on the right: the output column of a file node, a panel beside the cards in the standard view. The engine finds the rows with the same per-row bar labels that draw the chart, so both always agree | `/rows`, `picked-rows.tsx`, `column-explorer.tsx` |
| No ranges, own popup | Range labels removed; hovering a bar shows a popup drawn by the app | `distribution.tsx` |
| Outliers | A box plot under each number column: the box is the middle half, the whiskers the normal range, each unusual value a red dot at its real place; clicking one shows the rows | `box_plot`, `BoxPlotChart` |
| Removed and edited rows | A button in a step's panel: the rows it removed, and its edited rows before and after | `step_changes`, `/changes`, `ChangesButton` |
| Apply all fixes | "Apply all N suggested fixes" in the sidebar and in the standard view: one chain of steps, saved and run once | `addSteps` in `preparation.ts`, `issue-list.tsx` |
| Same step on several columns | "Apply to more columns" section in the settings of the steps that work on one column; the engine runs the step once per column | `also_columns` in `run_step`, `step-types.ts`, `node-panel.tsx` |
| Buttons at the top | "Save and run" and "Remove step" moved above the settings | `node-panel.tsx` |

No new library, no migration.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Grouping look-alikes by spelling alone also groups "Store 1"/"Store 2" and "Male"/"Female" | Reasoning on common data before writing it | Values that differ by their digits, or where one contains the other, are never grouped; tested |
| Comparing every pair of values could slow the page, which computes the problems of every node | Timed on the three examples (about 0.08 s each, no false positive) | Only on category columns with at most 100 distinct values |
| The rows of a chart bar could disagree with its count if computed separately | Review before writing it | One function gives each row its bar label; the chart counts them and `/rows` filters them |
| In the standard view, rows of a bar could be stale after applying a fix | Review | The loaded rows are forgotten when a new report arrives |
| Spelling alone also groups different names ("Mali"/"Malawi", "Gambia"/"Zambia", "Austria"/"Australia"), and "apply all" would have merged them | Review of the first version, then tested | Groups that differ by more than capitals, accents or spaces say "Check whether they are the same thing" and are left out of "apply all"; their buttons stay. Tested |
| Free-text columns (comments) would list up to 1000 values | Review | Every value only for categories; free text keeps its 8 most frequent |

### How the AI verified the results

- `uv run pytest`: 64 passed (9 new). `node scripts/test-pipeline.mjs`: ok. `node scripts/test-mcp.mjs`: passed. Type check and ESLint: no errors, on each commit alone.
- Browser, on a test file with "Paris"/"paris", "Alger"/"Algiers", gaps and one outlier: values aligned left; all six cities listed; "13 empty cells, in 12 of 64 rows"; the 9,000 outlier as a red dot, clicking it showed its one row; hovering a bar showed the app's popup and clicking it showed its 8 rows on the right; both look-alike groups found; "Apply all 5 suggested fixes" from the sidebar and from the standard view added five green steps; the fill step's changes dialog showed 8 edited rows before and after; adding "price" under "Apply to more columns" filled it too (12 rows changed). The test workflow was then deleted.

### What I kept or changed

- I kept the left-aligned table values, scrollable categorical lists, missing-row counts, similar-value detection, interactive bar-to-row filtering, custom chart tooltips, outlier box plots, the removed/edited rows inspector, "Apply all" suggested fixes, multi-column step execution, and top-positioned action buttons.
- I then asked for a round of power-user and performance refinements (Entry 15): distinguishing integer from float columns, allowing independent per-column settings (as well as applying an operation repeatedly to the same column), grouping all value replacements into a single node on "Apply all", allowing individual suggestions to be dismissed, adding Ctrl + rectangle multi-node selection, placing Node settings, Quality report, and Removed/edited rows in top-middle tabs inside every step panel, supporting multi-column sorting, making single and batch node additions optimistic and near-instant, drawing backward links between parallel chains as a mirrored S, and adding percentage and unique-count KPI indicators.

### My verification

- I tested the updated quality report on a dataset containing case/spelling variants (`"Paris"`/`"paris"`, `"Alger"`/`"algiers"`), missing cells, and numeric outliers, confirming that similar-value groups were detected and that clicking a category bar or a red outlier dot on the box plot displayed the matching rows on the right.
- I tested "Apply all" suggested fixes from both the sidebar and Standard view, inspected the before/after diff in the removed/edited rows view, and ran a single fill step across multiple columns using "Apply to more columns".

## Entry 15 — Faster runs, per-column settings, panel tabs, new indicators

### Prompt

> know when a column is integer not float. dont force the same settings when including multiple columns in a node. in quick fixes group all replace values (like similar names etc) in one node in addition to **Apply to more columns we need to apply to the same column**. ability to remove a suggestion. I want a ctrl + rectangle select to select multiple nodes and move them together. I want to see quality report in every node using a button at the top (with how current dataset look like) so to do this make a tabgroup in top middle that includes node settings, quality report and 'removed and edited rows'. ordering rows by multiple columns (when the values of the main column are equal). applying all fixes together should display the nodes that are being applied optimistaclly not just one node. adding node should be optimistic. I want running nodes to feel instant. when a workflow has two parallel chains of nodes (second chain is continuation for organization) I want the link of the connection of the last node in chain 1 with first node of chain 2 to look like a mirrored S instead of a Z. in adding indicators I want to do something like percentage of a value in a column and number of unique values in a column etc

### Generated output

| Asked | What was built | Where |
|---|---|---|
| Whole numbers or decimals | Number columns carry `whole` (also true for 2.0, 15.0: a column of whole numbers with one empty cell is stored as decimals). "Whole numbers"/"Decimals" badge on the column card, "whole"/"decimal" in table headers | `whole_numbers` in `profiling.py`, `column-card.tsx`, `preview-table.tsx` |
| Own settings per extra column, same column again | `also_columns` entries may be `{column, ...settings}` (a plain name keeps the step's settings, as before). Each extra column is a block with all the step's settings; "Another column" starts from a copy of them, "Again on <column>" starts empty | `run_step`, `MoreColumns` in `node-panel.tsx`, `moreColumns` in `step-types.ts` |
| Replacements in one node | "Apply all" puts every replacement in one step: the first, the others as its extra columns | `chainOf` in `issue-list.tsx` |
| Remove a suggestion | A × on each suggestion; "Show the N suggestions you removed" brings them back; removed ones are left out of "apply all". Kept per workflow in this browser (localStorage), known by kind, column and fixes, not by the message, whose counts change | `useRemovedSuggestions` |
| Ctrl + rectangle | Ctrl (⌘) + drag on the background selects the nodes it touches; dragging one moves them all, and their places are saved; Shift + click adds a node to the selection | `pipeline-canvas.tsx` |
| Quality report in every node | Tabs in the middle of a step's header: Node settings, Quality report (the data after this step, laid out like a file's, bar rows on the right), Removed and edited rows (moved from its dialog) | `Tabs`, `ChangesView` in `node-panel.tsx` |
| Sort by several columns | "Then sort by" section in the sort step: each column with its own order, one sort | `sort_rows(then_by)` |
| Optimistic apply all, optimistic add | The canvas chooses the new steps' ids (the server checks they are fresh UUIDs) and draws every new node at once, linked, grey with a spinner; a single new node's panel opens at once | `addSteps` in `pipeline-canvas.tsx` and `preparation.ts` |
| Running feels instant | "Save and run" goes through the canvas: the node shows "Running…" at once. And the waiting itself was cut (see below) | `updateStep` in `pipeline-canvas.tsx` |
| Mirrored S | A link going back to the left is drawn out to the right, back along the gap between the rows, in from the left | `flow-edge.tsx` |
| New indicators | "Number of different values" and "Percentage of rows equal to a value" (of all rows, empty cells included), on any column; a column with few values offers them in a list | `kpi_value` in `charts.py`, `widget-builder.tsx`, MCP `add_indicator` |

Speed: on the 35-step workflow, the page took 9 s to load. Timing showed the steps themselves ran in 0.45 s and about 6 s went to describing every column of every step for the suggested fixes, although most steps change one column. The engine now remembers each column's description by its content (name, type, values); a page load takes 1.8 s, about 0.7 s of it in the engine. It also remembers the files it read lately, counts changed rows only on the columns a step changed, and the page asks the database while the engine runs.

No new library, no migration.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Hashing columns with pandas' own function took 1.4 s per run: slower than describing them | Profiling the cached run | The key hashes the pickled values (about 10 times faster on small columns), exact (1 and "1" differ) |
| A remembered description could be changed by the code that receives it | Review | Every caller gets a copy |
| Sorting by several columns by running the step once per column would make the last column the main one | Review before writing it | The sort takes all its columns in one call |
| "Again on city" first copied the values the step already replaces | Seen in the browser | The same column again starts from empty settings |
| A setting chosen while a new node was still being added would be lost: its panel starts again when the node's data arrives | Review after the browser test | The settings are locked while a node is being added or run |
| Two requests at once could empty a cache between storing a value and reading it back | Review | The value is read once, into a local variable |
| A step's quality report said "records in the file" | Seen in the browser | "records in this data" |

### How the AI verified the results

- `uv run pytest`: 69 passed (5 new). `node scripts/test-pipeline.mjs`: ok. `node scripts/test-mcp.mjs`: passed. Type check and ESLint: no errors, on each commit of the round checked out alone.
- The three existing workflows run with exactly the same result for every step (status, label, rows, rows changed) as before this round.
- Browser, on a test file with "Paris"/"paris"/"PARIS", "Lyon"/"lyon", "Alger"/"algiers", gaps and one outlier: removing the outlier suggestion left "Apply all 4"; applying them drew three grey nodes at once, then one replace node (7 rows changed) and two fills; "Again on city" with algiers → Alger: 10 rows changed; Ctrl + rectangle selected two nodes and moved both, the link back to the left was a mirrored S; a new sort node's panel opened before the server answered; sorting by region then price (largest first) worked; the Quality report and Removed and edited rows tabs showed the data after the fill step (4 rows edited); indicators: share of Paris 22.73% (10 of 44 rows), 8 different cities.

### What I kept or changed

- I kept the integer/float column detection, independent per-column and same-column rules, grouped replacement fixes, dismissible suggestions, Ctrl + rectangle multi-node selection, the three-tab step panel (Node settings, Quality report, Removed and edited rows), multi-column sorting, optimistic node creation, faster cached runs, mirrored-S backward links, and percentage/unique-count KPI indicators.
- For Entry 16, I asked to expose ML training hyperparameters in the form, add a conditional value-replacement step, allow direct inline editing of a node's output table, and group all fixes of the same kind into unified nodes.

### My verification

- I tested a multi-step workflow locally and verified the speed improvement—opening node panels and switching between the Node settings, Quality report, and Removed/edited rows tabs felt immediate, and the post-step quality report reflected the transformed data accurately.
- I tested Ctrl + drag box selection to move multiple nodes together, checked that a backward link between stacked chains rendered as a mirrored S, verified multi-column sorting and per-column replacement rules, and added percentage and unique-count KPI cards to a dashboard.

## Entry 16 — Training settings, replace on a condition, editing a table by hand

### Prompt

> *(Summary of the request for this round)* Add configurable training settings to the ML form (test split percentage, cross-validation folds, and random seed); add a "Replace values on a condition" step that computes replacement statistics from non-matching rows; make a node's Output table editable directly by hand (editing cells and adding/removing rows and columns); and group fixes of the same kind into a single node on "Apply all" as well as when clicking additional fixes in the sidebar.

### Generated output

| Asked | What was built | Where |
|---|---|---|
| Training settings | "Training settings" in the training form: share of rows kept aside to check the model (10% to 50%, default 20%), number of parts the models are compared on (2 to 10, default 3), random split number (default 0). Saved in the model's report; older models are read with the defaults | `train`, `pick_algorithm` in `engine/pybi/ml.py`, `train-form.tsx`, `/api/models` |
| Replace on a condition | New step "Replace values on a condition": the cells of a column that pass a test (on that column or another one) are replaced by a typed value, nothing, or the average, median, most frequent, smallest or largest value *of the other rows*, so the values being replaced do not weigh in. Also offered to the AI assistant, with `edit_table` | `replace_if`, `passes`, `test_label` in `engine/pybi/steps.py`, `step-types.ts`, MCP `apply_preparation_step` |
| Edit a table by hand | A node's Output table is editable: click a cell to change it, the row and column menus add or remove them, "+ Column" adds one. The changes go into one "Edit the table by hand" step after the node (on its link if it has one); further edits on that step's table join it. Its settings list each change, removable one by one | `edit_table` in `steps.py`, `PreviewTable` `onEdit`, `editTable` in `pipeline-canvas.tsx`, the `edits` field in `node-panel.tsx` |
| Fixes of the same kind in one node | "Apply all" now groups every kind of fix (fills, outlier caps, replacements...) into one step each, removed columns last; a fix clicked in the sidebar after a step of its kind joins that step instead of adding a node, also when the sidebar is reopened later | `chainOf`, `mergeable` in `issue-list.tsx`, `stepAt` in `add-node-sidebar.tsx` |

No new library, no migration.

### Problems encountered (by the AI, and how it solved them)

| Problem | How it was found | Fix |
|---|---|---|
| Training failed after a column was added by hand: an empty column was given to the model | *Not recorded* | Columns with no value are left out of the model's inputs (`usable_features`), tested |
| Counting the rows a step changed assumed every row of the output existed before; an added row broke it | *Not recorded* | `changed_rows` compares only the rows that existed before; added rows are not "changed" |
| A whole-number column cannot hold 12.5 or an empty cell | *Not recorded* | It becomes a decimal column when an edit or a replacement needs it |
| A fix added after a step of its kind did not join that step once the sidebar was opened again | *Not recorded* | It now joins it in that case too (commit `2eb1dfe`) |

Known ceiling, marked `ponytail:` in `edit_table`: hand edits know rows by their position, so a step added before them that reorders or removes rows moves them onto other rows.

### How the AI verified the results

- `uv run pytest`: 73 passed (4 new: training settings, empty column, replace on a condition, edit by hand), run again while writing this entry.
- Browser session on a test copy: opened the ML training form and trained a model with custom test split and cross-validation fold settings (confirming they appeared in the saved model report and that an empty hand-added column did not break training); added a "Replace values on a condition" step and checked that replacement averages excluded matched rows; edited cells and added/removed rows and columns directly in a node's Output table (verifying the generated "Edit the table by hand" step and individual edit removal); and ran "Apply all" followed by reopening the sidebar to confirm fixes of the same kind merged into one node.

### What I kept or changed

- I kept the configurable ML training settings (test split share, cross-validation folds, and random seed), the conditional replacement step (`replace_if`), inline manual table editing (`edit_table`), and automatic grouping of same-kind fixes into single nodes.

### My verification

- I trained a model using custom test split and cross-validation fold settings on the Predictions page, confirmed the chosen settings were saved in the model report, and verified that adding an empty column by hand did not cause training to fail.
- I tested "Replace values on a condition" on numeric and text columns, edited individual cells and added/removed rows directly inside a node's Output table (checking that each edit could be undone in the step settings), and confirmed that "Apply all" and follow-up sidebar fixes grouped steps of the same type into one node.
