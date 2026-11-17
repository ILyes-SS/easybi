import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { withLayouts } from "@/lib/dashboard/layout";
import type { Filter, Widget, WidgetDraft } from "@/lib/dashboard/types";
import { listDashboards } from "@/lib/db/dashboards";
import { addWidget, computeDashboard, newDashboard, requireDashboard, suggestDashboard } from "@/lib/services/dashboards";
import { answer } from "../result";

const aggregation = z.enum(["sum", "mean", "median", "min", "max", "count"]);
const filters = z
  .array(
    z.union([
      z.object({ column: z.string(), values: z.array(z.string()) }),
      z.object({ column: z.string(), min: z.union([z.string(), z.number()]).optional(), max: z.union([z.string(), z.number()]).optional() }),
    ]),
  )
  .default([])
  .describe('Optional filters, e.g. [{"column":"Region","values":["North"]}] or [{"column":"Date","min":"2024-01-01","max":"2024-03-31"}].');

/** The links a user can open or download for a dashboard and its data. */
function links(baseUrl: string, dashboardId: string, datasetId: string) {
  return {
    page: `${baseUrl}/dashboards/${dashboardId}`,
    htmlDownload: `${baseUrl}/api/dashboards/${dashboardId}/export`,
    printOrPdf: `${baseUrl}/api/dashboards/${dashboardId}/export?print=1`,
    preparedDataCsv: `${baseUrl}/api/datasets/${datasetId}/export?format=csv`,
    preparedDataExcel: `${baseUrl}/api/datasets/${datasetId}/export?format=xlsx`,
  };
}

/** Tools about dashboards: creating them, adding charts and indicators, reading their numbers, exporting. */
export function registerDashboardTools(server: McpServer, baseUrl: string) {
  server.registerTool("list_dashboards", { description: "List the saved dashboards with their dataset." }, () =>
    answer(async () =>
      (await listDashboards()).map((dashboard) => ({
        id: dashboard.id,
        name: dashboard.name,
        datasetId: dashboard.datasetId,
        dataset: dashboard.dataset.name,
        items: (dashboard.widgets as unknown[]).length,
        page: `${baseUrl}/dashboards/${dashboard.id}`,
      })),
    ),
  );

  server.registerTool(
    "create_dashboard",
    {
      description:
        "Create a dashboard on a dataset. With suggest=true (default) it is filled with indicators and charts chosen automatically " +
        "from the column roles; with suggest=false it starts empty, to be filled with add_chart and add_indicator.",
      inputSchema: { datasetId: z.string(), suggest: z.boolean().default(true) },
    },
    ({ datasetId, suggest }) =>
      answer(async () => {
        const dashboard = await newDashboard(datasetId);
        if (suggest) await suggestDashboard(dashboard.id);
        const widgets = (await requireDashboard(dashboard.id)).widgets as Widget[];
        return { dashboardId: dashboard.id, items: widgets.map((widget) => widget.title), ...links(baseUrl, dashboard.id, datasetId) };
      }),
  );

  server.registerTool(
    "add_chart",
    {
      description:
        "Add a chart to a dashboard and return its numbers. bar/pie: compare a measure across a category column (x). " +
        "line/area: follow a measure over a date column (x). scatter: x and y are both number columns. histogram: spread of the number column x. " +
        "`agg` is how `y` is aggregated per x value; with agg=count, y is not needed (it counts rows).",
      inputSchema: {
        dashboardId: z.string(),
        chart: z.enum(["bar", "line", "area", "pie", "scatter", "histogram"]),
        x: z.string().describe("Column on the horizontal axis"),
        y: z.string().nullable().default(null).describe("Number column to aggregate"),
        agg: aggregation.default("sum"),
        groupBy: z.string().nullable().default(null).describe("Optional category column that splits the chart into coloured series"),
        dateUnit: z.enum(["auto", "day", "week", "month", "quarter", "year"]).default("auto"),
        title: z.string().optional(),
      },
    },
    ({ dashboardId, title, ...spec }) =>
      answer(async () => {
        const draft: WidgetDraft = { kind: "chart", color: 0, ...spec };
        const widget = await addWidget(dashboardId, draft, title);
        const data = await computeDashboard(dashboardId, [widget], []);
        return { added: widget.title, data: data.results[widget.id] };
      }),
  );

  server.registerTool(
    "add_indicator",
    {
      description:
        "Add a KPI card (one summary number) to a dashboard and return its value. With agg=count, column is not needed. " +
        "On any column: agg=distinct counts its different values; agg=share gives the percentage of all rows where it equals `value`.",
      inputSchema: {
        dashboardId: z.string(),
        column: z.string().nullable().default(null),
        agg: z.enum([...aggregation.options, "distinct", "share"]).default("sum"),
        value: z.string().nullable().default(null).describe("For agg=share: the value counted"),
        title: z.string().optional(),
      },
    },
    ({ dashboardId, column, agg, value, title }) =>
      answer(async () => {
        const widget = await addWidget(dashboardId, { kind: "kpi", column, agg, value }, title);
        const data = await computeDashboard(dashboardId, [widget], []);
        return { added: widget.title, data: data.results[widget.id] };
      }),
  );

  server.registerTool(
    "get_dashboard",
    {
      description:
        "Read a dashboard: every indicator and chart with its current numbers, optionally under filters. " +
        "Use it to answer questions about the data (totals, trends, comparisons).",
      inputSchema: { dashboardId: z.string(), filters },
    },
    ({ dashboardId, filters }) =>
      answer(async () => {
        const dashboard = await requireDashboard(dashboardId);
        const widgets = withLayouts(dashboard.widgets as Widget[]);
        const data = await computeDashboard(dashboardId, widgets, filters as Filter[]);
        return {
          name: dashboard.name,
          dataset: dashboard.dataset.name,
          rows: data.rows,
          totalRows: data.totalRows,
          items: widgets.map((widget) => ({ title: widget.title, kind: widget.kind, data: data.results[widget.id] })),
          filterableColumns: data.filterChoices,
        };
      }),
  );

  server.registerTool(
    "export_report",
    {
      description:
        "Get the links to export a dashboard: a standalone HTML file, a print/PDF page, and the prepared data as CSV or Excel. " +
        "Give these links to the user; they open in a browser.",
      inputSchema: { dashboardId: z.string() },
    },
    ({ dashboardId }) =>
      answer(async () => {
        const dashboard = await requireDashboard(dashboardId);
        return links(baseUrl, dashboardId, dashboard.datasetId);
      }),
  );
}
