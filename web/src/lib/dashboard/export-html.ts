import { readFile } from "node:fs/promises";
import path from "node:path";
import { toOption } from "@/components/charts/to-option";
import { formatNumber } from "@/lib/format";
import { formatKpi } from "./defaults";
import { GRID } from "./layout";
import type { ChartData, DashboardData, Filter, KpiData, Widget } from "./types";

/** Make text safe to place inside HTML. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

/** A filter in words, e.g. "Région: Nord, Sud" or "Date: 2024-01-01 to 2024-03-31". */
export function describeFilter(filter: Filter): string {
  if ("values" in filter) return `${filter.column}: ${filter.values.join(", ")}`;
  return `${filter.column}: ${filter.min ?? "…"} to ${filter.max ?? "…"}`;
}

/**
 * Build a dashboard as one self-contained HTML file: it opens in any browser,
 * offline, with the same layout and interactive charts (hover, zoom).
 *
 * How: the numbers are computed once and written into the page, the chart
 * library is pasted inline, and a few lines of script draw each chart.
 * With `autoPrint` the page opens the print dialog, which is how "Save as PDF" works.
 */
export async function buildDashboardHtml(input: {
  name: string;
  datasetName: string;
  widgets: Widget[];
  data: DashboardData;
  filters: Filter[];
  autoPrint: boolean;
}): Promise<string> {
  // ponytail: read from node_modules at request time. If the app is ever deployed
  // without node_modules, copy this file into public/ and read it from there.
  const echarts = await readFile(path.join(process.cwd(), "node_modules/echarts/dist/echarts.min.js"), "utf8");

  const charts: { id: string; option: object }[] = [];
  const cards = input.widgets.map((widget) => {
    const result = input.data.results[widget.id];
    const { x, y, w, h } = widget.layout;
    // The editor's grid position becomes a CSS grid position: same layout, no script.
    const place = `grid-column:${x + 1}/span ${w};grid-row:${y + 1}/span ${h}`;
    let body: string;
    if (!result || "error" in result) {
      body = `<p class="note">${escapeHtml(result?.error ?? "No data.")}</p>`;
    } else if (widget.kind === "kpi") {
      const value = (result as KpiData).value;
      body = `<p class="kpi">${formatKpi(widget, value)}</p>`;
    } else {
      // Functions inside the configuration (number formatters) cannot be written
      // as JSON and are dropped: exported charts use ECharts' default number format.
      charts.push({ id: widget.id, option: toOption(widget, result as ChartData, "light") });
      body = `<div class="chart" id="chart-${widget.id}"></div>`;
    }
    return `<article style="${place}"><h2>${escapeHtml(widget.title)}</h2>${body}</article>`;
  });

  const filterLine = input.filters.length ? ` · Filtered on ${input.filters.map(describeFilter).join("; ")}` : "";
  const subtitle = `${input.datasetName} · ${formatNumber(input.data.rows)} of ${formatNumber(input.data.totalRows)} rows${filterLine}`;
  // "<" is written as \u003c so that no text in the data can close the <script> tag.
  const chartsJson = JSON.stringify(charts).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(input.name)}</title>
<style>
  /* A fixed width, so the page looks the same on screen and on a landscape A4 sheet. */
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: system-ui, sans-serif; color: #0b0b0b; background: #f6f6f5; margin: 0; }
  main { width: 1040px; margin: 0 auto; padding: 24px 0; }
  h1 { font-size: 24px; margin: 0; }
  .subtitle { color: #52514e; font-size: 13px; margin: 4px 0 20px; }
  .grid { display: grid; grid-template-columns: repeat(${GRID.cols}, 1fr); grid-auto-rows: ${GRID.rowHeight}px; gap: ${GRID.gap}px; }
  article { background: #fff; border: 1px solid #e7e5e0; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; min-width: 0; break-inside: avoid; }
  h2 { font-size: 14px; font-weight: 600; margin: 0 0 8px; }
  .chart { flex: 1; min-height: 0; }
  .kpi { font-size: 30px; font-weight: 600; margin: 0; }
  .note { color: #52514e; font-size: 13px; }
  @media print { body { background: #fff; } main { padding: 0; } }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(input.name)}</h1>
  <p class="subtitle">${escapeHtml(subtitle)}</p>
  <div class="grid">
${cards.join("\n")}
  </div>
</main>
<script>${echarts}</script>
<script>
  // SVG instead of canvas: it stays sharp when printed.
  for (const chart of ${chartsJson}) {
    echarts.init(document.getElementById("chart-" + chart.id), null, { renderer: "svg" }).setOption({ ...chart.option, animation: false });
  }
  ${input.autoPrint ? "window.print();" : ""}
</script>
</body>
</html>`;
}
