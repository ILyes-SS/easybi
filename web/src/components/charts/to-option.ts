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
  const multiple = data.series.length > 1;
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

  if (widget.chart === "pie") {
    const values = (data.series[0]?.data ?? []) as (number | null)[];
    const slices = labels.map((name, index) => ({ name, value: values[index] ?? 0 }));
    const rest = slices.slice(MAX_SLICES).reduce((total, slice) => total + slice.value, 0);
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
      series: data.series.map((series) => ({ type: "scatter", name: series.name, data: series.data, symbolSize: 8, itemStyle: { opacity: 0.75 } })),
    };
  }

  // Bar, line, area and histogram share a category axis.
  const zoomable = labels.length > 30;
  const isBar = widget.chart === "bar" || widget.chart === "histogram";
  return {
    ...base,
    grid: { ...base.grid, bottom: zoomable ? 40 : 4 },
    xAxis: { type: "category", data: labels, ...axisStyle, splitLine: { show: false }, axisLabel: { color: ink.text, hideOverlap: true } },
    yAxis: valueAxis,
    // Long axes can be zoomed: mouse wheel inside the chart, or the slider under it.
    dataZoom: zoomable ? [{ type: "inside" }, { type: "slider", height: 18, bottom: 8, borderColor: ink.line, textStyle: { color: ink.text } }] : undefined,
    series: data.series.map((series) =>
      isBar
        ? {
            type: "bar" as const,
            name: series.name,
            data: series.data,
            barMaxWidth: 32,
            barCategoryGap: widget.chart === "histogram" ? "6%" : "30%",
            itemStyle: { borderRadius: [4, 4, 0, 0] },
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
