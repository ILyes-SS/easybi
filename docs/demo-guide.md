# PyBI Studio — Demo guide

> Covers the whole application. About 12 minutes at a calm pace; steps 16 to 21 can be shortened if time is tight.

## Before the demo

1. `./dev.sh`, then open http://localhost:3000. The header must say "Engine connected".
4. Connect the assistant beforehand (see the root README) and check it lists the PyBI tools. Have `cd web && node scripts/test-mcp.mjs` ready as a fallback proof.
2. Delete old datasets so the list starts empty.
3. Keep the `datasets/` folder open in a file explorer, ready to drag from.

## Script

| Step | Do | Say |
|---|---|---|
| 1 | Open `datasets/sales.csv` in a text editor | "A typical French export: semicolons, `1 234,50`, `dd/mm/yyyy`, accents. Excel-style tools often choke on this." |
| 2 | Drag `sales.csv` onto the drop zone | "No options to choose. The engine detects separator, encoding, number and date formats." |
| 3 | Show the four summary cards and "Things to look at" | "The report is in plain language: 15 duplicate rows, missing regions, unusual revenue values." |
| 4 | Show the column cards | "Each column gets a role: date, measure, category, identifier. The rest of the app relies on roles, never on column names." |
| 5 | Hover a histogram bar; point at Lowest / Average / Highest | "Outliers are gathered in the last bar, otherwise four data-entry errors would flatten the whole chart." |
| 6 | Click "Remove duplicates", then the other recommended fixes | "One click per problem. Each fix becomes a numbered step; the report is recomputed after each one. 1,215 rows become 1,200." |
| 7 | Open the arrow next to a fix | "The engine recommends one fix and offers alternatives: median, average, or remove the rows." |
| 8 | Click "Undo last step" | "The original file is never modified. The clean data is always raw file + steps, so undo just drops a step." |
| 9 | "Save as recipe", name it | "The steps are now reusable." |
| 10 | Upload `sales.csv` again (as "next month"), "Apply a recipe" | "Same cleaning in one click. The median is recomputed on the new file." |
| 11 | On `students.xlsx`, apply the sales recipe | "It is refused with an explanation, and nothing is changed." |
| 12 | Click Download CSV / Excel | "The prepared data can leave the app at any time." |
| 12b | Click "Pipeline view". Add a step from the "+" node, remove one from the middle, drag a node, zoom | "The same steps, drawn as a pipeline like n8n. Each step was stored with the ids of the steps it reads from, so this view needed no change to the data." |
| 13 | On the dataset page, click "New dashboard", then "Add a chart" | "A sensible chart is proposed straight away: the first measure by the first category. The preview is computed by the Python engine on every change." |
| 14 | Switch to Line: the axis moves to the date. Choose "Group dates by: month", "Split by colour: Catégorie" | "Type, axes, calculation, grouping and colour are all choices, not code. Hover for values; long axes can be zoomed." |
| 15 | Save; add a pie, a histogram and two indicators | "Every change is saved immediately. Reload the page: it is all still there." |
| 16 | Drag a card by its title bar, resize another from its corner, reload | "The layout is part of the dashboard and is saved like everything else." |
| 17 | Click the "Ouest" bar; then "Add a filter" on Date | "Filters apply to every card at once, because Python filters the rows before computing anything. Click the bar again to remove it." |
| 18 | "…" menu: Download as HTML, open the file | "One file, works offline, still interactive." Then "Print or save as PDF". |
| 19 | "…" menu: "Use with a new file…", choose `sales.csv` again | "Next month's export: same cleaning, same dashboard, new numbers." |
| 20 | Home page: click the "Sensors and energy" example | "A template is sample data, cleaning steps and a dashboard, created through the same functions a user would use." |
| 21 | On `students.xlsx`: New dashboard, "Suggest a dashboard" | "No template needed for your own file: the app proposes charts from the column roles. Note it averages grades instead of adding them up." |
| 22 | Students dataset: "Open predictions", predict `result`, Train | "I only chose what to predict. The app chose classification, and... 100%? It warns me: `final_grade` is the answer in disguise." |
| 23 | Go back, untick `final_grade`, train again | "An honest model: 76% correct, against 71% for always answering 'pass'. Here are its mistakes and what matters most." |
| 24 | Move the what-if sliders (study hours, previous grade, absences) | "The prediction follows. This shows what the model learned, not a guarantee of cause and effect." |
| 25 | Sensors dataset: predict `power_kw`; push the load slider | "A number this time, so a regression. The error is 85% smaller than guessing the average." |
| 26 | Sales (template) dataset: Forecast `Chiffre d'affaires` | "History, forecast and a range that should contain the real value 8 times out of 10. A range is more honest than one number." |
| 27 | In the AI assistant: "Create the sensors example and tell me which machine uses the most power" | "The assistant is calling the same functions as the interface, through the MCP server. It reads numbers computed by Python, it does not guess them." |
| 28 | "Check the quality of that dataset. Then train a model to predict power_kw and tell me if it is any good." | "It relays the engine's own plain-language explanation, baseline included." |
| 29 | "Give me the link to the dashboard and to a PDF." Open the link | "Everything it did is in the app: same dataset, same dashboard." |
| 30 | Go back, drag `students.xlsx`, then `sensors.json` | "Different domain, different format, same code. Note the free-text comment column and the timestamp." |
| 31 | Toggle dark mode, narrow the window | "Responsive, light and dark." |
| 32 | Drop an unsupported file (e.g. a PDF) | "Errors are written for people, and nothing is stored when a file is unreadable." |

## Key code to explain

| Question | File and function |
|---|---|
| How is `1 234,50` understood? | `engine/pybi/io.py` → `parse_numbers` |
| How is day/month order decided? | `engine/pybi/io.py` → `parse_dates` |
| How does a column become a number or date? | `engine/pybi/io.py` → `convert_column` (90% rule) |
| How is a role chosen? | `engine/pybi/roles.py` → `detect_role` |
| What is an outlier? | `engine/pybi/profiling.py` → `find_outliers` (IQR rule) |
| Where are issues worded? | `engine/pybi/profiling.py` → `find_issues` |
| What is a step and how is a recipe run? | `engine/pybi/steps.py` → `apply_steps` and `STEP_TYPES` |
| Who decides which fixes are offered? | `engine/pybi/profiling.py` → `find_issues`, `missing_value_fixes` |
| How does a chart avoid being flattened by outliers? | `engine/pybi/profiling.py` → `number_distribution` |
| What happens when I click a fix? | `web/src/components/prepare/fix-button.tsx` → `web/src/app/api/datasets/[id]/steps/route.ts` → `addStep` in `web/src/lib/services/preparation.ts` |
| Why can a bad recipe not break a dataset? | `web/src/lib/services/preparation.ts` → `saveSteps` |
| How does undo work? | `web/src/lib/services/preparation.ts` → `undoLastStep` |
| How are a chart's numbers computed? | `engine/pybi/charts.py` → `grouped_chart` (one `groupby`, or a `pivot_table` when split by colour) |
| How do filters work? | `engine/pybi/charts.py` → `apply_filters` |
| Why does one broken chart not break the dashboard? | `engine/pybi/charts.py` → `widget_data` |
| How does a description become a drawing? | `web/src/components/charts/to-option.ts` → `toOption` |
| What is stored for a chart? | `web/src/lib/dashboard/types.ts` → `ChartWidget` |
| How is the first chart chosen for any dataset? | `web/src/lib/dashboard/defaults.ts` → `defaultChart`, `withChartType` |
| How is a change saved? | `web/src/components/dashboard/dashboard-view.tsx` → `change` |
| How are charts suggested for any dataset? | `engine/pybi/suggest.py` → `suggest_widgets`, `default_aggregation` |
| How does click-to-filter work? | `web/src/components/dashboard/dashboard-view.tsx` → `pick` |
| Where is the layout stored and saved? | `layout` on each widget; `saveLayout` in `dashboard-view.tsx`; `placeNew` in `web/src/lib/dashboard/layout.ts` |
| How does replay on a new file work? | `web/src/lib/services/dashboards.ts` → `replayDashboard` |
| How is the HTML export built? | `web/src/lib/dashboard/export-html.ts` → `buildDashboardHtml` |
| What is a template? | `web/src/lib/templates.ts`; created by `web/src/lib/services/templates.ts` |
| How does the app choose classification or regression? | `engine/pybi/ml.py` → `choose_task` |
| Which columns does the model learn from? | `engine/pybi/ml.py` → `usable_features` |
| How is the model built and what is the baseline? | `engine/pybi/ml.py` → `build_pipeline`, `train` (the `Dummy...` lines) |
| Where do the sentences come from? | `engine/pybi/ml.py` → `train` (the `explanation.append` lines) |
| How is importance measured? | `engine/pybi/ml.py` → `permutation_importance` call in `train` |
| How does what-if work if the engine remembers nothing? | `web/src/lib/services/ml.ts` → `predictCase` sends the stored model file to `engine/pybi/ml.py` → `predict` |
| How is the forecast and its range computed? | `engine/pybi/forecast.py` → `to_series`, `forecast` |
| How is the range drawn? | `web/src/components/ml/forecast-option.ts` |
| What is an MCP tool here? | `web/src/mcp/tools/datasets.ts` → `inspect_quality` (name, description, inputs, a call to a service) |
| How does the assistant know what to do? | Tool descriptions, and `instructions` in `web/src/mcp/server.ts` |
| What happens when a tool fails? | `web/src/mcp/result.ts` → `answer` |
| Where does a request from the assistant arrive? | `web/src/app/api/mcp/route.ts` |
| How do steps become a node graph? | `web/src/lib/pipeline/build-graph.ts` → `buildGraph` |
| How is a step removed from the middle? | `web/src/lib/services/preparation.ts` → `removeStep` |
| What happens on upload? | `web/src/lib/services/datasets.ts` → `importDataset` |
| How does the web app call Python? | `web/src/lib/engine/client.ts` → `profileFile` |

## Quick modifications (if asked live)

| Request | Change |
|---|---|
| "Use 3 x IQR for outliers" | `engine/pybi/profiling.py`, `find_outliers`: change `1.5` |
| "Be stricter before calling a column numeric" | `engine/pybi/io.py`: `MIN_PARSE_RATIO` |
| "Accept another currency symbol" | `engine/pybi/io.py`: `JUNK_IN_NUMBERS` |
| "Show 8 top values instead of 5" | `web/src/components/quality/distribution.tsx`: `slice(0, 5)` (the engine sends up to 8) |
| "Add a new quality warning" | `engine/pybi/profiling.py`, `find_issues`: append a dict; add its icon in `web/src/components/quality/issue-list.tsx` |
| "Add a new kind of step" (e.g. round a column) | `engine/pybi/steps.py`: write a function returning `(df, label)`, add it to `STEP_TYPES` |
| "Offer another fix for missing values" | `engine/pybi/profiling.py`, `missing_value_fixes`: add a `fix(...)` line. No interface change needed |
| "Recommend the average instead of the median" | Same function: swap the order of the two lines (the first fix is the recommended one) |
| "Change the default recipe name" | `web/src/components/prepare/step-list.tsx`: `defaultName` |
| "Add a calculation" (e.g. standard deviation) | `engine/pybi/charts.py`: add `"std"` to `AGGREGATIONS`; `web/src/lib/dashboard/types.ts`: add it to `Aggregation` and `AGGREGATION_LABELS` |
| "Show 10 categories instead of 20" | `engine/pybi/charts.py`: `MAX_CATEGORIES` |
| "Make bars square / lines thicker" | `web/src/components/charts/to-option.ts`: `borderRadius`, `lineStyle.width` |
| "Change a chart colour" | `web/src/lib/dashboard/palette.ts` (keep light and dark in step) |
| "Change the default chart" | `web/src/lib/dashboard/defaults.ts`: `defaultChart` |
| "Average this kind of column instead of summing it" | `engine/pybi/suggest.py`: add a word to `AVERAGED` |
| "Suggest fewer indicators" | `engine/pybi/suggest.py`: `MAX_KPIS` |
| "Make new charts wider / taller" | `web/src/lib/dashboard/layout.ts`: `CHART_SIZE` |
| "Add a chart to a template" | `web/src/lib/templates.ts`: add a `chart(...)` line |
| "Change the look of the exported page" | `web/src/lib/dashboard/export-html.ts`: the `<style>` block |
| "Use another model" (e.g. gradient boosting) | `engine/pybi/ml.py`, `train`: replace `RandomForestRegressor` / `RandomForestClassifier` |
| "Test on 30% instead of 20%" | `engine/pybi/ml.py`, `train`: `test_size` |
| "Make the range 95% instead of 80%" | `engine/pybi/forecast.py`: `INTERVAL` (and the "8 times out of 10" sentence) |
| "Forecast 12 months ahead by default" | `engine/pybi/forecast.py`: `HORIZON` |
| "Reword an explanation" | `engine/pybi/ml.py` or `forecast.py`: the sentence itself |
| "Add an MCP tool" (e.g. delete a dataset) | `web/src/mcp/tools/datasets.ts`: one `server.registerTool(...)` calling `removeDataset`; update the count in `web/scripts/test-mcp.mjs` |
| "Change what the assistant is told" | `web/src/mcp/server.ts`: `instructions`, or a tool's `description` |
| "Add a node to the pipeline's last column" | `web/src/lib/pipeline/build-graph.ts`: add a line to `outputs` |
| "Space the nodes differently" | Same file: `COLUMN_WIDTH`, `ROW_HEIGHT` |
| "Change the accent colour" | `web/src/app/globals.css`: `--primary` (light and `.dark`) |
| "Raise the 50 MB limit" | `web/src/lib/services/datasets.ts`: `MAX_SIZE_BYTES` |

The engine reloads on save (`--reload`), and so does the web app.
