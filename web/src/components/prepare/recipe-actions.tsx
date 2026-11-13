"use client";

import { BookMarked, ChevronDown, Save } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/use-action";

export type RecipeChoice = { id: string; name: string; stepCount: number };

/** "Save as recipe" (opens a small form asking for a name). */
export function SaveRecipeButton({ datasetId, defaultName }: { datasetId: string; defaultName: string }) {
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);

  async function save(form: FormData) {
    const name = String(form.get("name"));
    if (await run("/api/recipes", "POST", { datasetId, name }, `Recipe "${name}" saved`)) setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        <Save />
        Save as recipe
      </DialogTrigger>
      <DialogContent>
        <form action={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Save these steps as a recipe</DialogTitle>
            <DialogDescription>
              A recipe can be applied to another file with the same columns, for example next month&apos;s export.
            </DialogDescription>
          </DialogHeader>
          <Input name="name" aria-label="Recipe name" defaultValue={defaultName} required autoFocus />
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Save recipe
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Apply a recipe": replaces the dataset's steps with those of a saved recipe. */
export function ApplyRecipeMenu({ datasetId, recipes, hasSteps }: { datasetId: string; recipes: RecipeChoice[]; hasSteps: boolean }) {
  const { run, pending } = useAction();

  function apply(recipe: RecipeChoice) {
    if (hasSteps && !window.confirm(`Replace the current steps with the recipe "${recipe.name}"?`)) return;
    run(`/api/datasets/${datasetId}/recipe`, "POST", { recipeId: recipe.id }, `Recipe "${recipe.name}" applied`);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={pending} />}>
        <BookMarked />
        Apply a recipe
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        {recipes.map((recipe) => (
          <DropdownMenuItem key={recipe.id} onClick={() => apply(recipe)}>
            {recipe.name}
            <span className="ml-auto pl-4 text-xs text-muted-foreground">{recipe.stepCount} steps</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
