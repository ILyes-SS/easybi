"use client";

import { ChartColumn, Gauge, LayoutDashboard, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import ReactGridLayout, { type Layout, useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { toast } from "sonner";
import { StateMessage } from "@/components/state-message";
import { Button } from "@/components/ui/button";
import { defaultChart, defaultKpi } from "@/lib/dashboard/defaults";
import { GRID } from "@/lib/dashboard/layout";
import type { ColumnInfo, DashboardData, Filter, Widget } from "@/lib/dashboard/types";
import { DashboardActions } from "./dashboard-actions";
import { FilterBar } from "./filter-bar";
import { WidgetBuilder } from "./widget-builder";
import { WidgetCard } from "./widget-card";

/** Call one of the dashboard's API routes; throws the server's message on failure. */
async function api(url: string, method: "PATCH" | "POST", body?: object) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

/**
 * The interactive dashboard: shows the widgets on a grid and lets the user
 * add, edit, move, resize, delete and filter them. Every change is saved
 * immediately, so there is no "Save" button.
 */
export function DashboardView(props: {
  id: string;
  initialName: string;
  initialWidgets: Widget[];
  initialData: DashboardData;
  /** The filters saved with the dashboard: it opens as it was left. */
  initialFilters: Filter[];
  columns: ColumnInfo[];
}) {
  const { id, columns } = props;
  const url = `/api/dashboards/${id}`;
  const [widgets, setWidgets] = useState(props.initialWidgets);
  const [filters, setFilters] = useState<Filter[]>(props.initialFilters);
  const [data, setData] = useState(props.initialData);
  // The widget open in the builder, and whether it is a new one.
  const [editing, setEditing] = useState<{ widget: Widget; isNew: boolean } | null>(null);
  // The grid library positions cards in pixels, so it needs the width of its container.
  const { width, containerRef, mounted } = useContainerWidth();
  // Numbers the latest request: a slow answer must not overwrite a newer one.
  const latestRequest = useRef(0);

  /** Ask the engine for the numbers of these widgets under these filters. */
  async function compute(nextWidgets: Widget[], nextFilters: Filter[]) {
    const request = ++latestRequest.current;
    try {
      const fresh: DashboardData = await (await api(`${url}/data`, "POST", { widgets: nextWidgets, filters: nextFilters })).json();
      if (request === latestRequest.current) setData(fresh);
    } catch (error) {
      toast.error("We could not update the dashboard", { description: (error as Error).message });
    }
  }

  /** Show a new list of widgets and save it. `recompute` is false when only positions changed. */
  async function changeWidgets(next: Widget[], recompute = true) {
    setWidgets(next);
    try {
      await api(url, "PATCH", { widgets: next });
      if (recompute) await compute(next, filters);
    } catch (error) {
      toast.error("We could not save this change", { description: (error as Error).message });
    }
  }

  function changeFilters(next: Filter[]) {
    setFilters(next);
    compute(widgets, next);
    // Remembered with the dashboard, so a reload (or a scheduled report) shows the same view.
    api(url, "PATCH", { filters: next }).catch(() => toast.error("The filters could not be saved"));
  }

  function saveFromBuilder(widget: Widget) {
    const exists = widgets.some((existing) => existing.id === widget.id);
    changeWidgets(exists ? widgets.map((existing) => (existing.id === widget.id ? widget : existing)) : [...widgets, widget]);
    setEditing(null);
  }

  /** After a drag or a resize: copy the grid's new positions into the widgets and save them. */
  function saveLayout(layout: Layout) {
    const next = widgets.map((widget) => {
      const box = layout.find((item) => item.i === widget.id);
      return box ? { ...widget, layout: { x: box.x, y: box.y, w: box.w, h: box.h } } : widget;
    });
    if (JSON.stringify(next) !== JSON.stringify(widgets)) changeWidgets(next, false);
  }

  /**
   * Click-to-filter: clicking a bar or slice filters the whole dashboard on
   * that value; clicking it again removes the filter. Only for charts whose
   * axis is a column with a list of values (not dates or number ranges).
   */
  function pick(widget: Widget, label: string) {
    if (widget.kind !== "chart") return;
    const choice = data.filterChoices[widget.x];
    if (!choice || !("values" in choice) || !choice.values.includes(label)) return;
    const others = filters.filter((filter) => filter.column !== widget.x);
    const current = filters.find((filter) => filter.column === widget.x);
    const alreadyPicked = current && "values" in current && current.values.length === 1 && current.values[0] === label;
    changeFilters(alreadyPicked ? others : [...others, { column: widget.x, values: [label] }]);
  }

  async function suggest() {
    if (widgets.length > 0 && !window.confirm("Replace the current charts and indicators with suggested ones?")) return;
    try {
      await api(`${url}/suggest`, "POST");
      window.location.reload(); // simplest way to load the new widgets with their numbers
    } catch (error) {
      toast.error("We could not suggest charts", { description: (error as Error).message });
    }
  }

  async function rename(name: string) {
    if (name === props.initialName) return;
    try {
      await api(url, "PATCH", { name });
    } catch (error) {
      toast.error("We could not rename this dashboard", { description: (error as Error).message });
    }
  }

  const addButtons = (
    <>
      <Button onClick={() => setEditing({ widget: defaultChart(columns, widgets), isNew: true })}>
        <ChartColumn />
        Add a chart
      </Button>
      <Button variant="outline" onClick={() => setEditing({ widget: defaultKpi(columns, widgets), isNew: true })}>
        <Gauge />
        Add an indicator
      </Button>
    </>
  );
  const card = (widget: Widget) => (
    <WidgetCard
      widget={widget}
      data={data.results[widget.id]}
      onEdit={() => setEditing({ widget, isNew: false })}
      onDelete={() => changeWidgets(widgets.filter((existing) => existing.id !== widget.id))}
      onPick={(label) => pick(widget, label)}
    />
  );
  // Reading order (top to bottom, left to right), used when the cards are stacked on a phone.
  const inReadingOrder = [...widgets].sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Dashboard name"
          defaultValue={props.initialName}
          onBlur={(event) => rename(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          className="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-2xl font-semibold tracking-tight outline-none hover:bg-muted focus-visible:bg-muted"
        />
        {widgets.length > 0 && addButtons}
        <DashboardActions id={id} filters={filters} onSuggest={suggest} />
      </header>

      {widgets.length === 0 ? (
        <StateMessage icon={LayoutDashboard} title="This dashboard is empty">
          <p className="mb-4">Let the app propose indicators and charts that fit your data, or build your own one by one.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={suggest}>
              <Sparkles />
              Suggest a dashboard
            </Button>
            <Button variant="outline" onClick={() => setEditing({ widget: defaultChart(columns, widgets), isNew: true })}>
              <ChartColumn />
              Add a chart
            </Button>
            <Button variant="outline" onClick={() => setEditing({ widget: defaultKpi(columns, widgets), isNew: true })}>
              <Gauge />
              Add an indicator
            </Button>
          </div>
        </StateMessage>
      ) : (
        <>
          <FilterBar filters={filters} choices={data.filterChoices} rows={data.rows} totalRows={data.totalRows} onChange={changeFilters} />
          <div ref={containerRef}>
            {mounted &&
              (width >= 768 ? (
                <ReactGridLayout
                  width={width}
                  layout={widgets.map((widget) => ({ i: widget.id, ...widget.layout, minW: 2, minH: widget.kind === "kpi" ? 2 : 4 }))}
                  gridConfig={{ cols: GRID.cols, rowHeight: GRID.rowHeight, margin: [GRID.gap, GRID.gap], containerPadding: [0, 0] }}
                  // Cards are dragged by their title bar only, so hovering and zooming a chart still work.
                  dragConfig={{ handle: ".drag-handle", cancel: "button" }}
                  onDragStop={saveLayout}
                  onResizeStop={saveLayout}
                >
                  {widgets.map((widget) => (
                    <div key={widget.id}>{card(widget)}</div>
                  ))}
                </ReactGridLayout>
              ) : (
                // Phones: no room for a grid, so the cards are stacked and not movable.
                // grid-cols-1 (not a bare grid): its column may shrink below the width of the chart inside.
                <div className="grid grid-cols-1 gap-4">
                  {inReadingOrder.map((widget) => (
                    <div key={widget.id} className={widget.kind === "chart" ? "h-80" : ""}>
                      {card(widget)}
                    </div>
                  ))}
                </div>
              ))}
          </div>
        </>
      )}

      {editing && (
        <WidgetBuilder
          // A new key per widget gives the builder a fresh state each time it opens.
          key={editing.widget.id}
          dashboardId={id}
          columns={columns}
          choices={data.filterChoices}
          initial={editing.widget}
          isNew={editing.isNew}
          onSave={saveFromBuilder}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
