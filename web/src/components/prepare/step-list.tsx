import { ArrowRight, ListChecks } from "lucide-react";
import type { StepLogEntry } from "@/lib/engine/types";
import { formatNumber } from "@/lib/format";
import { ApplyRecipeMenu, type RecipeChoice, SaveRecipeButton } from "./recipe-actions";
import { UndoButton } from "./undo-button";

/** What a step changed, in a few words. */
function effect(step: StepLogEntry): string {
  const removed = step.rowsBefore - step.rowsAfter;
  return removed > 0 ? `${formatNumber(removed)} rows removed` : "values changed, no rows removed";
}

/**
 * The preparation steps applied to a dataset, in order, with the actions
 * that work on the whole list: undo, save as recipe, apply a recipe.
 */
export function StepList(props: { datasetId: string; datasetName: string; steps: StepLogEntry[]; recipes: RecipeChoice[] }) {
  const { datasetId, steps, recipes } = props;
  return (
    <div className="rounded-xl border bg-card">
      {steps.length === 0 ? (
        <p className="flex items-center gap-3 px-4 py-4 text-sm text-muted-foreground">
          <ListChecks className="size-5 shrink-0" />
          No changes yet. Each fix you apply is listed here and can be undone. Your original file is never modified.
        </p>
      ) : (
        <ol className="divide-y">
          {steps.map((step, index) => (
            <li key={step.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                {step.label}
                <span className="block text-xs text-muted-foreground">{effect(step)}</span>
              </span>
              <span className="hidden items-center gap-1 text-xs tabular-nums text-muted-foreground sm:flex">
                {formatNumber(step.rowsBefore)} <ArrowRight className="size-3" /> {formatNumber(step.rowsAfter)} rows
              </span>
            </li>
          ))}
        </ol>
      )}
      {(steps.length > 0 || recipes.length > 0) && (
        <div className="flex flex-wrap justify-end gap-2 border-t px-4 py-3">
          {recipes.length > 0 && <ApplyRecipeMenu datasetId={datasetId} recipes={recipes} hasSteps={steps.length > 0} />}
          {steps.length > 0 && <SaveRecipeButton datasetId={datasetId} defaultName={`${props.datasetName} cleaning`} />}
          {steps.length > 0 && <UndoButton datasetId={datasetId} />}
        </div>
      )}
    </div>
  );
}
