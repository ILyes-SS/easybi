import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./client";

/** Create an empty dashboard that reads a dataset's data at one step. */
export function createDashboard(datasetId: string, name: string, stepId: string) {
  return prisma.dashboard.create({ data: { name, datasetId, stepId } });
}

/**
 * Make the dashboards and models of a dataset that read from some step(s)
 * read from another one instead (used when a step is removed or replaced).
 */
export function moveReaders(datasetId: string, stepId: string | Prisma.StringFilter, to: string) {
  const change = { where: { datasetId, stepId }, data: { stepId: to } };
  return prisma.$transaction([prisma.dashboard.updateMany(change), prisma.mlModel.updateMany(change)]);
}

/** All dashboards with the name of their dataset, most recently edited first. */
export function listDashboards() {
  return prisma.dashboard.findMany({ orderBy: { updatedAt: "desc" }, include: { dataset: { select: { name: true } } } });
}

/** The dashboards built on one dataset. */
export function listDashboardsOfDataset(datasetId: string) {
  return prisma.dashboard.findMany({ where: { datasetId }, orderBy: { updatedAt: "desc" }, select: { id: true, name: true, stepId: true } });
}

/** One dashboard with its dataset, or null if the id does not exist. */
export function findDashboard(id: string) {
  return prisma.dashboard.findUnique({ where: { id }, include: { dataset: true } });
}

/** Change a dashboard's name or widgets. */
export function updateDashboard(id: string, data: Prisma.DashboardUpdateInput) {
  return prisma.dashboard.update({ where: { id }, data });
}

/** Delete a dashboard (its dataset is kept). */
export function deleteDashboard(id: string) {
  return prisma.dashboard.delete({ where: { id } });
}
