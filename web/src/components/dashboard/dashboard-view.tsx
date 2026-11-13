"use client";

import { ChartColumn, Gauge, LayoutDashboard } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StateMessage } from "@/components/state-message";
import { Button } from "@/components/ui/button";
import { defaultChart, defaultKpi } from "@/lib/dashboard/defaults";
import type { ColumnInfo, DashboardData, Widget } from "@/lib/dashboard/types";
import { WidgetBuilder } from "./widget-builder";
import { WidgetCard } from "./widget-card";

/** Call one of the dashboard's API routes; throws the server's message on failure. */
async function api(url: string, method: "PATCH" | "POST", body: object) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

/**
 * The interactive dashboard: shows the widgets and lets the user add, edit
 * and delete them. Every change is saved immediately, so there is no "Save" button.
 */
export function DashboardView(props: {
  id: string;
  initialName: string;
  initialWidgets: Widget[];
  initialData: DashboardData;
  columns: ColumnInfo[];
}) {
  const { id, columns } = props;
  const url = `/api/dashboards/${id}`;
  const [widgets, setWidgets] = useState(props.initialWidgets);
  const [results, setResults] = useState(props.initialData.results);
  // The widget open in the builder, and whether it is a new one.
  const [editing, setEditing] = useState<{ widget: Widget; isNew: boolean } | null>(null);

  /** Show the new list, save it, then fetch the numbers of the widgets. */
  async function change(next: Widget[]) {
    setWidgets(next);
    try {
      await api(url, "PATCH", { widgets: next });
      const data: DashboardData = await (await api(`${url}/data`, "POST", { widgets: next })).json();
      setResults(data.results);
    } catch (error) {
      toast.error("We could not save this change", { description: (error as Error).message });
    }
  }

  function save(widget: Widget) {
    const exists = widgets.some((existing) => existing.id === widget.id);
    change(exists ? widgets.map((existing) => (existing.id === widget.id ? widget : existing)) : [...widgets, widget]);
    setEditing(null);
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
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setEditing({ widget: defaultChart(columns), isNew: true })}>
        <ChartColumn />
        Add a chart
      </Button>
      <Button variant="outline" onClick={() => setEditing({ widget: defaultKpi(columns), isNew: true })}>
        <Gauge />
        Add an indicator
      </Button>
    </div>
  );
  const card = (widget: Widget) => (
    <WidgetCard
      key={widget.id}
      widget={widget}
      data={results[widget.id]}
      onEdit={() => setEditing({ widget, isNew: false })}
      onDelete={() => change(widgets.filter((existing) => existing.id !== widget.id))}
    />
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Dashboard name"
          defaultValue={props.initialName}
          onBlur={(event) => rename(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          className="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-2xl font-semibold tracking-tight outline-none hover:bg-muted focus-visible:bg-muted"
        />
        {widgets.length > 0 && addButtons}
      </header>

      {widgets.length === 0 ? (
        <StateMessage icon={LayoutDashboard} title="This dashboard is empty">
          <p className="mb-4">Add a chart to compare or follow your data, or an indicator to show one key number.</p>
          <div className="flex justify-center">{addButtons}</div>
        </StateMessage>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{widgets.filter((widget) => widget.kind === "kpi").map(card)}</div>
          <div className="grid gap-4 lg:grid-cols-2">{widgets.filter((widget) => widget.kind === "chart").map(card)}</div>
        </>
      )}

      {editing && (
        <WidgetBuilder
          // A new key per widget gives the builder a fresh state each time it opens.
          key={editing.widget.id}
          dashboardId={id}
          columns={columns}
          initial={editing.widget}
          isNew={editing.isNew}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
