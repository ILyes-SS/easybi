import type { EChartsOption } from "echarts";
import { CHART_INK, SERIES_COLORS } from "@/lib/dashboard/palette";
import type { ChartData, ChartWidget } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const MAX_SLICES = 7; // a pie with more slices than this is unreadable; the rest become "Other"

/**
 * Translate a widget and its numbers into an ECharts configuration.
 * This is the only place that knows how each chart type is drawn.
 */
export function toOption(widget: ChartWidget, data: ChartData, theme: "light" | "dark"): EChartsOption {
  const palette = SERIES_COLORS[theme];
  const ink = CHART_INK[theme];
  const labels = data.x ?? [];
  const allSeries = data.series ?? [];
  // A stacked bar and a heatmap always show several groups, even when the data happens to hold one.
  const multiple = allSeries.length > 1 && widget.chart !== "heatmap";
  const axisStyle = {
    axisLine: { lineStyle: { color: ink.line } },
    axisTick: { show: false },
    axisLabel: { color: ink.text },
    splitLine: { lineStyle: { color: ink.line } },
  };
  const valueAxis = { type: "value" as const, ...axisStyle, axisLabel: { color: ink.text, formatter: (value: number) => compact.format(value) } };
  const base: EChartsOption = {
    // One series takes the colour the user chose; several take the palette in its fixed order.
    color: multiple ? palette : [palette[widget.color % palette.length]],
    textStyle: { color: ink.text, fontFamily: "inherit" },
    animationDuration: 300,
    // A legend only when there is something to tell apart; one series is named by the title.
    legend: multiple ? { top: 0, type: "scroll", icon: "roundRect", itemWidth: 10, itemHeight: 10, itemGap: 16, textStyle: { color: ink.text } } : undefined,
    grid: { left: 4, right: 12, top: multiple ? 36 : 12, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: ink.surface,
      borderColor: ink.line,
      textStyle: { color: theme === "dark" ? "#f0efec" : "#0b0b0b" },
      valueFormatter: (value) => (typeof value === "number" ? formatNumber(value) : "no data"),
    },
  };

  if (widget.chart === "boxplot") {
    return {
      ...base,
      tooltip: {
        ...base.tooltip,
        trigger: "item",
        valueFormatter: undefined,
        // ECharts puts the label's position first, then the five numbers.
        formatter: (point) => {
          const { name, value } = point as unknown as { name: string; value: number[] };
          const [low, q1, median, q3, high] = value.slice(1).map(formatNumber);
          return `<b>${name}</b><br>Highest: ${high}<br>Three quarters are below: ${q3}<br>Middle value: ${median}<br>A quarter is below: ${q1}<br>Lowest: ${low}`;
        },
      },
      xAxis: { type: "category", data: labels, ...axisStyle, splitLine: { show: false }, axisLabel: { color: ink.text, hideOverlap: true } },
      yAxis: { ...valueAxis, scale: true },
      series: [{ type: "boxplot", data: data.boxes ?? [], itemStyle: { color: `${palette[widget.color % palette.length]}33`, borderWidth: 2 } }],
    };
  }

  if (widget.chart === "heatmap") {
    // One cell per (x label, group). Darker = bigger: a single hue, so it also reads in grey.
    const cells = allSeries.flatMap((series, row) => (series.data as (number | null)[]).map((value, column) => [column, row, value ?? "-"]));
    const numbers = cells.map((cell) => cell[2]).filter((value) => typeof value === "number");
    const hue = palette[widget.color % palette.length];
    return {
      ...base,
      legend: undefined,
      grid: { ...base.grid, top: 12, bottom: 48 },
      tooltip: {
        ...base.tooltip,
        trigger: "item",
        formatter: (point) => {
          const [column, row, value] = (point as unknown as { value: [number, number, number | string] }).value;
          return `${labels[column]} · ${allSeries[row].name}<br><b>${typeof value === "number" ? formatNumber(value) : "no data"}</b>`;
        },
      },
      xAxis: { type: "category", data: labels, ...axisStyle, splitLine: { show: false }, axisLabel: { color: ink.text, hideOverlap: true } },
      yAxis: { type: "category", data: allSeries.map((series) => series.name), ...axisStyle, splitLine: { show: false } },
      visualMap: {
        min: Math.min(...numbers, 0), max: Math.max(...numbers, 1), orient: "horizontal", left: "center", bottom: 0, itemHeight: 120, itemWidth: 12,
        // The scale under the chart: lightest = smallest value, darkest = biggest.
        text: [compact.format(Math.max(...numbers, 1)), compact.format(Math.min(...numbers, 0))],
        inRange: { color: [ink.surface, hue] }, textStyle: { color: ink.text },
      },
      series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: ink.surface, borderWidth: 2 } }],
    };
  }

  if (widget.chart === "pie" || widget.chart === "treemap" || widget.chart === "funnel") {
    const values = (allSeries[0]?.data ?? []) as (number | null)[];
    const slices = labels.map((name, index) => ({ name, value: values[index] ?? 0 }));
    const rest = slices.slice(MAX_SLICES).reduce((total, slice) => total + slice.value, 0);
    if (widget.chart === "treemap") {
      // Rectangles sized by value: unlike a pie, it stays readable with many categories, so none is folded into "Other".
      return {
        ...base,
        color: palette,
        legend: undefined,
        tooltip: { ...base.tooltip, trigger: "item" },
        series: [{
          type: "treemap", data: slices, roam: false, nodeClick: false, breadcrumb: { show: false }, left: 0, right: 0, top: 0, bottom: 0,
          itemStyle: { borderColor: ink.surface, borderWidth: 2, gapWidth: 2 }, label: { formatter: (item) => `${item.name}\n${compact.format(Number(item.value))}`, color: "#fff" },
        }],
      };
    }
    if (widget.chart === "funnel") {
      return {
        ...base,
        color: palette,
        legend: undefined,
        tooltip: { ...base.tooltip, trigger: "item" },
        series: [{
          type: "funnel", data: slices.slice(0, MAX_SLICES), sort: "descending", left: "10%", right: "10%", top: 8, bottom: 8, gap: 2, minSize: "25%", // the smallest stage stays wide enough to hold its label
          itemStyle: { borderColor: ink.surface, borderWidth: 2 }, label: { position: "inside", formatter: (item) => `${item.name}: ${compact.format(Number(item.value))}`, color: "#fff" },
        }],
      };
    }
    return {
      ...base,
      color: palette,
      legend: undefined,
      tooltip: { ...base.tooltip, trigger: "item" },
      series: [
        {
          type: "pie",
          radius: ["38%", "62%"],
          data: rest > 0 ? [...slices.slice(0, MAX_SLICES), { name: "Other", value: rest, itemStyle: { color: ink.line } }] : slices,
          // A thin gap in the card's colour separates neighbouring slices.
          itemStyle: { borderColor: ink.surface, borderWidth: 2 },
          // Name and share on two lines, and a smaller ring: long names then fit beside it instead of being cut off.
          label: { color: ink.text, formatter: "{b}\n{d}%", lineHeight: 16 },
        },
      ],
    };
  }

  if (widget.chart === "scatter") {
    return {
      ...base,
      tooltip: { ...base.tooltip, trigger: "item" },
      xAxis: { ...valueAxis, name: widget.x, nameLocation: "middle", nameGap: 28, nameTextStyle: { color: ink.text }, scale: true },
      // align "left": the axis title starts at the axis instead of being centred on it and cut off.
      yAxis: { ...valueAxis, name: widget.y ?? "", nameTextStyle: { color: ink.text, align: "left" }, scale: true },
      grid: { ...base.grid, top: multiple ? 48 : 28, bottom: 24 },
      dataZoom: [{ type: "inside" }], // zoom with the mouse wheel
      series: allSeries.map((series) => ({ type: "scatter", name: series.name, data: series.data, symbolSize: 8, itemStyle: { opacity: 0.75 } })),
    };
  }

  // Bars, lines, areas and histograms share a category axis.
  const zoomable = labels.length > 30;
  const sideways = widget.chart === "hbar";
  const isBar = ["bar", "hbar", "stacked", "histogram"].includes(widget.chart);
  const categoryAxis = { type: "category" as const, data: labels, ...axisStyle, splitLine: { show: false }, axisLabel: { color: ink.text, hideOverlap: true } };
  return {
    ...base,
    grid: { ...base.grid, bottom: zoomable ? 40 : 4 },
    // A horizontal bar chart is the same chart with its axes swapped; `inverse` keeps the biggest bar on top.
    xAxis: sideways ? valueAxis : categoryAxis,
    yAxis: sideways ? { ...categoryAxis, inverse: true } : valueAxis,
    // Long axes can be zoomed: mouse wheel inside the chart, or the slider under it.
    dataZoom: zoomable && !sideways ? [{ type: "inside" }, { type: "slider", height: 18, bottom: 8, borderColor: ink.line, textStyle: { color: ink.text } }] : undefined,
    series: allSeries.map((series) =>
      isBar
        ? {
            type: "bar" as const,
            name: series.name,
            data: series.data,
            barMaxWidth: 32,
            barCategoryGap: widget.chart === "histogram" ? "6%" : "30%",
            stack: widget.chart === "stacked" ? "total" : undefined, // same stack name = piled on top of each other
            // Rounded at the end that points away from the axis; stacked pieces stay square so they fit together.
            itemStyle: { borderRadius: widget.chart === "stacked" ? 0 : sideways ? [0, 4, 4, 0] : [4, 4, 0, 0], borderColor: ink.surface, borderWidth: widget.chart === "stacked" ? 1 : 0 },
          }
        : {
            type: "line" as const,
            name: series.name,
            data: series.data,
            lineStyle: { width: 2 },
            showSymbol: labels.length <= 30, // dots on every point only while they are few
            symbol: "circle",
            symbolSize: 8,
            connectNulls: false,
            areaStyle: widget.chart === "area" ? { opacity: 0.15 } : undefined,
          },
    ),
  };
}
