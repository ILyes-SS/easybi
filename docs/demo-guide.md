# PyBI Studio — Demo guide

> Covers the whole application. About 12 minutes at a calm pace; steps 16 to 21 can be shortened if time is tight.

## Before the demo

1. `./dev.sh`, then open http://localhost:3000. The header must say "Engine connected".
2. Connect the assistant beforehand (see the root README) and check it lists the PyBI tools. Have `cd web && node scripts/test-mcp.mjs` ready as a fallback proof.
3. Delete old datasets so the list starts empty.
4. Keep the `datasets/` folder open in a file explorer, ready to drag from.

## Script

| Step | Do | Say |
|---|---|---|
| 1 | Open `datasets/sales.csv` in a text editor | "A typical French export: semicolons, `1 234,50`, `dd/mm/yyyy`, accents. Excel-style tools often choke on this." |
| 2 | Drag `sales.csv` onto the drop zone | "No options to choose. The engine detects separator, encoding, number and date formats." |
| 3 | You land on the pipeline: one node, the file. Click it | "Every dataset is a pipeline, like n8n. A node shows what comes in, its settings, and what goes out. Here the output is the raw file, with the problems found in it: 15 duplicate rows, missing regions, unusual revenue values." |
| 4 | Click "Standard view" at the bottom of the canvas. Show the summary cards and the column cards | "Each column gets a role: date, measure, category, identifier. The rest of the app relies on roles, never on column names." |
| 5 | Hover a histogram bar; point at Lowest / Average / Highest. Then "Canvas view" at the bottom | "Outliers are gathered in the last bar, otherwise four data-entry errors would flatten the whole chart." |
| 6 | Click the file node, then "Remove duplicates"; in the panel that opens, click the next recommended fix, and so on | "One click per problem. Each fix becomes a node. Its panel shows 1,215 rows in, 1,200 out, and what is still wrong." |
| 7 | Open the arrow next to a fix | "The engine recommends one fix and offers alternatives: median, average, or remove the rows." |
| 8 | Close the panel. Point at the green borders and the row counts on the links. Remove a step with its × | "Green means it ran. The original file is never modified: the data at any node is the file plus the steps before it, so removing a step loses nothing." |
| 8b | Hover a node, its "+", search "keep", "Keep some rows": Région is Nord, "Save and run" | "A step I describe myself, not a suggested fix. It starts red because it has no settings yet, and says so." |
| 8c | Drag from the right dot of an earlier node to the left dot of the filter node; drag nodes apart | "Links are drawn by hand. This step now reads from another one: the pipeline has two branches. Positions are saved." |
| 8d | Use the "+" on a link to insert "Rename a column", and rename a column that a later step uses | "Red, with the reason: the next step needs a column that no longer exists. What follows is grey, the other branch still works. Fix the name and it is green again." |
| 8e | "+" > "SQL query": `SELECT "Région", SUM(Quantité) AS total FROM data GROUP BY 1` | "For people who know SQL, any reshaping in one step. It can only read: the engine refuses anything else." |
| 8f | "+" > "Merge with other data", pick another dataset or a step of this pipeline, "How the rows relate": many to many; hover the second link and delete it with its bin | "Two sources become one table: rows added underneath, or columns matched on a key, one-to-one up to many-to-many. A merge step has two inputs." |
| 8g | "+" on the last node: open "Suggested fixes" at the top of the sidebar; apply two | "The quality problems of the data at that node, in one place. Each fix adds a step and the next one goes after it." |
| 8g2 | "+" on the file node (a new branch, before the outlier fix) > "Replace values on a condition": Chiffre d'affaires is greater than 10000, replace with the average of the other rows | "A fix I write as a rule. The two data-entry errors become 605.79, the average of the rows that do not pass the test; the errors themselves would have pulled it to 668." |
| 8g3 | In a node's Output table, click a cell and change it; open a row's menu and remove it | "Hand edits are steps too: they go into one 'Edit the table by hand' node, listed and removable one by one. The file is still untouched." |
| 8h | "+" > "Prediction model" | "A model is a node too: data in, what it learned out. Four kinds of model were compared and the best one kept." |
| 9 | "Save as recipe", name it | "The whole pipeline is now reusable." |
| 10 | Upload `sales.csv` again (as "next month"), "Apply a recipe" | "Same cleaning in one click. The median is recomputed on the new file." |
| 11 | On `students.xlsx`, apply the sales recipe | "It is refused with an explanation, and nothing is changed." |
| 12 | In a node's panel, click CSV or Excel | "The data can leave the app at any node." |
| 13 | In the last node's panel, click "New dashboard", then "Add a chart" | "A sensible chart is proposed straight away: the first measure by the first category. The preview is computed by the Python engine on every change." |
| 14 | Switch to Line: the axis moves to the date. Choose "Group dates by: month", "Split by colour: Catégorie" | "Type, axes, calculation, grouping and colour are all choices, not code. Hover for values; long axes can be zoomed." |
| 15 | Save; add a pie, a histogram and two indicators | "Every change is saved immediately. Reload the page: it is all still there." |
| 16 | Drag a card by its title bar, resize another from its corner, reload | "The layout is part of the dashboard and is saved like everything else." |
| 17 | Click the "Ouest" bar; then "Add a filter" on Date | "Filters apply to every card at once, because Python filters the rows before computing anything. Click the bar again to remove it." |
| 18 | "…" menu: Download as HTML, open the file | "One file, works offline, still interactive." Then "Print or save as PDF". |
| 19 | "…" menu: "Use with a new file…", choose `sales.csv` again | "Next month's export: same cleaning, same dashboard, new numbers." |
| 20 | Home page: click the "Sensors and energy" example | "A template is sample data, cleaning steps and a dashboard, created through the same functions a user would use." |
| 21 | On `students.xlsx`: New dashboard, "Suggest a dashboard" | "No template needed for your own file: the app proposes charts from the column roles. Note it averages grades instead of adding them up." |
| 22 | Students dataset: click the last node, "Predict or forecast", predict `result`, Train | "I only chose what to predict. The app chose classification, and... 100%? It warns me: `final_grade` is the answer in disguise." |
| 23 | Go back, untick `final_grade`, open "Training settings" to show the share kept aside, then train again | "An honest model: 76% correct, against 71% for always answering 'pass'. Here are its mistakes and what matters most." |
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
| How does removing or undoing a step work? | `web/src/lib/services/preparation.ts` → `removeStep` (`undoLastStep`, used by the AI assistant, removes the step at the end) |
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
| How is a SQL query kept from doing harm? | `engine/pybi/steps.py` → `sql_query` and `only_reading` |
| How does a merge get its second table? | `gatherOthers` in `web/src/lib/services/datasets.ts` → `read_input` in `engine/api/main.py` → `run_step` |
| How are several kinds of model compared? | `engine/pybi/ml.py` → `pick_algorithm` |
| What makes the canvas react before the server answers? | `guess` and `send` in `web/src/components/pipeline/pipeline-canvas.tsx` |
| How is a changed file noticed? | `web/src/lib/services/automation.ts` → `importChangedFiles` (a fingerprint of the content), started by `web/src/instrumentation.ts` |
| How is a new chart type drawn? | `web/src/components/charts/to-option.ts` (one block per type) |
| How do steps become a node graph? | `web/src/lib/pipeline/build-graph.ts` → `buildGraph` |
| How does a branch work? | `web/src/lib/pipeline/steps.ts` → `pathTo` (the chain leading to a step), used by `engineInput` in `web/src/lib/services/datasets.ts` |
| Who decides green or red? | `engine/pybi/steps.py` → `run_pipeline` (called by the `/pipeline` route) |
| What happens when I draw a link? | `connect` in `web/src/components/pipeline/pipeline-canvas.tsx` → `connect` in `web/src/lib/services/preparation.ts` |
| Where does the panel get its tables? | `web/src/components/pipeline/node-panel.tsx` → `/api/datasets/[id]/preview` → `previewNode` |
| Where are node positions saved? | `savePositions` in `pipeline-canvas.tsx` → `saveLayout` in `preparation.ts` (the `layout` column of `Dataset`) |
| How is a step removed from the middle? | `web/src/lib/services/preparation.ts` → `removeStep` |
| How does "replace on a condition" compute its value? | `engine/pybi/steps.py` → `replace_if` (on the rows that fail the test, via `passes`) |
| What happens when I edit a table cell? | `PreviewTable` `onEdit` in `web/src/components/quality/preview-table.tsx` → `editTable` in `pipeline-canvas.tsx` → `edit_table` in `engine/pybi/steps.py` |
| Why do fixes of the same kind make one node? | `chainOf` and `mergeable` in `web/src/components/quality/issue-list.tsx`; the sidebar joins a fix to the step before it (`stepAt` in `add-node-sidebar.tsx`) |
| Where are the training settings checked? | `engine/pybi/ml.py` → `train` (`test_size`, `folds`, `seed`) |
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
| "Change the default recipe name" | `web/src/app/datasets/[id]/page.tsx`: `defaultName` of `SaveRecipeButton` |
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
| "Add another kind of model" | `engine/pybi/ml.py`: one entry in `ALGORITHMS` (name, sentence, regressor, classifier) |
| "Test on 30% instead of 20%" | Live: "Training settings" in the training form. Default: `engine/pybi/ml.py`, `train`: `test_size`, and `testSize` in `web/src/components/ml/train-form.tsx` |
| "Make the range 95% instead of 80%" | `engine/pybi/forecast.py`: `INTERVAL` (and the "8 times out of 10" sentence) |
| "Forecast 12 months ahead by default" | `engine/pybi/forecast.py`: `HORIZON` |
| "Reword an explanation" | `engine/pybi/ml.py` or `forecast.py`: the sentence itself |
| "Add an MCP tool" (e.g. delete a dataset) | `web/src/mcp/tools/datasets.ts`: one `server.registerTool(...)` calling `removeDataset`; update the count in `web/scripts/test-mcp.mjs` |
| "Change what the assistant is told" | `web/src/mcp/server.ts`: `instructions`, or a tool's `description` |
| "Add a new kind of step" (e.g. keep the first N rows) | A function in `engine/pybi/steps.py` listed in `STEP_TYPES`, then its label, icon and form fields in `web/src/lib/pipeline/step-types.ts` |
| "Change a node's colours or icon" | `web/src/components/pipeline/pipeline-node.tsx`: `STATUS_META`, `KIND_META` |
| "Space the nodes differently" | Same file: `COLUMN_WIDTH`, `ROW_HEIGHT` |
| "Change the accent colour" | `web/src/app/globals.css`: `--primary` (light and `.dark`) |
| "Raise the 50 MB limit" | `web/src/lib/services/datasets.ts`: `MAX_SIZE_BYTES` |

The engine reloads on save (`--reload`), and so does the web app.
