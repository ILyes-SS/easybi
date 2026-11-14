import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./client";

/** Save a trained model's description. */
export function createModel(data: Prisma.MlModelUncheckedCreateInput) {
  return prisma.mlModel.create({ data });
}

/** The models trained on one dataset, newest first. */
export function listModelsOfDataset(datasetId: string) {
  return prisma.mlModel.findMany({ where: { datasetId }, orderBy: { createdAt: "desc" } });
}

/** One model with its dataset, or null if the id does not exist. */
export function findModel(id: string) {
  return prisma.mlModel.findUnique({ where: { id }, include: { dataset: true } });
}

/** Remove a model's description (the caller removes the stored file). */
export function deleteModel(id: string) {
  return prisma.mlModel.delete({ where: { id } });
}
