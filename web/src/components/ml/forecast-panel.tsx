"use client";

import { LoaderCircle, TrendingUp } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { type ChartTheme, EChart } from "@/components/charts/chart";
import { Button } from "@/components/ui/button";
import { measures } from "@/lib/dashboard/defaults";
import type { ColumnInfo } from "@/lib/dashboard/types";
import type { ForecastResult } from "@/lib/ml/types";
import { forecastOption } from "./forecast-option";

const selectClass = "h-9 rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function ForecastChart({ result }: { result: ForecastResult }) {
  const build = useCallback((theme: ChartTheme) => forecastOption(result, theme), [result]);
  return <EChart build={build} label="Forecast" />;
}

/** Forecast a measure over time, on the data coming out of the step `stepId`: pick the date, the measure and total or average, and read the result. */
export function ForecastPanel({ datasetId, stepId, columns }: { datasetId: string; stepId: string; columns: ColumnInfo[] }) {
  const dates = columns.filter((column) => column.type === "date");
  const values = measures(columns);
  const [date, setDate] = useState(dates[0]?.name ?? "");
  const [value, setValue] = useState(values[0]?.name ?? "");
  const [agg, setAgg] = useState<"auto" | "sum" | "mean">("auto");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ForecastResult | null>(null);

  async function run() {
    setLoading(true);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/forecast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, value, agg, stepId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setResult(body);
    } catch (error) {
      toast.error("We could not make this forecast", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }

  if (dates.length === 0 || values.length === 0) {
    return <p className="text-sm text-muted-foreground">A forecast needs a date column and a number column; this data does not have both.</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="grid gap-1">
          <span className="font-medium">Forecast the</span>
          <select aria-label="Total or average" value={agg} onChange={(event) => setAgg(event.target.value as "auto" | "sum" | "mean")} className={selectClass}>
            <option value="auto" className="bg-popover text-popover-foreground">total or average (automatic)</option>
            <option value="sum" className="bg-popover text-popover-foreground">total</option>
            <option value="mean" className="bg-popover text-popover-foreground">average</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium">of</span>
          <select aria-label="Measure" value={value} onChange={(event) => setValue(event.target.value)} className={selectClass}>
            {values.map((column) => (
              <option key={column.name} className="bg-popover text-popover-foreground">{column.name}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium">over</span>
          <select aria-label="Date column" value={date} onChange={(event) => setDate(event.target.value)} className={selectClass}>
            {dates.map((column) => (
              <option key={column.name} className="bg-popover text-popover-foreground">{column.name}</option>
            ))}
          </select>
        </label>
        <Button disabled={loading} onClick={run}>
          {loading ? <LoaderCircle className="animate-spin" /> : <TrendingUp />}
          Forecast
        </Button>
      </div>
      {result && (
        <>
          <div className="h-80">
            <ForecastChart result={result} />
          </div>
          <ul className="grid gap-1.5 text-sm">
            {result.explanation.map((sentence) => (
              <li key={sentence} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                {sentence}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
