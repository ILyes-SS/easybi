import type { GridBox, Widget } from "./types";

/** The dashboard grid: 12 columns, rows of 56 px, 16 px between cards. */
export const GRID = { cols: 12, rowHeight: 56, gap: 16 };
const KPI_SIZE = { w: 3, h: 2 };
const CHART_SIZE = { w: 6, h: 6 };

/**
 * Where a new widget goes: indicators side by side at the top, charts two per
 * row at the bottom. The grid then pushes anything in the way further down.
 */
export function placeNew(existing: Pick<Widget, "kind" | "layout">[], kind: Widget["kind"]): GridBox {
  const sameKind = existing.filter((widget) => widget.kind === kind).length;
  if (kind === "kpi") {
    return { x: (sameKind * KPI_SIZE.w) % GRID.cols, y: Math.floor((sameKind * KPI_SIZE.w) / GRID.cols) * KPI_SIZE.h, ...KPI_SIZE };
  }
  const bottom = Math.max(0, ...existing.map((widget) => widget.layout.y + widget.layout.h));
  // The second chart of a pair sits beside the first one instead of under it.
  const besidePrevious = sameKind % 2 === 1;
  return { x: besidePrevious ? CHART_SIZE.w : 0, y: besidePrevious ? bottom - CHART_SIZE.h : bottom, ...CHART_SIZE };
}

/** Give a position to widgets saved before the grid existed. */
export function withLayouts(widgets: Widget[]): Widget[] {
  const placed: Widget[] = [];
  for (const widget of widgets) placed.push(widget.layout ? widget : { ...widget, layout: placeNew(placed, widget.kind) });
  return placed;
}
