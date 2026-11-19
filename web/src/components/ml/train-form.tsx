"use client";

import { BrainCircuit, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ColumnInfo } from "@/lib/dashboard/types";

// Same keys as ALGORITHMS in engine/pybi/ml.py.
const ALGORITHMS = [
  ["auto", "Let the app compare them and keep the best"],
  ["forest", "Random forest (many trees that vote)"],
  ["boosting", "Gradient boosting (trees correcting each other)"],
  ["linear", "Linear model (the simplest to explain)"],
  ["tree", "Decision tree (one tree of yes/no questions)"],
];

/**
 * The prediction wizard. The user only chooses what to predict; the engine
 * decides the kind of model. The columns to learn from can be adjusted, which
 * matters when one of them is the answer in disguise.
 * @param stepId the step of the pipeline whose output the model learns from.
 * @param onTrained called with the new model's id instead of opening its page (used by the pipeline canvas).
 */
export function TrainForm({ datasetId, stepId, columns, onTrained }: { datasetId: string; stepId: string; columns: ColumnInfo[]; onTrained?: (modelId: string) => void }) {
  const router = useRouter();
  // Only measures and categories can be predicted or learned from (the engine applies the same rule).
  const usable = columns.filter((column) => column.role === "measure" || column.role === "category");
  const [target, setTarget] = useState(usable[0]?.name ?? "");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [algorithm, setAlgorithm] = useState("auto");
  const [testSize, setTestSize] = useState(0.2);
  const [folds, setFolds] = useState(3);
  const [seed, setSeed] = useState(0);
  const [calling, setCalling] = useState(false);
  // True while the model page is loading, so the button stays busy until we actually leave.
  const [opening, startOpening] = useTransition();
  const training = calling || opening;
  const candidates = usable.filter((column) => column.name !== target);

  async function train() {
    setCalling(true);
    try {
      const features = candidates.map((column) => column.name).filter((name) => !excluded.includes(name));
      const response = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datasetId, stepId, target, features, algorithm, testSize, folds, seed }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      if (onTrained) onTrained(body.id);
      else startOpening(() => router.push(`/models/${body.id}`));
    } catch (error) {
      toast.error("We could not train a model", { description: (error as Error).message });
    } finally {
      // Always reset: Next.js keeps this page's state alive after navigating away,
      // so a leftover value would still say "Training…" when the user comes back.
      setCalling(false);
    }
  }

  if (usable.length < 2) {
    return <p className="text-sm text-muted-foreground">This data needs at least two number or category columns to make predictions.</p>;
  }
  return (
    <div className="grid gap-4">
      <label className="grid gap-1 text-sm">
        <span className="font-medium">What do you want to predict?</span>
        <select
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          className="h-9 max-w-sm rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {usable.map((column) => (
            <option key={column.name} value={column.name} className="bg-popover text-popover-foreground">
              {column.name} ({column.role === "measure" ? "a number" : "a category"})
            </option>
          ))}
        </select>
      </label>

      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-1 font-medium">Learn from these columns</legend>
        <p className="text-muted-foreground">
          Untick a column that would not be known in advance, or that is computed from the answer (a grade when predicting pass or fail).
        </p>
        <div className="flex flex-wrap gap-2">
          {candidates.map((column) => (
            <label key={column.name} className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1 has-checked:border-primary has-checked:bg-primary/5">
              <input
                type="checkbox"
                className="accent-primary"
                checked={!excluded.includes(column.name)}
                onChange={(event) =>
                  setExcluded(event.target.checked ? excluded.filter((name) => name !== column.name) : [...excluded, column.name])
                }
              />
              {column.name}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="grid gap-1 text-sm">
        <span className="font-medium">Kind of model</span>
        <select
          value={algorithm}
          onChange={(event) => setAlgorithm(event.target.value)}
          className="h-9 max-w-sm rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {ALGORITHMS.map(([key, label]) => (
            <option key={key} value={key} className="bg-popover text-popover-foreground">
              {label}
            </option>
          ))}
        </select>
      </label>

      <details className="rounded-lg border text-sm">
        <summary className="cursor-pointer px-3 py-2 font-medium">Training settings</summary>
        <div className="grid gap-3 px-3 pb-3 sm:grid-cols-3">
          <label className="grid gap-1">
            <span>Rows kept aside to check it: {Math.round(testSize * 100)}%</span>
            <input type="range" min={0.1} max={0.5} step={0.05} value={testSize} onChange={(event) => setTestSize(Number(event.target.value))} className="accent-primary" />
            <span className="text-xs text-muted-foreground">It learns on the other {Math.round((1 - testSize) * 100)}%.</span>
          </label>
          <label className="grid gap-1">
            <span>Parts to compare models on</span>
            <input type="number" min={2} max={10} value={folds} disabled={algorithm !== "auto"} onChange={(event) => setFolds(Math.min(10, Math.max(2, Math.round(Number(event.target.value)) || 3)))} className="h-8 rounded-lg border border-input bg-transparent px-2 disabled:opacity-50 dark:bg-input/30" />
            <span className="text-xs text-muted-foreground">Only when the app picks the kind of model.</span>
          </label>
          <label className="grid gap-1">
            <span>Random split number</span>
            <input type="number" min={0} value={seed} onChange={(event) => setSeed(Math.max(0, Math.round(Number(event.target.value)) || 0))} className="h-8 rounded-lg border border-input bg-transparent px-2 dark:bg-input/30" />
            <span className="text-xs text-muted-foreground">Another number picks other rows to check on.</span>
          </label>
        </div>
      </details>

      <div className="flex items-center gap-3">
        <Button disabled={training || candidates.length === excluded.length} onClick={train}>
          {training ? <LoaderCircle className="animate-spin" /> : <BrainCircuit />}
          {training ? "Training…" : "Train a model"}
        </Button>
        {training && <p className="text-sm text-muted-foreground">Learning on {Math.round((1 - testSize) * 100)}% of the rows, then checking on the rest. A few seconds.</p>}
      </div>
    </div>
  );
}
