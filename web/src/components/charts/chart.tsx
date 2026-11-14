"use client";

// ponytail: the whole ECharts library is loaded (about 1 MB). If page weight
// matters, import only the used chart types from "echarts/core".
import * as echarts from "echarts";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef } from "react";
import type { ChartData, ChartWidget } from "@/lib/dashboard/types";
import { toOption } from "./to-option";

export type ChartTheme = "light" | "dark";

/**
 * Draws any ECharts configuration and keeps it sized to its container.
 * @param build returns the configuration for the current theme. Wrap it in
 *   `useCallback`, otherwise the chart is redrawn on every render.
 * @param onPick called with the label of the bar, slice or point the user clicks.
 */
export function EChart(props: { build: (theme: ChartTheme) => echarts.EChartsOption; label: string; onPick?: (label: string) => void }) {
  const { build } = props;
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const theme: ChartTheme = useTheme().resolvedTheme === "dark" ? "dark" : "light";
  // The click listener is attached once but must call the latest `onPick`.
  const pick = useRef(props.onPick);
  useEffect(() => {
    pick.current = props.onPick;
  });

  // Create the chart once, and follow the size of its container (window resize, layout changes).
  useEffect(() => {
    const instance = echarts.init(container.current);
    chart.current = instance;
    instance.on("click", (event) => pick.current?.(event.name));
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current!);
    return () => {
      observer.disconnect();
      instance.dispose();
    };
  }, []);

  // Redraw whenever the configuration or the theme changes.
  // `true` replaces the previous configuration instead of merging into it.
  useEffect(() => {
    chart.current?.setOption(build(theme), true);
  }, [build, theme]);

  return <div ref={container} className="size-full overflow-hidden" role="img" aria-label={props.label} />;
}

/** Draws one dashboard chart widget. */
export function Chart({ widget, data, onPick }: { widget: ChartWidget; data: ChartData; onPick?: (label: string) => void }) {
  const build = useCallback((theme: ChartTheme) => toOption(widget, data, theme), [widget, data]);
  return <EChart build={build} label={widget.title} onPick={onPick} />;
}
