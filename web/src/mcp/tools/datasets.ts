import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { listDatasets } from "@/lib/db/datasets";
import { getDatasetReport } from "@/lib/services/datasets";
import { addStep, undoLastStep } from "@/lib/services/preparation";
import { createFromTemplate } from "@/lib/services/templates";
import { UserError } from "@/lib/errors";
import { TEMPLATES } from "@/lib/templates";
import { answer } from "../result";

/** One setting of a step: a value or a list of values. */
const setting = z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.string())]);

/** A dataset's quality report, trimmed to what an assistant needs (no row preview, no chart bars). */
async function quality(datasetId: string) {
  const result = await getDatasetReport(datasetId);
  if (!result) throw new UserError("This dataset does not exist. Use list_datasets to see the available ones.");
  const { report } = result;
  return {
    rows: report.rows,
    duplicateRows: report.duplicateRows,
    missingPercent: report.missingPercent,
    columns: report.columns.map(({ name, type, role, missing, unique, outliers, stats }) => ({ name, type, role, missing, unique, outliers, stats })),
    issues: report.issues,
    appliedSteps: report.stepLog,
  };
}

/** Tools about datasets: listing, quality, preparation, examples. */
export function registerDatasetTools(server: McpServer, baseUrl: string) {
  server.registerTool(
    "list_datasets",
    { description: "List the datasets imported in PyBI Studio, with their columns (name, type, role). Start here to get dataset ids." },
    () =>
      answer(async () =>
        (await listDatasets()).map(({ id, name, fileName, rowCount, columns }) => ({ id, name, fileName, rowCount, columns, page: `${baseUrl}/datasets/${id}` })),
      ),
  );

  server.registerTool(
    "inspect_quality",
    {
      description:
        "Data quality report of a dataset: rows, duplicates, missing values, outliers per column, and a list of issues. " +
        "Each issue lists `fixes`; pass a fix's `step` to apply_preparation_step to solve it. The first fix is the recommended one.",
      inputSchema: { datasetId: z.string() },
    },
    ({ datasetId }) => answer(() => quality(datasetId)),
  );

  server.registerTool(
    "apply_preparation_step",
    {
      description:
        "Clean a dataset by adding one preparation step, then return the updated quality report. The original file is never modified. " +
        "Types: drop_duplicates {}; drop_column {column}; fill_missing {column, method: median|mean|mode|constant|drop_rows, value?}; " +
        "handle_outliers {column, method: cap|remove, factor: 1.5|3}; rename_column {column, new_name}; " +
        "filter_rows {column, operator: equals|not_equals|greater|less|contains|is_empty|is_not_empty, value?} (keeps the matching rows); " +
        "sort_rows {column, descending?}; replace_values {column, find (a value or a list of values), replace}; replace_if {column, where? (column tested, default column), operator: less|greater|equals|not_equals|contains|is_empty, value?, by: mean|median|mode|min|max|constant|empty (calculations use the rows that fail the test), new_value?}; change_type {column, to: number|date|text}; edit_table {edits: [{action: set_cell|delete_row|add_row|delete_column|add_column, row? (0-based position), column?, value?}]}; " +
        "compute_column {new_name, operator: add|subtract|multiply|divide|average|min|max|concat, columns (list of column names, in order), value? (a number, when one column), separator? (concat)}; " +
        "date_part {column, part: year|quarter|month|month_name|weekday|day|hour}; bin_numbers {column, bins}; " +
        "sql_query {query} (a SELECT on the table named data); merge {dataset (id of another dataset), how: join|append, on?, right_on?, kind?: left|inner|right|outer, relation?: one_to_one|one_to_many|many_to_one|many_to_many}. A step with a column also takes also_columns: more columns to do the same on, each a column name (same settings) or its own settings ({column: 'b', method: 'mean'}, the same column again for another replacement); for sort_rows they are the columns that order rows that are equal so far. Prefer the `step` objects proposed by inspect_quality.",
      inputSchema: {
        datasetId: z.string(),
        type: z.enum(["drop_duplicates", "drop_column", "fill_missing", "handle_outliers", "rename_column", "filter_rows", "sort_rows", "replace_values", "replace_if", "edit_table", "change_type", "compute_column", "date_part", "bin_numbers", "sql_query", "merge"]),
        params: z.record(z.string(), z.union([setting, z.array(z.record(z.string(), setting))])).default({}),
      },
    },
    ({ datasetId, type, params }) =>
      answer(async () => {
        // strict: a step that cannot run is refused, so the assistant hears about it at once.
        await addStep(datasetId, type, params, { strict: true });
        return quality(datasetId);
      }),
  );

  server.registerTool(
    "undo_last_step",
    { description: "Remove the most recent preparation step of a dataset and return the updated quality report.", inputSchema: { datasetId: z.string() } },
    ({ datasetId }) =>
      answer(async () => {
        await undoLastStep(datasetId);
        return quality(datasetId);
      }),
  );

  server.registerTool(
    "create_example",
    {
      description:
        "Create a ready-made example (sample data, cleaning steps and a dashboard). Templates: " +
        TEMPLATES.map((template) => `${template.id} (${template.description})`).join("; "),
      inputSchema: { templateId: z.enum(TEMPLATES.map((template) => template.id) as [string, ...string[]]) },
    },
    ({ templateId }) =>
      answer(async () => {
        const dashboard = await createFromTemplate(templateId);
        return { datasetId: dashboard.datasetId, dashboardId: dashboard.id, page: `${baseUrl}/dashboards/${dashboard.id}` };
      }),
  );
}
