# PyBI Studio — Technical report

> All fifteen features of the brief are implemented. Screenshot placeholders are left for me to fill in.

## 1. The problem

Business-intelligence tools are powerful but assume training. A teacher, a shop
manager or a technician with a spreadsheet export usually cannot clean it, chart
it or model it without help. PyBI Studio aims to take such a person from a raw
file to a dashboard and a simple prediction, with no code and no configuration,
on any dataset.

## 2. Design choices and why

| Choice | Why |
|---|---|
| Two services: Next.js app + Python engine | The best interface tools are in JavaScript, the best data tools in Python. Each side does what it is good at. |
| The engine is stateless and never touches the database | It can be tested alone, restarted at any time and scaled later. It receives a file plus instructions and returns results. |
| The database stores metadata only | Dataset rows stay in the uploaded file. The database stays small and no table has to be created per dataset. |
| Prepared data is never stored | It is always recomputed as *raw file + steps*. Undo is "drop the last step", replay is "same steps, new file", and the original file is never modified. |
| Steps are plain data: `{id, type, params, inputs}` | They can be stored, replayed, sent by an AI assistant, and drawn as a node pipeline. `inputs` names the step a step reads from, which is what lets the pipeline branch. |
| The engine proposes the fixes | Each quality issue comes with its possible steps, the recommended one first. The interface only draws buttons, so a new kind of fix needs no interface code. |
| A step is validated before it is saved | The web app runs the new list of steps through the engine first. A recipe that does not fit a file is refused with an explanation instead of breaking the dataset. |
| Fill values are computed at run time | "Fill with the median" stores the method, not the number, so a replayed recipe uses the new file's median. |
| A widget is a description, not a picture | A chart is stored as `{chart, x, y, agg, groupBy...}`. The engine computes its numbers on demand, so a dashboard always reflects the current prepared data and can be recomputed on a new file. |
| One engine call per dashboard | `/dashboard-data` receives all widgets and filters at once: the file is read and prepared a single time. |
| A broken widget returns an error, not an exception | If a column disappears (a new recipe, a new file), that card explains why and the rest of the dashboard still works. |
| Filters are applied in the engine, before aggregation | Every chart and KPI is computed on the same filtered rows, so they always agree. |
| ECharts, wrapped in one small component | Hover, zoom and click events are built in. `to-option.ts` is the only file that knows how each chart type is drawn. |
| A fixed, validated colour palette | Eight colours in a fixed order checked for colour-blind readers, with separate light and dark values. The user picks among them; series are never coloured arbitrarily. |
| The layout is stored inside each widget (`layout: {x, y, w, h}`) | One list describes the whole dashboard. Duplicating, replaying or exporting it needs no second structure to keep in sync. |
| The auto-dashboard reads roles, never names | "Is there a date? which columns are measures? which are small categories?" The same function produces a sensible dashboard for sales, students and sensors. |
| Sum or average is guessed from the column name | Adding up temperatures or grades is meaningless. A short list of name hints (rate, grade, temp, price...) picks the average; it is a heuristic and the user can change it. |
| Replay = import + same steps + copy of the widgets | "Next month's file" goes through the ordinary import, the original dataset's steps are validated on it, and the dashboard is copied. If the steps do not fit, the new dataset is deleted and nothing is kept. |
| Templates use the same functions as a user | A template is a sample file, a list of steps and a list of widgets, created through the normal import, preparation and dashboard services. |
| HTML export is one self-contained file | Numbers are computed once and written into the page, the chart library is pasted inline, and the editor's grid becomes a CSS grid. It opens offline and stays interactive. |
| PDF = the same page with the print dialog | One export to maintain. The page has a fixed width matching a landscape A4 sheet, so screen and paper look the same. |
| The user picks only the column to predict | The engine decides the rest: a number with many values is a regression, a few labels a classification; identifiers, free text and dates are refused with a reason. |
| Every model is compared with a naive baseline | "Right 76% of the time" means nothing alone. Next to "always answering the most common value is right 71% of the time" it does. The baseline is the best answer that ignores all columns. |
| Judged on rows the model never saw | By default 80% of the rows to learn, 20% to check, with a fixed seed so results are reproducible. "Training settings" change the share kept aside (10% to 50%), the number of parts the models are compared on (2 to 10) and the seed; the report records the settings used. |
| Four kinds of model compared, the best one kept | Random forest, gradient boosting, linear and decision tree are scored by cross-validation on the learning rows only (`pick_algorithm`), so the final check stays honest. The user can also impose one kind. None needs tuning or scaling. |
| Importance by shuffling a column | "How much worse does the model get if this column is scrambled?" is measured per original column on unseen rows, so it can be stated in one sentence. |
| The explanation is written by the engine | Sentences are built from the metrics in Python, so the interface and (later) an AI assistant show the same wording. |
| A "too good to be true" warning | When one column gives a near-perfect score, it is probably the answer in disguise (pass/fail and the grade it comes from). The app says so and suggests retraining without it. |
| The trained model is a file; the engine stays stateless | The engine returns the model, the web app stores it and sends it back for each what-if prediction. |
| Dates are not used as model inputs | A model cannot be asked "what if" about a date it never saw. Time is handled by the separate forecast. |
| Forecast with exponential smoothing and an 80% range | A standard, explainable method that weights recent periods more, adds a yearly or weekly cycle only when it was seen twice, and gives a range instead of a single falsely precise number. |
| The MCP server is a thin layer over the services | Each tool is a few lines that call the same service functions as the pages. An assistant can do what a user can, no more, and no logic is written twice. |
| MCP tools return facts and sentences, not pictures | An assistant reads numbers and the engine's plain-language explanations, and gives the user links to the pages for the visuals. |
| Tool errors are answers | A wrong id or an impossible step comes back as an explained error the assistant can relay or recover from. |
| Stateless MCP endpoint, optional token | Each request is independent (simple, works on any hosting). `MCP_TOKEN` can lock the endpoint until real accounts exist. |
| The pipeline is a tree, and "the data at a step" is a chain | A step reads from one main place (another step or the file). So the data coming out of any node is the file plus the chain of steps leading to it (`pathTo`), and every existing engine route keeps receiving a straight list. Only the canvas needs the whole tree, through one new route (`/pipeline`). Only a merge step has a second input (another dataset, or a step of the same pipeline), drawn as a second link. |
| A failing step is saved, not refused, on the canvas | Like n8n: the node turns red with the engine's explanation, what comes after it turns grey, and other branches keep working. Refusing would make it impossible to add a step before filling in its settings. One-click fixes, recipes, templates and the AI assistant still use the strict mode, where a step that cannot run is refused. |
| Dashboards and models name the step they read | `stepId` on each ("source" = the raw file). That is what a link to a dashboard node means, and why two dashboards can show two different preparations of the same file. |
| The canvas never owns the truth | Every action is sent to the server, the engine re-runs the pipeline, and the page comes back with fresh nodes. Only positions are kept in the browser between two answers. |
| A recipe is a copy of the steps | Editing a dataset after saving does not silently change a recipe other files rely on. |
| Column roles, not column names | Every feature asks "which columns are dates / measures / categories?" instead of expecting specific names. This is what makes the app generic. |
| One service layer in the web app | Pages, API routes and (later) the MCP server call the same functions in `web/src/lib/services`, so nothing is implemented twice. |
| Own type detection instead of pandas defaults | pandas does not understand `1 234,50`, guesses day/month order per value, and turns the code `00123` into the number 123. |
| Parse threshold of 90% | A column becomes numeric/date if at least 90% of its values parse; the rest are reported as missing instead of one typo keeping the column as text. |
| IQR rule for outliers | Same rule as a box plot; needs no assumption about the distribution. |
| `ownerId` column on every top-level table | Empty today. Adding accounts later means filling it, not redesigning. |

## 3. Architecture

```mermaid
flowchart LR
    B[Browser] --> W
    A[AI assistant] -- MCP --> M
    subgraph W[Next.js app - web/]
        P[Pages and API routes] --> S[Services]
        M[MCP server<br/>/api/mcp] --> S
        S --> D[lib/db]
        S --> F[lib/storage]
        S --> C[lib/engine client]
    end
    D --> N[(PostgreSQL / Neon<br/>metadata only)]
    F --> U[(storage/<br/>uploaded files)]
    C -- file + options --> E
    subgraph E[Python engine - engine/]
        R[FastAPI routes] --> L[pybi library]
    end
    E -- JSON results --> C
```

Import flow: the browser uploads a file to `POST /api/datasets`; the service
validates it, sends it to the engine's `POST /profile`, and only if the engine can
read it stores the file and a `Dataset` row.

Preparation flow: clicking a fix sends `{type, params}` to
`POST /api/datasets/:id/steps`; the service appends the step, asks the engine to
run the whole list on the raw file, and saves it only if that succeeds. The page
then reloads its report, now computed on the prepared data.

### Data model

Defined in `web/prisma/schema.prisma`. Every top-level table also has `ownerId` (empty until accounts exist) and `createdAt`.

| Table | Fields |
|---|---|
| `Dataset` | name, fileName, storageKey, sizeBytes, rowCount, columns (name/type/role), importOptions, steps, layout (node positions on the canvas), folder, watchFile and fileHash (watched inbox file) |
| `RefreshRun` | datasetId (deleted with its dataset), status (updated/failed), rowCount, message: one line of a dataset's "History of changes" |
| `Recipe` | name, steps (a copy, not a link) |
| `Dashboard` | name, datasetId (deleted with its dataset), stepId (the step it reads; "source" = raw file), widgets, filters (kept so a reload shows the same view), reportEvery (day/week/month), updatedAt |
| `Report` | dashboardId (deleted with its dashboard), storageKey: a saved HTML copy of a dashboard |
| `MlModel` | name, datasetId (deleted with its dataset), stepId, target, task, report (metrics, importances, explanation, training settings), storageKey (model file) |

A step: `{ "id": "…", "type": "fill_missing", "params": { "column": "Région", "method": "constant", "value": "Unknown" }, "inputs": ["<id of previous step>"] }`

A widget: `{ "id": "…", "kind": "chart", "title": "Sum of Quantité by Région", "chart": "bar", "x": "Région", "y": "Quantité", "agg": "sum", "groupBy": null, "dateUnit": "auto", "color": 0, "layout": { "x": 0, "y": 0, "w": 6, "h": 6 } }`

## 4. Implemented functions

| # | Feature | Status | Where |
|---|---|---|---|
| 1 | Data import (CSV, Excel, JSON; separators, encodings, date and number formats) | Done | `engine/pybi/io.py` |
| 2 | Data quality report (types, missing, duplicates, outliers, unique counts) | Done | `engine/pybi/profiling.py`, `web/src/components/quality` |
| 5 | Column understanding (date, measure, category, identifier, free text) | Done | `engine/pybi/roles.py` |
| 3 | Data preparation: one-click fixes (at the top of the "add a node" sidebar), and steps the user describes: rename, filter, sort, replace, fix a format, replace values on a condition (by a value, or by the average, median, most frequent, smallest or largest value of the other rows), edit the table by hand (change a cell, add or remove rows and columns, all kept in one step), compute a column from any number of columns (arithmetic, average, min, max, join as text), extract part of a date, group numbers into ranges, SQL query, merge with another dataset or branch (one-to-one to many-to-many, any join kind). Import also reads SQL dumps | Done | `engine/pybi/steps.py`, `web/src/lib/services/preparation.ts`, `web/src/lib/pipeline/step-types.ts` |
| 3+ | Pipeline canvas as the main screen of a dataset: click a node for its input, settings and output (the file node shows its quality report, a model node its results); add a step, a dashboard or a model after any node; insert on a link; draw and delete links; branches and merges; saved positions; green/red status with row counts; optimistic updates | Done (beyond the brief, which asked only for pipeline-ready storage) | `web/src/components/pipeline/`, `web/src/lib/pipeline/`, `run_pipeline` in `engine/pybi/steps.py` |
| 4 | Recipe replay: same preparation and same dashboard on a new file | Done | `replayDashboard` in `web/src/lib/services/dashboards.ts` |
| 6 | Auto-dashboard: suggested KPIs and charts | Done | `engine/pybi/suggest.py` |
| 7 | Chart builder: 12 types (bar, horizontal bar, stacked bar, line, area, pie, treemap, funnel, heatmap, box plot, scatter, histogram), axes, grouping, aggregation, date grouping, colour, live preview | Done | `engine/pybi/charts.py`, `web/src/components/charts/to-option.ts`, `web/src/components/dashboard/widget-builder.tsx` |
| 8 | Dashboard-wide filters (remembered with the dashboard, so a reload shows the same view) and KPI cards | Done | `engine/pybi/charts.py` `apply_filters`, `web/src/components/dashboard/filter-bar.tsx` |
| 9 | Dashboard editor with drag-and-drop layout (move, resize) | Done | `web/src/components/dashboard/dashboard-view.tsx`, `web/src/lib/dashboard/layout.ts` |
| 10 | Save, reload, duplicate dashboards; export as HTML and PDF; prepared data as CSV/Excel | Done | `web/src/lib/services/dashboards.ts`, `web/src/lib/dashboard/export-html.ts` |
| 14 | Templates: sales, student results, sensors and energy | Done | `web/src/lib/templates.ts` |
| 11 | ML wizard: classification or regression chosen automatically; four kinds of model (random forest, gradient boosting, linear, decision tree) compared by cross-validation, or one imposed; training settings (share of rows kept aside, parts compared on, random split); baseline, plain-language report; trained from the canvas or the Predictions page | Done | `engine/pybi/ml.py`, `web/src/components/ml/` |
| 12 | What-if simulator | Done | `engine/pybi/ml.py` `predict`, `web/src/components/ml/what-if.tsx` |
| 13 | Forecasting with an uncertainty range | Done | `engine/pybi/forecast.py`, `web/src/components/ml/forecast-panel.tsx` |
| 15 | MCP server: 14 tools covering datasets, quality, preparation, dashboards, charts, predictions, forecasts and exports | Done | `web/src/mcp/`, `web/src/app/api/mcp/route.ts` |
| + | Folders for datasets; a column picker on every data table | Done | `web/src/components/datasets/folder-menu.tsx`, `web/src/components/quality/preview-table.tsx` |
| + | Data that changes: new version of a file, watched inbox file, history of changes, dashboards saved as reports on a schedule | Done (reports are saved in the app, not emailed) | `web/src/lib/services/automation.ts`, `web/src/instrumentation.ts` |

## 5. Evidence that it works on different datasets

### Automated tests (`cd engine && uv run pytest`): 73 passed

**Full flow** (`engine/tests/test_full_flow.py`), one test per domain, with no
dataset-specific code except the file name: import, quality report, recommended
fix for every issue (ending with 0 duplicates and 0 missing values), suggested
dashboard of at least 8 widgets computed without error and under a filter, a model
trained on the last measure with a what-if prediction, and a forecast of the first
measure. It passes on `sales.csv`, `students.xlsx` and `sensors.json`.

**Through MCP** (`web/scripts/test-mcp.mjs`, against the running app): for each of
the three examples, an MCP client creates the data, inspects quality, applies and
undoes a step, creates a suggested dashboard, adds a chart and an indicator, reads
the dashboard back with no failing item, trains a model, asks it for a prediction,
forecasts three periods and downloads the export links. Result on the last run:
all three passed (model errors 83%, 60% and 82% smaller than the baseline), and an
unknown dataset id was refused with an explanation.

Detail by feature:

| Dataset | Domain | Format detected | Rows | Roles detected correctly | Issues found |
|---|---|---|---|---|---|
| `sales.csv` | Business | `;`, cp1252, day-first dates, `1 234,50` numbers | 1,215 | 9 of 9 columns | 15 duplicates, missing values in 3 columns, revenue outliers |
| `students.xlsx` | Education | Excel | 406 | identifier, date, categories, measures, free text | 6 duplicates, missing values, impossible study hours |
| `sensors.json` | Engineering | JSON records, ISO timestamps | 3,240 | date, category, 4 measures, status | missing readings, 8 temperature glitches |

Parser edge cases also covered: `1,234.5`, `€ 1.234,00`, `10%`, codes with leading
zeros kept as text, day-first vs month-first dates, tab and pipe separators,
UTF-8 with BOM, unsupported and empty files.

Preparation, on each of the three datasets:

| Test | Result |
|---|---|
| Apply the recommended fix of every issue, like a user clicking down the list | Ends with 0 duplicates and 0 missing values on all three files |
| Run every proposed fix (recommended and alternatives) | All run and produce a label |
| Bad steps (unknown type, missing column, wrong parameters) | Refused with a clear message |
| `/profile` with steps, `/export` as CSV and Excel | 1,215 → 1,200 rows on `sales.csv`; exported files re-read correctly, accents intact |
| Free-form steps (rename, filter with every test, sort, replace, typed constants) | Correct rows and columns; a text value is compared as a number on a number column; bad settings give a clear message |
| A pipeline with two branches, a failing step, a step listed before its parent and a step pointing to a deleted one | ok / error / skipped reported per step; only what follows the failing step is stopped |
| Format fix, computed column, date part, number groups | Correct values; unreadable cells counted in the label; dividing by zero leaves an empty cell |
| SQL step | Result and dates read back correctly; `DROP`, `ATTACH DATABASE`, `PRAGMA` refused; a query that never ends is stopped after 10 seconds |
| Merge (join on a key, inner join, append) and a second file sent to the API | Columns and rows as expected; clear messages for a missing key or an unknown source |
| Box plot | Equal to pandas quantiles on `sales.csv` |
| Model comparison | Four kinds scored, the kept one has the best score; an imposed kind is not compared |
| `/pipeline` with preview | Per-step status and columns; input and output tables of the last step; issues with their fixes |
| Replace on a condition | Ages under 18 replaced by the average of the others (30, not one dragged down by the replaced values); a test on another column; "no other row" when every row passes |
| Edit the table by hand | Set a cell (a whole-number column becomes decimals for 12.5), remove and add rows and columns, in order; the edited row counted as changed; a missing row or column, or text in a number column, refused with a clear message |

Charts: bar totals compared with a plain pandas `groupby` on `sales.csv`;
monthly line in time order with 24 points; one series per machine on
`sensors.json` (45 days x 3 machines); scatter, histogram and KPI on
`students.xlsx`; value, range and date filters; a dashboard with a deleted
column and a text column used as a value returns two explained errors and one
correct KPI.

Suggestions: on each of the three files the auto-dashboard returns 4
indicators and 4 to 6 charts, and every one of them computes without error; a
temperature is averaged, a quantity summed; a table with only numbers, or only
text, still gets a valid (smaller) suggestion.

Machine learning. The sample data was generated with known patterns, so the tests check that the model finds them:

| Dataset | Prediction | Result |
|---|---|---|
| `sensors.json` | `power_kw` (regression) | Error 85% smaller than the baseline; `load_percent` found as the main factor, as generated; what-if with more load predicts more power |
| `students.xlsx` | `result` with all columns | 100% correct, and the "answer in disguise" warning names `final_grade` |
| `students.xlsx` | `result` without the grade | Better than the baseline but below 100%; a strong profile predicts "pass", a weak one "fail" |
| `sales.csv` | `Canal` (generated at random) | No better than the baseline, and the explanation says so |
| `sales.csv` | `Chiffre d'affaires` | Same metrics on two trainings (reproducible); model file under 3 MB |
| `students.xlsx` | `result` with training settings | 40% kept aside gives more check rows, the settings are in the report; 90% is refused |
| `students.xlsx` | `result` with an empty column added | The empty column is not used to learn |

Forecasts: monthly on `sales.csv` (24 months of history, 6 ahead, yearly cycle
detected), daily on `sensors.json`; the range always contains the forecast and
never narrows with distance; a text column, a non-date column and a 5-day history
are refused with an explanation.

### Manual check in the browser

Predictions (on the test copy): on `students.xlsx`, predicting `result` showed the
warning; retraining without `final_grade` gave 76% against 71% for the naive guess,
with the table of right and wrong answers. In the what-if simulator, the weakest
profile gave "fail" (86%) and the strongest "pass" (98%). Predicting `power_kw` on
`sensors.json` went from 6.45 to 10.93 when the load slider was pushed to its
maximum. The forecast of revenue on the cleaned sales data drew the history, a
dashed forecast and its range. Deleting the datasets removed their model files.

- *Screenshot placeholder: model report (regression) with the what-if simulator*
- *Screenshot placeholder: model report (classification) with the warning*
- *Screenshot placeholder: forecast with its range*

Dashboard editor (all on a separate test copy of the app):

| Check | Result |
|---|---|
| Templates: sales, students, sensors | Each created a cleaned dataset and an 8-widget dashboard with no error card (1,200 / 400 / 3,240 rows) |
| "Suggest a dashboard" on `students.xlsx` and `sensors.json` | 10 widgets each, no error card |
| Click a bar of "revenue by region" | Filter "Région: Ouest" added, 239 of 1,200 rows, every card recomputed |
| Date filter from 2024-01-01 | 613 of 1,200 rows |
| Drag a card, resize a card, reload | Position and size kept |
| Duplicate | Copy with the same widgets and layout |
| "Use with a new file" with a second `sales.csv` | New dataset with the same 5 steps and the same dashboard |
| "Use with a new file" with `students.xlsx` | Refused (*Step 2 needs the column "Région"*), no dataset left behind |
| Download as HTML (with a date filter) | One file of about 1 MB, opens from disk, 4 interactive charts and 4 indicators, filter named in the subtitle |
| Print or save as PDF | Printed with headless Chrome from the final build: 2 landscape A4 pages, no card cut in half, all labels readable |
| Phone width (390 px) | Cards stacked, no horizontal scroll |

- *Screenshot placeholder: template dashboard with filters*
- *Screenshot placeholder: exported HTML page*

Dashboards: on `sales.csv`, a dashboard with five charts (bar, grouped monthly
line, pie, scatter, histogram) and two indicators was built through the chart
builder, renamed, reloaded (everything persisted), edited (axis, colour, title)
and one chart deleted. On `students.xlsx` and `sensors.json`, the default chart
and indicator worked without choosing anything. Checked in dark mode and at phone
width. Deleting a dataset removed its dashboards.

- *Screenshot placeholder: chart builder with live preview*
- *Screenshot placeholder: sales dashboard, light and dark*

Preparation on `sales.csv`: five clicks on the recommended fixes took the report
from 5 issues to "No quality problems found" (1,215 → 1,200 rows). Undo restored
the last issue; an alternative fix ("Remove those rows") gave 1,057 rows. The steps
were saved as a recipe and applied to a second upload of the file (same 5 steps,
1,057 rows). Applying it to `students.xlsx` was refused with *Step 2 needs the
column "Région", which this data does not have* and left that dataset unchanged.

Pipeline canvas on the `sales.csv` example (browser session on a test copy, local
database), after it became the main screen:

| Action | Observed |
|---|---|
| Open the dataset | Full-window canvas: file, 5 steps and the dashboard, all green, row counts on the links (1,215 → 1,200) |
| Click a step | Panel with the incoming table, the step's form filled with its saved settings, the outgoing table, the remaining issues with their fix buttons |
| Change a setting, "Save and run" | Node title and output updated |
| "+" on the first link, "Rename a column" | Node inserted, the following nodes moved right. Red ("missing some of its settings") and everything after it grey with "no data" on the links, until the form was filled; then all green and the new column name in the output |
| Drag a link from the file to a later step | That step now reads the raw file (1,215 rows): a second branch |
| Drag a link from a step to its own parent | Refused: "A step cannot read from a step that comes after it." |
| Drag three nodes, reload | Same positions |
| "Add a step after", "Keep some rows" (Région is Nord) | 216 rows out of that branch |
| Drag a link from that step to the dashboard node | The dashboard's input became that branch; the dashboard opened without error |
| Click a fix in a panel | A new step after that node, its panel opened |
| × on a step in the middle | Removed, the next step re-linked, everything still green |
| Quality report, Predict, CSV from a node's panel | Report of 216 rows; the renamed column offered as a prediction target; a CSV of 216 rows |
| Train a model from the other branch | Model node attached to that branch |
| Save as recipe, apply it | Applied (branches included) |
| Rename a column that a later step needs | That step red with *This step needs the column "Région", which this data does not have*, its branch and the dashboard grey, the other branch and the model still green |

Also checked in dark mode and at phone width (the panel stacks its three parts).
Three bugs were found and fixed during this session: link labels covering the
connection dots, the output table covering the panel's buttons, and the canvas
staying light when the page was loaded in dark mode.

Since this change, a refused recipe is explained with *This step needs the
column...* instead of *Step 2 needs the column...*.

- *Screenshot placeholder: pipeline canvas with two branches, and with a failing step in red*
- *Screenshot placeholder: node panel (input, settings, output)*

Second session on the test copy (sales and students examples), for the additions:

| Action | Observed |
|---|---|
| Click the file node | Quality report (summary cards, one card per column) on the left and middle, output table on the right; no fix list in the panel |
| "Columns" under a table, untick Date | "8 of 9 columns" |
| Add "SQL query" after the last step, `SELECT "Région", COUNT(*) ..., SUM(...) FROM data GROUP BY 1` | Green; output has the 3 columns of the query, 6 rows |
| Add "Merge with other data" after the file | Red, "Choose the data to merge with". The list offers the other dataset and every step of this pipeline. With "Remove duplicate rows" and "add its rows": green, 2,415 rows (1,215 + 1,200), a second link drawn to the lower dot |
| × on that second link | Link gone, merge step red again |
| "Suggested fixes" (bottom of the canvas) | A choice of branch (two ends), the issues of the chosen one; applying a fix added a node and the dialog stayed open with what was left |
| "Add after" > "Prediction model", predict revenue | Model trained without leaving the canvas; its node opened with the data on the left, its settings, and on the right its explanation and the four kinds compared (random forest kept, error 90.93 against 100.25, 241.43 and 98.2) |
| "Add after" > "Dashboard" | Dashboard node created, linked to that step, placed without covering another node |
| One chart of each new type on the dashboard | All six drawn, no error |
| Filter on Région = Nord, reload | Still filtered: "213 of 1,200 rows" |
| Home page: move a dataset to a new folder, then another one into it | Section "Sales team" with 1 then 2 datasets |
| Watch `weekly.csv` in the inbox, run the automation twice | First round: file imported (199 rows) and written in the history, one report saved. Second round: nothing to do |
| Upload a `.pdf` as a new version | Refused with an explanation, written in the history, data unchanged |
| "Recurring reports" > "Save one now" | A second report in the list; it opens as a standalone page |
| Delete the datasets | Their stored files, models and report files were removed |

Two bugs were found and fixed in this session: a new node could be placed on
top of another one (computed positions shifted when the pipeline changed
shape), and the add menu ran off the bottom of the screen.
- *Screenshot placeholder: `sales.csv` before fixes (5 issues with fix buttons)*
- *Screenshot placeholder: `sales.csv` after fixes (step list, no issues)*


Each file was uploaded through the interface and its report inspected (light and
dark mode, desktop and phone width).

- *Screenshot placeholder: home page with the three datasets*
- *Screenshot placeholder: quality report of `sales.csv`*
- *Screenshot placeholder: quality report of `students.xlsx`*
- *Screenshot placeholder: quality report of `sensors.json`*

## 6. Known limits

These are the simplifications made on purpose, each findable in the code by searching for `ponytail:`.


- Files up to 50 MB (the file is re-sent to the engine for each analysis).
- Encoding detection tries UTF-8 then Windows-1252 only.
- Date detection covers numeric dates and "31 Jan 2024"-style dates.
- Column roles are heuristics; a manual override is not available yet.
- A step has one main input; only a merge step has a second one. To reorder steps, links are redrawn; there is no drag-to-reorder.
- A merge reads another dataset at the end of its pipeline, or a step of the same pipeline. Its file is sent to the engine again with every request, which doubles the work on large files.
- The SQL step runs in SQLite: its dialect, one table (`data`), one SELECT, 10 seconds at most.
- A step added from the canvas is saved before it is configured, so what follows it (dashboards included) has no data until its settings are filled in.
- A model keeps the data it was trained on: to use another branch, a new model is trained from there.
- Nodes added outside the canvas (by the AI assistant) are placed automatically and can overlap until they are dragged.
- The whole pipeline is re-run on every change and every page load. The engine remembers recently read files and column descriptions, which brought a 35-step workflow from 9 s to 1.8 s per page load (0.7 s of it in the engine); larger files would need the prepared data itself cached.
- There is no free formula step: a computed column is one of the listed operations (arithmetic, average, min, max, join as text) over chosen columns or a number; anything more goes through the SQL step.
- Watched files must be in the app's own `inbox/` folder; the app does not read arbitrary paths or URLs. Changes are looked for every few minutes while the server runs, not instantly. Reports are saved in the app, not emailed.
- Optimistic updates cover the canvas (add, remove, link, unlink); other screens wait for the server.
- Folders are one level deep and apply to datasets only.
- Compared with Power BI or Tableau there is still no drill-down, no cross-highlighting between charts, no calculated measures inside a chart, no map, and no table or pivot widget.
- After capping or removing outliers, the report may flag a few new, milder ones: the "normal range" is recomputed on the cleaned data.
- Saved recipes cannot be renamed or deleted from the interface yet.
- Charts show at most 20 categories (the largest), 8 coloured series and 2,000 scatter points; a pie groups everything after 7 slices as "Other".
- The default calculation of a manually added chart is a sum; suggested charts guess sum or average from the column name. Both can be changed in the builder.
- Clicking a chart filters only when its axis is a column with a list of values, not a date or a number range.
- On a phone the cards are stacked and cannot be moved.
- Exported charts use the chart library's default number format, and the PDF goes through the browser's print dialog (a dashboard taller than one page continues on the next).
- Models: four kinds compared with their default settings, no tuning of each one; the final score comes from a single split (20% kept aside by default), so it can move by a few points on small data or with another seed.
- A hand edit of a table knows rows by their position: if a step before it changes the order or the number of rows, the edit lands on another row.
- "Replace values on a condition" computes the average, median... on the rows that fail the test, at run time; it refuses when no row is left.
- The "answer in disguise" warning only catches the obvious case (one column giving a near-perfect score).
- The what-if simulator shows what the model would answer; it does not prove that changing a value causes the change.
- Forecasts assume the future resembles the past, need at least 12 periods, and ignore other columns.
- No user accounts: everyone who can reach the app shares the same data. `ownerId` columns and the optional `MCP_TOKEN` are the preparation for that, not a substitute.
- The MCP server was verified with the official client library, not with each assistant product.
- There is no MCP tool to upload a file (assistants work on datasets already imported, or on the examples).
- Templates create example data; to get a dashboard on your own file, use "Suggest a dashboard".
