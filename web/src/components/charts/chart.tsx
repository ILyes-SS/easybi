"use client";

// ponytail: the whole ECharts library is loaded (about 1 MB). If page weight
// matters, import only the used chart types from "echarts/core".
import * as echarts from "echarts";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import type { ChartData, ChartWidget } from "@/lib/dashboard/types";
import { toOption } from "./to-option";

/** Draws one chart widget with ECharts and keeps it sized to its container. */
export function Chart({ widget, data }: { widget: ChartWidget; data: ChartData }) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const theme = useTheme().resolvedTheme === "dark" ? "dark" : "light";

  // Create the chart once, and follow the size of its container (window resize, layout changes).
  useEffect(() => {
    const instance = echarts.init(container.current);
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current!);
    return () => {
      observer.disconnect();
      instance.dispose();
    };
  }, []);

  // Redraw whenever the description, the numbers or the theme change.
  // `true` replaces the previous configuration instead of merging into it.
  useEffect(() => {
    chart.current?.setOption(toOption(widget, data, theme), true);
  }, [widget, data, theme]);

  return <div ref={container} className="size-full overflow-hidden" role="img" aria-label={widget.title} />;
}
