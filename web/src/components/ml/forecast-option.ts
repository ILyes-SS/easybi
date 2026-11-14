import type { EChartsOption } from "echarts";
import type { ChartTheme } from "@/components/charts/chart";
import { CHART_INK, SERIES_COLORS } from "@/lib/dashboard/palette";
import { formatNumber } from "@/lib/format";
import type { ForecastResult } from "@/lib/ml/types";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/**
 * ECharts configuration of a forecast: the history as a solid line, the
 * forecast as a dashed line of the same colour, and the uncertainty range as
 * a light band around it.
 */
export function forecastOption(result: ForecastResult, theme: ChartTheme): EChartsOption {
  const ink = CHART_INK[theme];
  const color = SERIES_COLORS[theme][0];
  const { history, forecast } = result;
  const labels = [...history, ...forecast].map((point) => point.label);
  const blanks = (count: number) => Array<null>(count).fill(null);
  const lastKnown = history[history.length - 1].value;
  const axisStyle = { axisLine: { lineStyle: { color: ink.line } }, axisTick: { show: false }, axisLabel: { color: ink.text } };

  return {
    textStyle: { color: ink.text, fontFamily: "inherit" },
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 36, bottom: 40, containLabel: true },
    // Default legend marks (solid line, dashed line, area): the three share one colour, so the mark is what tells them apart.
    legend: { top: 0, data: ["History", "Forecast", "Likely range"], itemGap: 16, textStyle: { color: ink.text } },
    tooltip: {
      trigger: "axis",
      backgroundColor: ink.surface,
      borderColor: ink.line,
      textStyle: { color: theme === "dark" ? "#f0efec" : "#0b0b0b" },
      // Written by hand: the band is drawn with a helper series whose raw value would confuse.
      formatter: (items) => {
        const index = (items as { dataIndex: number }[])[0].dataIndex;
        const future = forecast[index - history.length];
        if (!future) return `${labels[index]}<br>${formatNumber(history[index].value)}`;
        return `${future.label}<br>Forecast: <b>${formatNumber(future.value)}</b><br>Likely between ${formatNumber(future.low)} and ${formatNumber(future.high)}`;
      },
    },
    xAxis: { type: "category", data: labels, ...axisStyle, axisLabel: { color: ink.text, hideOverlap: true } },
    yAxis: { type: "value", scale: true, ...axisStyle, splitLine: { lineStyle: { color: ink.line } }, axisLabel: { color: ink.text, formatter: (value: number) => compact.format(value) } },
    dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8, borderColor: ink.line, textStyle: { color: ink.text } }],
    series: [
      { name: "History", type: "line", data: history.map((point) => point.value), color, lineStyle: { width: 2 }, showSymbol: false },
      {
        name: "Forecast",
        type: "line",
        // Starts on the last known point, so the two lines join.
        data: [...blanks(history.length - 1), lastKnown, ...forecast.map((point) => point.value)],
        color,
        lineStyle: { width: 2, type: "dashed" },
        symbol: "circle",
        symbolSize: 6,
      },
      // The band: an invisible line at the bottom of the range, and on top of it an area as tall as the range.
      { name: "low", type: "line", stack: "band", data: [...blanks(history.length), ...forecast.map((point) => point.low)], lineStyle: { opacity: 0 }, symbol: "none", silent: true },
      {
        name: "Likely range",
        type: "line",
        stack: "band",
        data: [...blanks(history.length), ...forecast.map((point) => point.high - point.low)],
        color,
        lineStyle: { opacity: 0 },
        areaStyle: { opacity: 0.18 },
        symbol: "none",
        silent: true,
      },
    ],
  };
}
