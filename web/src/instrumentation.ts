/**
 * Runs once when the Next.js server starts: starts the automation clock.
 * Every AUTOMATION_MINUTES (5 by default; 0 turns it off) the app looks for
 * changed files and for reports to save (see src/lib/services/automation.ts).
 *
 * ponytail: a timer inside the web server. It only ticks while the server
 * runs, and would tick once per copy if several servers were started. For a
 * hosted version, call POST /api/automation from a real scheduler (cron) instead.
 */
export async function register() {
  const minutes = Number(process.env.AUTOMATION_MINUTES ?? 5);
  if (process.env.NEXT_RUNTIME !== "nodejs" || !(minutes > 0)) return;
  const { runAutomation } = await import("@/lib/services/automation");
  setInterval(() => runAutomation().catch((error) => console.error("Automation round failed:", error)), minutes * 60_000);
}
