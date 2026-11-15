import { prisma } from "./client";

/** Add a line to a dataset's history. */
export function recordRefresh(datasetId: string, status: "updated" | "failed", message: string, rowCount?: number) {
  return prisma.refreshRun.create({ data: { datasetId, status, message, rowCount } });
}

/** A dataset's history, newest first. */
export function listRefreshes(datasetId: string) {
  return prisma.refreshRun.findMany({ where: { datasetId }, orderBy: { createdAt: "desc" }, take: 50 });
}

/** The datasets that watch a file of the inbox. */
export function listWatchedDatasets() {
  return prisma.dataset.findMany({ where: { watchFile: { not: null } } });
}

/** The dashboards with a report schedule, each with the date of its latest saved report. */
export function listScheduledDashboards() {
  return prisma.dashboard.findMany({
    where: { reportEvery: { not: null } },
    select: { id: true, name: true, reportEvery: true, reports: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
  });
}

/** Remember a saved report (its HTML file is in storage). */
export function createReport(dashboardId: string, storageKey: string) {
  return prisma.report.create({ data: { dashboardId, storageKey } });
}

/** The saved reports of a dashboard, newest first. */
export function listReports(dashboardId: string) {
  return prisma.report.findMany({ where: { dashboardId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, createdAt: true } });
}

/** One saved report, or null. */
export function findReport(id: string) {
  return prisma.report.findUnique({ where: { id }, include: { dashboard: { select: { name: true } } } });
}

/** The stored files of the saved reports of one dashboard, or of every dashboard of one dataset (to delete them with it). */
export async function listReportFiles(where: { dashboardId: string } | { dashboard: { datasetId: string } }): Promise<string[]> {
  return (await prisma.report.findMany({ where, select: { storageKey: true } })).map((report) => report.storageKey);
}
