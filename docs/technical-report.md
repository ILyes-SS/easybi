# PyBI Studio — Technical report

> Living document: completed after each milestone. Sections marked *(planned)* describe
> work that is not implemented yet.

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
| Steps are plain data: `{id, type, params, inputs}` | They can be stored, replayed, sent by an AI assistant, and later drawn as a node pipeline (`inputs` already links each step to the one before). |
| The engine proposes the fixes | Each quality issue comes with its possible steps, the recommended one first. The interface only draws buttons, so a new kind of fix needs no interface code. |
| A step is validated before it is saved | The web app runs the new list of steps through the engine first. A recipe that does not fit a file is refused with an explanation instead of breaking the dataset. |
| Fill values are computed at run time | "Fill with the median" stores the method, not the number, so a replayed recipe uses the new file's median. |
| A widget is a description, not a picture | A chart is stored as `{chart, x, y, agg, groupBy...}`. The engine computes its numbers on demand, so a dashboard always reflects the current prepared data and can be recomputed on a new file. |
| One engine call per dashboard | `/dashboard-data` receives all widgets and filters at once: the file is read and prepared a single time. |
| A broken widget returns an error, not an exception | If a column disappears (a new recipe, a new file), that card explains why and the rest of the dashboard still works. |
| Filters are applied in the engine, before aggregation | Every chart and KPI is computed on the same filtered rows, so they always agree. |
| ECharts, wrapped in one small component | Hover, zoom and click events are built in. `to-option.ts` is the only file that knows how each chart type is drawn. |
| A fixed, validated colour palette | Eight colours in a fixed order checked for colour-blind readers, with separate light and dark values. The user picks among them; series are never coloured arbitrarily. |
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
    A[AI assistant<br/>planned] -.MCP.-> W
    subgraph W[Next.js app - web/]
        P[Pages and API routes] --> S[Services]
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

### Data model (so far)

| Table | Fields |
|---|---|
| `Dataset` | name, fileName, storageKey, sizeBytes, rowCount, columns (name/type/role), importOptions, steps, ownerId, createdAt |
| `Recipe` | name, steps, ownerId, createdAt |

A step: `{ "id": "…", "type": "fill_missing", "params": { "column": "Région", "method": "constant", "value": "Unknown" }, "inputs": ["<id of previous step>"] }`

| `Dashboard` | name, datasetId (deleted with its dataset), widgets, ownerId, createdAt, updatedAt |

A widget: `{ "id": "…", "kind": "chart", "title": "Sum of Quantité by Région", "chart": "bar", "x": "Région", "y": "Quantité", "agg": "sum", "groupBy": null, "dateUnit": "auto", "color": 0 }`

*(planned)* `MlModel`.

## 4. Implemented functions

| # | Feature | Status | Where |
|---|---|---|---|
| 1 | Data import (CSV, Excel, JSON; separators, encodings, date and number formats) | Done | `engine/pybi/io.py` |
| 2 | Data quality report (types, missing, duplicates, outliers, unique counts) | Done | `engine/pybi/profiling.py`, `web/src/components/quality` |
| 5 | Column understanding (date, measure, category, identifier, free text) | Done | `engine/pybi/roles.py` |
| 3 | Data preparation: one-click fixes, steps with undo, saved recipes | Done | `engine/pybi/steps.py`, `web/src/lib/services/preparation.ts`, `web/src/components/prepare` |
| 4 | Recipe replay on a new file | Data part done (apply a saved recipe to another dataset); dashboard part planned (milestone 3) | `applyRecipe` in `web/src/lib/services/preparation.ts` |
| 10 | Export prepared data as CSV / Excel | Done (dashboard export planned, milestone 3) | `engine/api/main.py` `/export` |
| 7 | Chart builder: type (bar, line, area, pie, scatter, histogram), axes, grouping, aggregation, date grouping, colour; hover and zoom | Done (click-to-filter planned) | `engine/pybi/charts.py`, `web/src/components/dashboard/widget-builder.tsx`, `web/src/components/charts` |
| 8 | KPI cards | Done. Dashboard-wide filters: computed by the engine and tested; interface planned | `engine/pybi/charts.py` `apply_filters`, `kpi_value` |
| 10 | Save, reload dashboards | Done (saved on every change). Duplicate and PDF/HTML export planned | `web/src/lib/services/dashboards.ts` |
| 6, 9, 14 | Auto-dashboard, drag-and-drop layout, templates | Planned (rest of milestone 3) | |
| 11-13 | ML wizard, what-if, forecasting | Planned (milestone 4) | |
| 15 | MCP server | Planned (milestone 5) | |

## 5. Evidence that it works on different datasets

### Automated tests (`cd engine && uv run pytest`): 25 passed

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

Charts (7 tests): bar totals compared with a plain pandas `groupby` on `sales.csv`;
monthly line in time order with 24 points; one series per machine on
`sensors.json` (45 days x 3 machines); scatter, histogram and KPI on
`students.xlsx`; value, range and date filters; a dashboard with a deleted
column and a text column used as a value returns two explained errors and one
correct KPI.

### Manual check in the browser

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

- *Screenshot placeholder: `sales.csv` before fixes (5 issues with fix buttons)*
- *Screenshot placeholder: `sales.csv` after fixes (step list, no issues)*


Each file was uploaded through the interface and its report inspected (light and
dark mode, desktop and phone width).

- *Screenshot placeholder: home page with the three datasets*
- *Screenshot placeholder: quality report of `sales.csv`*
- *Screenshot placeholder: quality report of `students.xlsx`*
- *Screenshot placeholder: quality report of `sensors.json`*

## 6. Known limits

- Files up to 50 MB (the file is re-sent to the engine for each analysis).
- Encoding detection tries UTF-8 then Windows-1252 only.
- Date detection covers numeric dates and "31 Jan 2024"-style dates.
- Column roles are heuristics; a manual override is not available yet.
- Only the last step can be undone (steps form a chain, each depending on the previous one).
- Fixes exist for the issues the report detects (duplicates, missing values, outliers, empty or constant columns). There is no free-form step such as "rename a column" yet.
- After capping or removing outliers, the report may flag a few new, milder ones: the "normal range" is recomputed on the cleaned data.
- Saved recipes cannot be renamed or deleted from the interface yet.
- Charts show at most 20 categories (the largest), 8 coloured series and 2,000 scatter points; a pie groups everything after 7 slices as "Other".
- The default calculation of a new chart is a sum, which is not meaningful for every measure (a temperature should be averaged); the user changes it in the builder.
