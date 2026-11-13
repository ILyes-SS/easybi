import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./client";

/** Save a named list of preparation steps. */
export function createRecipe(data: Prisma.RecipeCreateInput) {
  return prisma.recipe.create({ data });
}

/** All saved recipes, newest first. */
export function listRecipes() {
  return prisma.recipe.findMany({ orderBy: { createdAt: "desc" } });
}

/** One recipe, or null if the id does not exist. */
export function findRecipe(id: string) {
  return prisma.recipe.findUnique({ where: { id } });
}
