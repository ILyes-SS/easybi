"use client";

import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/format";
import type { ModelFeature, Prediction } from "@/lib/ml/types";

/**
 * What-if simulator: change the inputs and watch the model's prediction follow.
 * It starts on a typical case (median of each number, most common category).
 */
export function WhatIf({ modelId, target, features }: { modelId: string; target: string; features: ModelFeature[] }) {
  const [inputs, setInputs] = useState<Record<string, string | number>>(
    Object.fromEntries(features.map((feature) => [feature.name, feature.default])),
  );
  const [prediction, setPrediction] = useState<Prediction | null>(null);

  // Ask for a new prediction shortly after the last change (not on every pixel of a slider).
  const key = JSON.stringify(inputs);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/models/${modelId}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs: JSON.parse(key) }),
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((body) => body && setPrediction(body))
        .catch(() => {}); // aborted because the inputs changed again
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, modelId]);

  const probabilities = Object.entries(prediction?.probabilities ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        {features.map((feature) => (
          <label key={feature.name} className="grid gap-1 text-sm">
            <span className="flex justify-between gap-2">
              <span className="truncate font-medium">{feature.name}</span>
              {feature.type === "number" && <span className="tabular-nums text-muted-foreground">{formatNumber(Number(inputs[feature.name]))}</span>}
            </span>
            {feature.type === "number" ? (
              <input
                type="range"
                className="accent-primary"
                min={feature.min}
                max={feature.max}
                step={(feature.max - feature.min) / 100 || 1}
                value={inputs[feature.name]}
                onChange={(event) => setInputs({ ...inputs, [feature.name]: Number(event.target.value) })}
              />
            ) : (
              <select
                value={inputs[feature.name]}
                onChange={(event) => setInputs({ ...inputs, [feature.name]: event.target.value })}
                className="h-8 rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              >
                {feature.options.map((option) => (
                  <option key={option} className="bg-popover text-popover-foreground">{option}</option>
                ))}
              </select>
            )}
          </label>
        ))}
      </div>

      {/* aria-live: screen readers announce the new prediction when it changes. */}
      <div className="self-start rounded-xl bg-primary/10 p-4" aria-live="polite">
        <p className="text-sm text-muted-foreground">Predicted {target}</p>
        <p className="text-3xl font-semibold tabular-nums">
          {prediction === null ? "…" : typeof prediction.prediction === "number" ? formatNumber(prediction.prediction) : prediction.prediction}
        </p>
        {probabilities.length > 0 && (
          <ul className="mt-3 grid gap-1.5 text-sm">
            {probabilities.map(([label, share]) => (
              <li key={label} className="grid grid-cols-[minmax(0,1fr)_4rem_auto] items-center gap-2">
                <span className="truncate">{label}</span>
                <span className="h-2 rounded-full bg-background">
                  <span className="block h-2 rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                </span>
                <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round(share * 100)}%</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
