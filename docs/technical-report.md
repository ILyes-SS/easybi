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
| Prepared data is never stored | It is always recomputed as *raw file + recipe steps*. This makes undo and "replay on next month's file" trivial. *(planned, milestone 2)* |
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

### Data model (so far)

| Table | Fields |
|---|---|
| `Dataset` | name, fileName, storageKey, sizeBytes, rowCount, columns (name/type/role), importOptions, ownerId, createdAt |

*(planned)* `Recipe`, `Dashboard`, `MlModel`.

## 4. Implemented functions

| # | Feature | Status | Where |
|---|---|---|---|
| 1 | Data import (CSV, Excel, JSON; separators, encodings, date and number formats) | Done | `engine/pybi/io.py` |
| 2 | Data quality report (types, missing, duplicates, outliers, unique counts) | Done | `engine/pybi/profiling.py`, `web/src/components/quality` |
| 5 | Column understanding (date, measure, category, identifier, free text) | Done | `engine/pybi/roles.py` |
| 3, 4 | Preparation steps, undo, recipes, replay | Planned (milestone 2-3) | |
| 6-10, 14 | Dashboards, charts, filters, export, templates | Planned (milestone 3) | |
| 11-13 | ML wizard, what-if, forecasting | Planned (milestone 4) | |
| 15 | MCP server | Planned (milestone 5) | |

## 5. Evidence that it works on different datasets

### Automated tests (`cd engine && uv run pytest`): 9 passed

| Dataset | Domain | Format detected | Rows | Roles detected correctly | Issues found |
|---|---|---|---|---|---|
| `sales.csv` | Business | `;`, cp1252, day-first dates, `1 234,50` numbers | 1,215 | 9 of 9 columns | 15 duplicates, missing values in 3 columns, revenue outliers |
| `students.xlsx` | Education | Excel | 406 | identifier, date, categories, measures, free text | 6 duplicates, missing values, impossible study hours |
| `sensors.json` | Engineering | JSON records, ISO timestamps | 3,240 | date, category, 4 measures, status | missing readings, 8 temperature glitches |

Parser edge cases also covered: `1,234.5`, `€ 1.234,00`, `10%`, codes with leading
zeros kept as text, day-first vs month-first dates, tab and pipe separators,
UTF-8 with BOM, unsupported and empty files.

### Manual check in the browser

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
