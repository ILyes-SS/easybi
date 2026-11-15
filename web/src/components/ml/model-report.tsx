"use client";

import { TriangleAlert } from "lucide-react";
import { Chart } from "@/components/charts/chart";
import type { ChartWidget } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";
import type { ModelReport } from "@/lib/ml/types";

/** Two bars comparing the model with the naive guess. `better` says which direction is good. */
function Comparison(props: { model: number; baseline: number; format: (value: number) => string; lowerIsBetter: boolean }) {
  const scale = Math.max(props.model, props.baseline) || 1;
  const rows = [
    { label: "The model", value: props.model, color: "bg-primary" },
    { label: "Naive guess", value: props.baseline, color: "bg-muted-foreground/40" },
  ];
  return (
    <div className="grid gap-2 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
          <span>{row.label}</span>
          <span className="h-3 rounded-full bg-muted">
            <span className={`block h-3 rounded-full ${row.color}`} style={{ width: `${(100 * row.value) / scale}%` }} />
          </span>
          <span className="w-16 text-right font-medium tabular-nums">{props.format(row.value)}</span>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">{props.lowerIsBetter ? "Average error: shorter is better." : "Share of correct answers: longer is better."}</p>
    </div>
  );
}

/** Bars showing how much each column contributes to the predictions. */
function Importances({ report }: { report: ModelReport }) {
  const highest = Math.max(...report.features.map((feature) => feature.importance), 0.0001);
  return (
    <ul className="grid gap-1.5 text-sm">
      {report.features.map((feature) => (
        <li key={feature.name} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3">
          <span className="truncate" title={feature.name}>{feature.name}</span>
          <span className="h-2.5 rounded-full bg-muted">
            <span className="block h-2.5 rounded-full bg-primary/70" style={{ width: `${(100 * feature.importance) / highest}%` }} />
          </span>
          <span className="w-10 text-right tabular-nums text-muted-foreground">{Math.round(feature.importance * 100)}%</span>
        </li>
      ))}
    </ul>
  );
}

/** Regression: real value against predicted value. Classification: the table of right and wrong answers. */
function Errors({ report }: { report: ModelReport }) {
  if (report.task === "regression" && report.predictions) {
    // The dashboard's scatter chart is reused: only its description is made up here.
    const widget: ChartWidget = {
      id: "errors", kind: "chart", title: "Real value against prediction", layout: { x: 0, y: 0, w: 6, h: 6 },
      chart: "scatter", x: `Real ${report.target}`, y: `Predicted ${report.target}`, agg: "sum", groupBy: null, dateUnit: "auto", color: 0,
    };
    return (
      <div className="grid grid-cols-1 gap-2">
        <div className="h-72">
          <Chart widget={widget} data={{ series: [{ name: "Unseen rows", data: report.predictions }] }} />
        </div>
        <p className="text-xs text-muted-foreground">Each dot is a row the model had never seen. On a perfect model all dots would sit on the diagonal.</p>
      </div>
    );
  }
  if (!report.labels || !report.confusion) return null;
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              <th className="p-2 text-left font-normal text-muted-foreground">Real value ↓ · Model said →</th>
              {report.labels.map((label) => (
                <th key={label} className="p-2 font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.confusion.map((row, real) => (
              <tr key={report.labels![real]}>
                <th className="p-2 text-left font-medium">{report.labels![real]}</th>
                {row.map((count, said) => (
                  <td key={said} className={`rounded-md p-2 text-center tabular-nums ${real === said ? "bg-emerald-500/15" : count > 0 ? "bg-red-500/15" : ""}`}>
                    {formatNumber(count)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Green cells are correct answers, red cells are mistakes, counted on rows the model had never seen.</p>
    </div>
  );
}

/** Everything about a trained model, for a reader who is not a data scientist. */
export function ModelReportView({ report }: { report: ModelReport }) {
  const { metrics } = report;
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  return (
    <div className="grid grid-cols-1 gap-4">
      {report.warnings.map((warning) => (
        <p key={warning} className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <TriangleAlert className="size-5 shrink-0 text-amber-500" />
          {warning}
        </p>
      ))}
      <section className="rounded-xl border bg-card p-4">
        <h2 className="mb-2 font-semibold">In plain words</h2>
        <ul className="grid gap-1.5 text-sm">
          {report.explanation.map((sentence) => (
            <li key={sentence} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {sentence}
            </li>
          ))}
        </ul>
      </section>
      {report.candidates && report.candidates.length > 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-1 font-semibold">Kinds of model compared</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Each was tried on the learning rows only. {report.task === "regression" ? "Smaller error is better." : "More right answers is better."}
          </p>
          <ul className="grid gap-1.5 text-sm">
            {report.candidates.map((candidate) => (
              <li key={candidate.key} className={`flex justify-between gap-3 rounded-lg border px-3 py-1.5 ${candidate.key === report.algorithm ? "border-primary bg-primary/5 font-medium" : ""}`}>
                <span>
                  {candidate.name}
                  {candidate.key === report.algorithm && " (kept)"}
                </span>
                <span className="tabular-nums">{report.task === "regression" ? `off by ${formatNumber(candidate.score)}` : `${percent(candidate.score)} right`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">Is it better than guessing?</h2>
          {report.task === "regression" ? (
            <Comparison model={metrics.error} baseline={metrics.baselineError} format={formatNumber} lowerIsBetter />
          ) : (
            <Comparison model={metrics.accuracy} baseline={metrics.baselineAccuracy} format={percent} lowerIsBetter={false} />
          )}
        </section>
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">What matters most</h2>
          <Importances report={report} />
        </section>
      </div>
      <section className="rounded-xl border bg-card p-4">
        <h2 className="mb-3 font-semibold">Where it is right and wrong</h2>
        <Errors report={report} />
      </section>
    </div>
  );
}
