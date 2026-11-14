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
| The layout is stored inside each widget (`layout: {x, y, w, h}`) | One list describes the whole dashboard. Duplicating, replaying or exporting it needs no second structure to keep in sync. |
| The auto-dashboard reads roles, never names | "Is there a date? which columns are measures? which are small categories?" The same function produces a sensible dashboard for sales, students and sensors. |
| Sum or average is guessed from the column name | Adding up temperatures or grades is meaningless. A short list of name hints (rate, grade, temp, price...) picks the average; it is a heuristic and the user can change it. |
| Replay = import + same steps + copy of the widgets | "Next month's file" goes through the ordinary import, the original dataset's steps are validated on it, and the dashboard is copied. If the steps do not fit, the new dataset is deleted and nothing is kept. |
| Templates use the same functions as a user | A template is a sample file, a list of steps and a list of widgets, created through the normal import, preparation and dashboard services. |
| HTML export is one self-contained file | Numbers are computed once and written into the page, the chart library is pasted inline, and the editor's grid becomes a CSS grid. It opens offline and stays interactive. |
| PDF = the same page with the print dialog | One export to maintain. The page has a fixed width matching a landscape A4 sheet, so screen and paper look the same. |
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
| 4 | Recipe replay: same preparation and same dashboard on a new file | Done | `replayDashboard` in `web/src/lib/services/dashboards.ts` |
| 6 | Auto-dashboard: suggested KPIs and charts | Done | `engine/pybi/suggest.py` |
| 7 | Chart builder: type (bar, line, area, pie, scatter, histogram), axes, grouping, aggregation, date grouping, colour; hover, zoom, click to filter | Done | `engine/pybi/charts.py`, `web/src/components/dashboard/widget-builder.tsx`, `web/src/components/charts` |
| 8 | Dashboard-wide filters and KPI cards | Done | `engine/pybi/charts.py` `apply_filters`, `web/src/components/dashboard/filter-bar.tsx` |
| 9 | Dashboard editor with drag-and-drop layout (move, resize) | Done | `web/src/components/dashboard/dashboard-view.tsx`, `web/src/lib/dashboard/layout.ts` |
| 10 | Save, reload, duplicate dashboards; export as HTML and PDF; prepared data as CSV/Excel | Done | `web/src/lib/services/dashboards.ts`, `web/src/lib/dashboard/export-html.ts` |
| 14 | Templates: sales, student results, sensors and energy | Done | `web/src/lib/templates.ts` |
| 11-13 | ML wizard, what-if, forecasting | Planned (milestone 4) | |
| 15 | MCP server | Planned (milestone 5) | |

## 5. Evidence that it works on different datasets

### Automated tests (`cd engine && uv run pytest`): 32 passed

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

Suggestions (4 tests): on each of the three files the auto-dashboard returns 4
indicators and 4 to 6 charts, and every one of them computes without error; a
temperature is averaged, a quantity summed; a table with only numbers, or only
text, still gets a valid (smaller) suggestion.

### Manual check in the browser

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
| Print or save as PDF | Page opens and calls the print dialog |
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
- The default calculation of a manually added chart is a sum; suggested charts guess sum or average from the column name. Both can be changed in the builder.
- Filters are not saved with the dashboard: they reset when the page is reloaded (exports do use the filters on screen).
- Clicking a chart filters only when its axis is a column with a list of values, not a date or a number range.
- On a phone the cards are stacked and cannot be moved.
- Exported charts use the chart library's default number format, and the PDF goes through the browser's print dialog.
- Templates create example data; to get a dashboard on your own file, use "Suggest a dashboard".
