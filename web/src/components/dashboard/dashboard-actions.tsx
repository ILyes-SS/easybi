"use client";

import { CalendarClock, Copy, FileDown, FileUp, MoreHorizontal, Printer, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Filter } from "@/lib/dashboard/types";

/**
 * The "More" menu of a dashboard: duplicate, rebuild on a new file, export.
 * `filters` are the ones currently on screen, so exports show what the user sees.
 */
export function DashboardActions(props: { id: string; filters: Filter[]; onSuggest: () => void }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [reportsOpen, setReportsOpen] = useState(false);
  const url = `/api/dashboards/${props.id}`;
  const exportUrl = `${url}/export?filters=${encodeURIComponent(JSON.stringify(props.filters))}`;

  /** Call a route that creates a dashboard, then open the new dashboard. */
  async function createAndOpen(route: string, body: FormData | undefined, working: string) {
    const toastId = toast.loading(working);
    try {
      const response = await fetch(`${url}/${route}`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      toast.dismiss(toastId);
      router.push(`/dashboards/${result.id}`);
    } catch (error) {
      toast.error("That did not work", { id: toastId, description: (error as Error).message });
    }
  }

  function replay(file: File) {
    const form = new FormData();
    form.append("file", file);
    createAndOpen("replay", form, `Building this dashboard on ${file.name}…`);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onClick={props.onSuggest}>
            <Sparkles />
            Suggest charts for this data
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => createAndOpen("duplicate", undefined, "Duplicating…")}>
            <Copy />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileInput.current?.click()}>
            <FileUp />
            Use with a new file…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {/* Exports are plain links: the server builds the page, the browser downloads or prints it. */}
          <DropdownMenuItem render={<a href={exportUrl} download />}>
            <FileDown />
            Download as HTML
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={`${exportUrl}&print=1`} target="_blank" rel="noreferrer" />}>
            <Printer />
            Print or save as PDF
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setReportsOpen(true)}>
            <CalendarClock />
            Recurring reports…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={reportsOpen} onOpenChange={setReportsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Recurring reports</DialogTitle>
            <DialogDescription>
              The app can save this dashboard as a report by itself, with the filters it has now. Each report is a page that keeps the numbers of that day.
            </DialogDescription>
          </DialogHeader>
          {reportsOpen && <Reports url={`${url}/reports`} saveUrl={url} />}
        </DialogContent>
      </Dialog>
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls,.json,.sql"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) replay(file);
          event.target.value = "";
        }}
      />
    </>
  );
}

type ReportList = { reportEvery: string | null; reports: { id: string; createdAt: string }[] };

/** The schedule of a dashboard's reports and the reports saved so far. */
function Reports({ url, saveUrl }: { url: string; saveUrl: string }) {
  const [data, setData] = useState<ReportList | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => fetch(url).then(async (response) => response.ok && setData(await response.json()));
  useEffect(() => {
    fetch(url).then(async (response) => response.ok && setData(await response.json()));
  }, [url]);

  /** Call the server, then show the list again. */
  async function change(target: string, method: "PATCH" | "POST", body?: object) {
    setBusy(true);
    const response = await fetch(target, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    if (!response?.ok) toast.error("That did not work", { description: (await response?.json().catch(() => null))?.error });
    await load();
    setBusy(false);
  }

  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="grid gap-4 text-sm">
      <label className="grid gap-1">
        <span className="text-muted-foreground">Save a report</span>
        <select
          value={data.reportEvery ?? ""}
          disabled={busy}
          onChange={(event) => change(saveUrl, "PATCH", { reportEvery: event.target.value || null })}
          className="h-8 rounded-lg border border-input bg-transparent px-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {[["", "Never"], ["day", "Every day"], ["week", "Every week"], ["month", "Every month"]].map(([value, label]) => (
            <option key={value} value={value} className="bg-popover text-popover-foreground">
              {label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">Reports are made while the app is running. Watched files are imported first, so a report shows the latest data.</span>
      </label>
      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <span className="font-medium">Saved reports</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => change(url, "POST")}>
            Save one now
          </Button>
        </div>
        {data.reports.length === 0 ? (
          <p className="rounded-xl border border-dashed p-3 text-muted-foreground">None yet.</p>
        ) : (
          <ul className="max-h-60 divide-y overflow-y-auto rounded-xl border">
            {data.reports.map((report) => (
              <li key={report.id}>
                <a href={`/api/reports/${report.id}`} target="_blank" rel="noreferrer" className="block px-3 py-2 hover:bg-muted/50">
                  Report of {new Date(report.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
