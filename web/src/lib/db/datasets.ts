import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./client";

/** Save the metadata of a newly imported dataset. */
export function createDataset(data: Prisma.DatasetCreateInput) {
  return prisma.dataset.create({ data });
}

/** All datasets, newest first. */
export function listDatasets() {
  return prisma.dataset.findMany({ orderBy: { createdAt: "desc" } });
}

/** One dataset, or null if the id does not exist. */
export function findDataset(id: string) {
  return prisma.dataset.findUnique({ where: { id } });
}

/** Remove a dataset's metadata (the caller removes the stored file). */
export function deleteDataset(id: string) {
  return prisma.dataset.delete({ where: { id } });
}

/** Change some fields of a dataset (its steps, its refreshed row count...). */
export function updateDataset(id: string, data: Prisma.DatasetUpdateInput) {
  return prisma.dataset.update({ where: { id }, data });
}
